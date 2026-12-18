// Job queue: everything that talks to Claude/Codex/EveryGen runs here, in the background.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, projectDir } from './paths.js';
import { extractJson, runClaude } from './claude.js';
import { runCodexImage } from './codex.js';
import { scanProject, type IpHit } from './ip-safety.js';
import { currentLang, t } from './i18n.js';
import { download, processCover, processLineArt } from './images.js';
import { BLEED, FRONT_ART_INSET, bookSuggestedPrice, getTrim, pageAspect, royalty } from './kdp.js';
import { interiorPageCount } from './pdf.js';
import {
  accountPrompt,
  analyzeRefsPrompt,
  composeCoverPrompt,
  composeImagePrompt,
  referencePrompt,
  coverAutoPrompt,
  hasInteriorArt,
  generatePrompt,
  listingPrompt,
  planPagesPrompt,
  type GenItem,
} from './prompts.js';
import { getConfig, mutateProject, newId, now, readProject, saveConfig, writeJsonAtomic } from './store.js';
import type { Job, JobKind, Page, Project } from './types.js';

const JOBS_FILE = path.join(DATA, 'jobs.json');
let jobs: Job[] = loadJobs();
const controllers = new Map<string, AbortController>();
let running = 0;

function loadJobs(): Job[] {
  try {
    const list: Job[] = JSON.parse(fs.readFileSync(JOBS_FILE, 'utf8'));
    for (const j of list) if (j.status === 'running' || j.status === 'queued') {
      j.status = 'error';
      j.error = t('interrupted (server restarted)');
    }
    return list;
  } catch {
    return [];
  }
}

function persist() {
  jobs = jobs.slice(-300);
  writeJsonAtomic(JOBS_FILE, jobs);
}

export function listJobs(projectId?: string) {
  return jobs.filter((j) => !projectId || j.projectId === projectId).slice().reverse();
}

export function enqueue(kind: JobKind, label: string, extra: Partial<Job> = {}): Job {
  const job: Job = { id: newId('job_'), kind, label, status: 'queued', createdAt: now(), log: [], ...extra };
  jobs.push(job);
  persist();
  setImmediate(pump);
  return job;
}

export function cancelJob(id: string) {
  const j = jobs.find((x) => x.id === id);
  if (!j) return;
  if (j.status === 'queued') {
    j.status = 'cancelled';
    resetPages(j).catch(() => {});
  }
  controllers.get(id)?.abort();
  persist();
}

function pump() {
  const max = Math.max(1, getConfig().concurrency);
  while (running < max) {
    const next = jobs.find((j) => j.status === 'queued');
    if (!next) return;
    running++;
    run(next).finally(() => {
      running--;
      setImmediate(pump);
    });
  }
}

async function run(job: Job) {
  const ac = new AbortController();
  controllers.set(job.id, ac);
  job.status = 'running';
  job.startedAt = now();
  persist();
  const log = (s: string) => {
    job.log.push(`${new Date().toLocaleTimeString(currentLang() === 'pt' ? 'pt-BR' : 'en-US')}  ${s}`);
    if (job.log.length > 400) job.log.splice(0, job.log.length - 400);
    persistSoon();
  };
  try {
    const handler = HANDLERS[job.kind];
    job.result = await handler(job, log, ac.signal);
    job.status = ac.signal.aborted ? 'cancelled' : 'done';
  } catch (err: any) {
    job.status = ac.signal.aborted ? 'cancelled' : 'error';
    job.error = err?.message ?? String(err);
    log(`✖ ${job.error}`);
    await resetPages(job, job.error).catch(() => {});
  } finally {
    job.finishedAt = now();
    controllers.delete(job.id);
    persist();
  }
}

let persistTimer: NodeJS.Timeout | null = null;
function persistSoon() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persist();
  }, 800);
}

/** Pages left "generating" by a job that failed go back to error. */
async function resetPages(job: Job, error = t('cancelled')) {
  if (!job.projectId) return;
  if (job.kind === 'generate-pages' && job.pageIds?.length) {
    await mutateProject(job.projectId, (p) => {
      for (const pg of p.pages) if (job.pageIds!.includes(pg.id) && (pg.status === 'generating' || pg.status === 'queued')) {
        pg.status = 'error';
        pg.error = error;
      }
    });
  }
  if (job.kind === 'generate-cover') {
    await mutateProject(job.projectId, (p) => {
      if (p.cover.status === 'generating' || p.cover.status === 'queued') {
        p.cover.status = 'error';
        p.cover.error = error;
      }
    });
  }
}

/** Marks the pages as queued and creates the generation jobs in batches. */
export async function enqueuePageGeneration(projectId: string, name: string, ids: string[]): Promise<Job[]> {
  const cfg = getConfig();
  const size = Math.max(1, cfg.batchSize);
  await mutateProject(projectId, (pp) => {
    for (const pg of pp.pages)
      if (ids.includes(pg.id)) {
        pg.status = 'queued';
        pg.error = undefined;
      }
  });
  const created: Job[] = [];
  for (let i = 0; i < ids.length; i += size) {
    const batch = ids.slice(i, i + size);
    created.push(enqueue('generate-pages', t('Generate {n} page(s) · {name}', { n: batch.length, name }), { projectId, pageIds: batch, budgetCredits: cfg.maxCreditsPerImage * batch.length }));
  }
  return created;
}

type Handler = (job: Job, log: (s: string) => void, signal: AbortSignal) => Promise<unknown>;

const agentTools = () => [`mcp__${getConfig().everygenServer}`, 'Read', 'Bash(sleep:*)'];

const HANDLERS: Record<JobKind, Handler> = {
  async 'generate-refs'(job, log, signal) {
    const p = readProject(job.projectId!);
    const count = Math.max(1, Math.min(5, Number(job.params?.count) || 3));
    const cfg = getConfig();
    const ratio = ratioWords(pageAspect(getTrim(p.book.trim)));
    // references uploaded by the user guide the style; previously generated ones don't (for variety)
    const images = p.references.filter((r) => !r.generated).slice(0, 3).map((r) => path.join(projectDir(p.id), 'refs', r.file));
    const parallel = Math.max(1, Math.min(5, cfg.codexParallel || 3));
    const offset = p.references.filter((r) => r.generated).length; // continue the sequence of variations
    log(t('Generating {count} reference(s) in Codex · {parallel} in parallel…', { count, parallel }));
    const queue = Array.from({ length: count }, (_, i) => i);
    let ok = 0;
    const errors: string[] = [];
    const worker = async () => {
      for (let i = queue.shift(); i !== undefined && !signal.aborted; i = queue.shift()) {
        const { label, prompt } = referencePrompt(p, offset + i);
        log(t('→ reference {n} ({label}): generating…', { n: i + 1, label }));
        try {
          const res = await runCodexImage({
            prompt: `${prompt} Aspect ratio: ${ratio}.`,
            images,
            cwd: projectDir(p.id),
            onLog: (s) => (s.startsWith('💬') ? undefined : log(`  [r${i + 1}] ${s}`)),
            signal,
          });
          const id = newId('ref_');
          const name = `${id}${path.extname(res.file) || '.png'}`;
          fs.copyFileSync(res.file, path.join(projectDir(p.id), 'refs', name));
          await mutateProject(p.id, (pp) => {
            pp.references.push({ id, file: name, original: `codex · ${label}`, note: t('Generated by Codex ({label})', { label }), generated: 'codex', createdAt: now() });
          });
          ok++;
          log(t('✔ reference {n} saved', { n: i + 1 }));
        } catch (e: any) {
          errors.push(e.message);
          log(t('✖ reference {n}: {error}', { n: i + 1, error: e.message }));
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(parallel, count) }, worker));
    if (!ok && errors.length) throw new Error(errors[0]);
    return { created: ok, failed: errors.length };
  },

  async 'cover-auto'(job, log, signal) {
    const p = readProject(job.projectId!);
    const files = sampleDrawings(p, 6);
    const coverFile = p.cover.image && fs.existsSync(path.join(projectDir(p.id), p.cover.image)) ? p.cover.image : null;
    log(
      coverFile
        ? t('Claude is looking at {n} drawing(s) and the cover art to fill in the cover…', { n: files.length })
        : t('Claude is looking at {n} drawing(s) to fill in the cover…', { n: files.length }),
    );
    const res = await runClaude({ prompt: coverAutoPrompt(p, files, coverFile, interiorPageCount(p)), cwd: projectDir(p.id), allowedTools: ['Read'], onLog: log, signal });
    job.costUsd = res.costUsd;
    const out = extractJson(res.text);
    const back = hexOr(out.backColor, p.cover.backColor);
    const text = readableOn(back, hexOr(out.textColor, p.cover.textColor));
    const badge = badgeSafe(hexOr(out.badgeColor, p.cover.badgeColor || '#FF5C8A'));
    await mutateProject(p.id, (pp) => {
      if (out.prompt) pp.cover.prompt = String(out.prompt).trim();
      if (out.backText) pp.cover.backText = String(out.backText).trim();
      Object.assign(pp.cover, { backColor: back, textColor: text, badgeColor: badge });
    });
    log(t('✔ cover filled in · background {back}, text {text}, badge {badge}', { back, text, badge }));
    for (const h of scanOnly(readProject(p.id), 'cover')) log(t('⚠ IP: "{term}" in {where}', { term: h.term, where: h.where }));
    if (job.params?.thenGenerate) {
      await mutateProject(p.id, (pp) => void (pp.cover.status = 'queued'));
      enqueue('generate-cover', t('Generate cover · {name}', { name: p.name }), { projectId: p.id, budgetCredits: getConfig().maxCreditsPerImage });
      log(t('→ cover art sent to the queue'));
    }
    return out;
  },

  async 'analyze-refs'(job, log, signal) {
    const p = readProject(job.projectId!);
    if (!p.references.length) throw new Error(t('Add reference images first.'));
    log(t('Claude is analyzing {n} reference(s)…', { n: p.references.length }));
    const res = await runClaude({ prompt: analyzeRefsPrompt(p), cwd: projectDir(p.id), allowedTools: ['Read'], onLog: log, signal });
    job.costUsd = res.costUsd;
    const out = extractJson(res.text);
    await mutateProject(p.id, (pp) => {
      pp.book.styleNotes = String(out.styleNotes ?? '').trim();
    });
    log(t('✔ style notes updated'));
    return out;
  },

  async 'plan-pages'(job, log, signal) {
    const p = readProject(job.projectId!);
    const count = Number(job.params?.count ?? Math.max(1, p.book.targetPages - p.pages.length));
    log(t('Claude is planning {count} page(s)…', { count }));
    const hint = job.params?.hint ? String(job.params.hint) : '';
    const res = await runClaude({ prompt: planPagesPrompt(p, count, hint), cwd: projectDir(p.id), onLog: log, signal, timeoutMs: 10 * 60_000 });
    job.costUsd = res.costUsd;
    const out = extractJson<{ pages: { prompt: string; caption?: string }[]; coverPrompt?: string }>(res.text);
    let newIds: string[] = [];
    const added = await mutateProject(p.id, (pp) => {
      const items: Page[] = (out.pages ?? []).filter((x) => x?.prompt).slice(0, count).map((x) => ({
        id: newId('pg_'),
        prompt: String(x.prompt).trim(),
        caption: String(x.caption ?? '').trim(),
        status: 'draft',
        versions: [],
      }));
      pp.pages.push(...items);
      newIds = items.map((x) => x.id);
      if (pp.pages.length > pp.book.targetPages) pp.book.targetPages = pp.pages.length;
      if (!pp.cover.prompt && out.coverPrompt) pp.cover.prompt = out.coverPrompt;
      return items.length;
    });
    log(t('✔ {n} page(s) added', { n: added }));
    if (job.params?.thenGenerate && newIds.length) {
      const jobs = await enqueuePageGeneration(p.id, p.name, newIds);
      log(t('→ {n} image(s) sent to Codex ({batches} batch(es))', { n: newIds.length, batches: jobs.length }));
    }
    for (const h of scanProject(readProject(p.id)).filter((x) => x.level === 'error')) log(t('⚠ IP: "{term}" in {where}: review this page', { term: h.term, where: h.where }));
    return { added };
  },

  async listing(job, log, signal) {
    const p = readProject(job.projectId!);
    const n = interiorPageCount(p);
    const r = royalty(1, getTrim(p.book.trim), n, getConfig().printCost);
    const suggested = bookSuggestedPrice(p, n, getConfig().printCost).price;
    log(t('Claude is writing the listing (title, description, keywords, categories)…'));
    const res = await runClaude({ prompt: listingPrompt(p, n, { min: r.minPrice, suggested }), cwd: projectDir(p.id), onLog: log, signal });
    job.costUsd = res.costUsd;
    const out = extractJson(res.text);
    await mutateProject(p.id, (pp) => {
      pp.listing = {
        title: String(out.title ?? pp.book.title),
        subtitle: String(out.subtitle ?? ''),
        description: String(out.description ?? ''),
        keywords: (out.keywords ?? []).map(String).slice(0, 7),
        categories: (out.categories ?? []).map(String).slice(0, 3),
        price: Number(out.price) || suggested,
        readingAge: String(out.readingAge ?? pp.book.ageRange ?? ''),
        notes: String(out.notes ?? ''),
      };
    });
    log(t('✔ listing created'));
    for (const h of scanOnly(readProject(p.id), 'listing'))
      log(h.level === 'error' ? t('⚠ IP: "{term}" in {where}', { term: h.term, where: h.where }) : t('⚠ metadata: "{term}" in {where}', { term: h.term, where: h.where }));
    return out;
  },

  async account(job, log, signal) {
    const cfg = getConfig();
    log(t('Checking the EveryGen account and models (no credits spent)…'));
    const res = await runClaude({
      prompt: accountPrompt(cfg),
      cwd: DATA,
      model: cfg.claudeAgentModel,
      useMcp: true,
      requireMcp: cfg.everygenServer,
      allowedTools: agentTools(),
      onLog: log,
      signal,
    });
    job.costUsd = res.costUsd;
    const out = extractJson(res.text);
    if (out.credits == null && !out.imageModels?.length) throw new Error(t('EveryGen returned no account data: {text}', { text: String(res.text).slice(0, 300) }));
    saveConfig({
      account: { credits: num(out.credits), plan: out.plan ?? undefined, checkedAt: now(), raw: out },
      capabilities: { checkedAt: now(), models: out.imageModels, creditsPerImage: num(out.creditsPerImage), raw: out },
    });
    log(t('✔ credits: {credits} · per image: {perImage}', { credits: out.credits ?? '?', perImage: out.creditsPerImage ?? '?' }));
    return out;
  },

  async quote(job, log, signal) {
    return HANDLERS.account(job, log, signal);
  },

  async 'generate-pages'(job, log, signal) {
    const cfg = getConfig();
    const p = readProject(job.projectId!);
    const pages = p.pages.filter((pg) => job.pageIds!.includes(pg.id));
    if (!pages.length) throw new Error(t('no pages found'));
    await mutateProject(p.id, (pp) => {
      for (const pg of pp.pages) if (job.pageIds!.includes(pg.id)) {
        pg.status = 'generating';
        pg.error = undefined;
      }
    });
    let ok = 0;
    const onResult = async (pageId: string, r: GenResult) => {
      if ('error' in r) {
        await setPageError(p.id, pageId, r.error);
        log(`✖ ${pageId}: ${r.error}`);
        return;
      }
      try {
        const out = await savePageImage(p, pageId, r);
        ok++;
        log(t('✔ {page} saved ({w}×{h}px)', { page: pageId, w: out.width, h: out.height }));
      } catch (e: any) {
        await setPageError(p.id, pageId, e.message);
        log(`✖ ${pageId}: ${e.message}`);
      }
    };
    if (cfg.imageProvider === 'everygen') await everygenGenerate(job, p, pages, onResult, log, signal);
    else await codexGenerate(p, pages, onResult, log, signal);
    if (!ok) throw new Error(t('no images generated in this batch'));
    return { ok, total: pages.length };
  },

  async 'generate-cover'(job, log, signal) {
    const cfg = getConfig();
    const p = readProject(job.projectId!);
    await mutateProject(p.id, (pp) => {
      pp.cover.status = 'generating';
      pp.cover.error = undefined;
    });
    const trim = getTrim(p.book.trim);
    let r: Exclude<GenResult, { error: string }>;
    if (cfg.imageProvider === 'everygen') {
      const items: GenItem[] = [{ key: 'cover', prompt: composeCoverPrompt(p), ratio: pageAspect(trim) }];
      log(t('Generating cover art on EveryGen…'));
      const res = await runClaude({
        prompt: generatePrompt(cfg, p, items, { budget: job.budgetCredits ?? cfg.maxCreditsPerImage, kind: 'cover' }),
        cwd: projectDir(p.id),
        model: cfg.claudeAgentModel,
        useMcp: true,
        requireMcp: cfg.everygenServer,
        allowedTools: agentTools(),
        onLog: log,
        signal,
      });
      job.costUsd = res.costUsd;
      const out = extractJson<GenOutput>(res.text);
      await saveRefAssets(p.id, out);
      const x = out.results?.find((y) => y.key === 'cover') ?? out.results?.[0];
      if (!x?.url || x.status !== 'done') throw new Error(x?.error || t('cover not generated'));
      r = { raw: await download(x.url), ext: extFromUrl(x.url), source: 'everygen', model: x.model, credits: num(x.credits) };
    } else {
      log(t('Generating cover art in Codex (image_gen)…'));
      // with drawings ready, they become the character reference for the cover
      const pageRefs = sampleDrawings(p, 3).map((f) => path.join(projectDir(p.id), f));
      const res = await runCodexImage({
        prompt: `${composeCoverPrompt(p)} Aspect ratio: ${ratioWords(pageAspect(trim))}.`,
        images: pageRefs.length ? pageRefs : refImages(p),
        imagesNote: pageRefs.length
          ? 'The attached images are black-and-white interior pages of this coloring book. Use them ONLY as the character reference (same characters, proportions and design). The cover itself must be a FULL-COLOR illustration, not line art.'
          : undefined,
        cwd: projectDir(p.id),
        onLog: log,
        signal,
      });
      r = { raw: fs.readFileSync(res.file), ext: path.extname(res.file), source: 'codex', model: 'codex image_gen' };
    }
    const stamp = Date.now().toString(36);
    const rawRel = `cover/raw-${stamp}${r.ext}`;
    const fileRel = `cover/front-${stamp}.jpg`;
    fs.writeFileSync(path.join(projectDir(p.id), rawRel), r.raw);
    fs.writeFileSync(path.join(projectDir(p.id), fileRel), await processCover(r.raw, trim.w + BLEED, trim.h + 2 * BLEED, FRONT_ART_INSET));
    await mutateProject(p.id, (pp) => {
      pp.cover.versions.push({ file: fileRel, raw: rawRel, source: r.source, model: r.model, credits: r.credits, at: now(), safe: true });
      pp.cover.image = fileRel;
      pp.cover.status = 'done';
    });
    log(t('✔ cover saved'));
    return { file: fileRel };
  },
};

type GenResult = { raw: Buffer; ext: string; source: 'everygen' | 'codex'; model?: string; credits?: number } | { error: string };
type OnResult = (pageId: string, r: GenResult) => Promise<void>;

/** Codex: one `codex exec` call per page, several in parallel; each page is saved as soon as it finishes. */
async function codexGenerate(p: Project, pages: Page[], onResult: OnResult, log: (s: string) => void, signal: AbortSignal) {
  const cfg = getConfig();
  const ratio = ratioWords(pageAspect(getTrim(p.book.trim)));
  const images = refImages(p);
  const parallel = Math.max(1, Math.min(6, cfg.codexParallel || 3));
  log(
    images.length
      ? t('Generating {n} page(s) in Codex (image_gen) · {parallel} in parallel · {refs} reference(s)…', { n: pages.length, parallel, refs: images.length })
      : t('Generating {n} page(s) in Codex (image_gen) · {parallel} in parallel…', { n: pages.length, parallel }),
  );
  const queue = [...pages];
  const worker = async () => {
    for (let pg = queue.shift(); pg && !signal.aborted; pg = queue.shift()) {
      const n = p.pages.findIndex((x) => x.id === pg!.id) + 1;
      log(t('→ page {n}: generating…', { n }));
      try {
        const res = await runCodexImage({
          prompt: `${composeImagePrompt(p, pg)} Aspect ratio: ${ratio}.`,
          images,
          cwd: projectDir(p.id),
          onLog: (s) => (s.startsWith('💬') ? undefined : log(`  [p${n}] ${s}`)),
          signal,
        });
        await onResult(pg.id, { raw: fs.readFileSync(res.file), ext: path.extname(res.file), source: 'codex', model: 'codex image_gen' });
      } catch (e: any) {
        await onResult(pg.id, { error: e.message });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, pages.length) }, worker));
}

/** EveryGen: Claude drives the MCP for a batch and returns URLs. */
async function everygenGenerate(job: Job, p: Project, pages: Page[], onResult: OnResult, log: (s: string) => void, signal: AbortSignal) {
  const cfg = getConfig();
  const ratio = pageAspect(getTrim(p.book.trim));
  const items: GenItem[] = pages.map((pg) => ({ key: pg.id, prompt: composeImagePrompt(p, pg), ratio }));
  const budget = job.budgetCredits ?? cfg.maxCreditsPerImage * items.length;
  log(t('Generating {n} page(s) on EveryGen (ratio {ratio}, budget {budget} credits)…', { n: items.length, ratio, budget }));
  const res = await runClaude({
    prompt: generatePrompt(cfg, p, items, { budget, kind: 'pages' }),
    cwd: projectDir(p.id),
    model: cfg.claudeAgentModel,
    useMcp: true,
    requireMcp: cfg.everygenServer,
    allowedTools: agentTools(),
    onLog: log,
    signal,
  });
  job.costUsd = res.costUsd;
  const out = extractJson<GenOutput>(res.text);
  await saveRefAssets(p.id, out);
  for (const pg of pages) {
    const r = out.results?.find((x) => x.key === pg.id);
    if (!r || r.status !== 'done' || !r.url) {
      await onResult(pg.id, { error: r?.error || t('no result from EveryGen') });
      continue;
    }
    try {
      await onResult(pg.id, { raw: await download(r.url), ext: extFromUrl(r.url), source: 'everygen', model: r.model, credits: num(r.credits) });
    } catch (e: any) {
      await onResult(pg.id, { error: e.message });
    }
  }
  if (out.creditsRemaining != null) saveConfig({ account: { ...getConfig().account, credits: num(out.creditsRemaining), checkedAt: now() } });
}

async function savePageImage(p: Project, pageId: string, r: Exclude<GenResult, { error: string }>) {
  const trim = getTrim(p.book.trim);
  const m = Math.max(p.book.safeMargin, 0.375);
  const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const rawRel = `pages/raw/${pageId}-${stamp}${r.ext || '.png'}`;
  const fileRel = `pages/${pageId}-${stamp}.png`;
  fs.writeFileSync(path.join(projectDir(p.id), rawRel), r.raw);
  const processed = await processLineArt(r.raw, { maxWIn: trim.w - 2 * m, maxHIn: trim.h - 2 * m, threshold: p.book.lineThreshold });
  fs.writeFileSync(path.join(projectDir(p.id), fileRel), processed.buffer);
  await mutateProject(p.id, (pp) => {
    const pg = pp.pages.find((x) => x.id === pageId);
    if (!pg) return;
    pg.versions.push({ file: fileRel, raw: rawRel, source: r.source, model: r.model, credits: r.credits, at: now() });
    Object.assign(pg, { image: fileRel, status: 'done', error: undefined, widthPx: processed.width, heightPx: processed.height });
  });
  return processed;
}

async function setPageError(projectId: string, pageId: string, error: string) {
  await mutateProject(projectId, (pp) => {
    const pg = pp.pages.find((x) => x.id === pageId);
    if (pg) Object.assign(pg, { status: 'error', error });
  });
}

/** Ready drawings spread across the book (approved first), paths relative to the project. */
function sampleDrawings(p: Project, n: number): string[] {
  const ready = p.pages.filter((pg) => pg.image && (pg.status === 'approved' || pg.status === 'done'));
  const sorted = [...ready.filter((x) => x.status === 'approved'), ...ready.filter((x) => x.status !== 'approved')];
  if (sorted.length <= n) return sorted.map((x) => x.image!);
  const step = sorted.length / n;
  return Array.from({ length: n }, (_, i) => sorted[Math.floor(i * step)].image!);
}

// ---- colors
const hexOr = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toUpperCase() : fallback);
function lum(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** Ensures readable contrast (WCAG 4.5:1); otherwise switches to near-black or white. */
function readableOn(bg: string, fg: string) {
  if (contrast(bg, fg) >= 4.5) return fg;
  return contrast(bg, '#2B2238') >= contrast(bg, '#FFFFFF') ? '#2B2238' : '#FFFFFF';
}
/** The badge has white text: darken the color until the contrast is reasonable. */
function badgeSafe(hex: string) {
  let c = hex;
  for (let i = 0; i < 10 && contrast(c, '#FFFFFF') < 3; i++)
    c = '#' + [1, 3, 5].map((k) => Math.round(parseInt(c.slice(k, k + 2), 16) * 0.88).toString(16).padStart(2, '0')).join('').toUpperCase();
  return c;
}

/** Up to 3 references attached to Codex (absolute paths). */
function refImages(p: Project): string[] {
  return p.references.slice(0, 3).map((r) => path.join(projectDir(p.id), 'refs', r.file));
}

function ratioWords(r: string) {
  return r === '1:1' ? 'square 1:1' : `portrait ${r} (taller than wide)`;
}

interface GenOutput {
  results?: { key: string; status: string; url?: string; credits?: number; model?: string; error?: string }[];
  referenceAssets?: { refId: string; assetId: string }[];
  creditsRemaining?: number | null;
}

async function saveRefAssets(projectId: string, out: GenOutput) {
  if (!out.referenceAssets?.length) return;
  await mutateProject(projectId, (p: Project) => {
    for (const ra of out.referenceAssets!) {
      const r = p.references.find((x) => x.id === ra.refId);
      if (r && ra.assetId) r.everygenAssetId = ra.assetId;
    }
  });
}

/**
 * IP scan limited to the cover or listing texts. Scans a copy of the project with every other
 * field blanked, so it doesn't depend on the (translated) `where` labels from ip-safety.ts.
 */
function scanOnly(p: Project, part: 'cover' | 'listing'): IpHit[] {
  return scanProject({
    book: { title: '', subtitle: '', theme: '', styleNotes: '' },
    pages: [],
    cover: part === 'cover' ? p.cover : { prompt: '', backText: '' },
    listing: part === 'listing' ? p.listing : { title: '', subtitle: '', description: '', keywords: [] },
  });
}

const num = (v: unknown) => (v == null || v === '' || isNaN(Number(v)) ? undefined : Number(v));
function extFromUrl(u: string) {
  const m = /\.(png|jpe?g|webp)(?:\?|$)/i.exec(u);
  return m ? `.${m[1].toLowerCase()}` : '.png';
}
