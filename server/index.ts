import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { marked } from 'marked';
import { CATEGORIES } from './categories.js';
import { STYLE_PRESETS } from './styles.js';
import { MIN_DPI, MIN_PAGES, SPINE_TEXT_MIN_PAGES, TRIM_SIZES, coverSize, getTrim, insideMargin, royalty, bookSuggestedPrice, BLEED, FRONT_ART_INSET, printingCost, suggestPrice } from './kdp.js';
import { DATA, WEB_DIST, docsDir, insideProject, projectDir } from './paths.js';
import { LANGS, currentLang, t } from './i18n.js';
import { createProject, defaultAgeRange, deleteProject, getConfig, listProjects, mutateProject, newId, now, readProject, saveConfig } from './store.js';
import { cancelJob, enqueue, enqueuePageGeneration, listJobs } from './jobs.js';
import { buildCover, buildInterior, interiorPageCount, pageCountForDrawings } from './pdf.js';
import { composeCoverPrompt, composeImagePrompt, rewritePagePrompt, suggestBookPrompt } from './prompts.js';
import { scanProject, scanText } from './ip-safety.js';
import { extractJson, runClaude } from './claude.js';
import { processCover, processLineArt, thumb } from './images.js';
import { resolveClaude } from './claude.js';
import { codexStatus } from './codex.js';
import { DEFAULT_FINANCE, earnings, usdBrl } from './money.js';
import type { Page, Project } from './types.js';
import { drawingCount } from './counts.js';

const app = express();
app.use(express.json({ limit: '5mb' }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024 } });

const wrap = (fn: (req: Request, res: Response) => unknown) => (req: Request, res: Response, next: NextFunction) =>
  Promise.resolve(fn(req, res)).catch(next);
const pid = (req: Request) => String(req.params.id);

// ---------------------------------------------------------------- meta / config
let codexCache: { at: number; v: Awaited<ReturnType<typeof codexStatus>> } | null = null;
async function codexStatusCached(force = false) {
  if (force || !codexCache || Date.now() - codexCache.at > 5 * 60_000) codexCache = { at: Date.now(), v: await codexStatus() };
  return codexCache.v;
}

app.get('/api/meta', wrap(async (_req, res) => {
  const cfg = getConfig();
  res.json({
    provider: cfg.imageProvider,
    codex: cfg.imageProvider === 'codex' ? await codexStatusCached() : null,
    language: currentLang(),
    languages: LANGS.map(({ id, label }) => ({ id, label })),
    // labels are English in the source and translated for the UI here
    categories: CATEGORIES.map((c) => ({ ...c, label: t(c.label), short: t(c.short), description: t(c.description) })),
    trims: TRIM_SIZES.map((tr) => ({ ...tr, label: t(tr.label), note: tr.note ? t(tr.note) : tr.note })),
    styles: STYLE_PRESETS.map((st) => ({ ...st, label: t(st.label) })),
    kdp: { MIN_PAGES, MIN_DPI, SPINE_TEXT_MIN_PAGES },
    claude: resolveClaude(),
    account: cfg.account ?? null,
    capabilities: cfg.capabilities ?? null,
  });
}));
app.get('/api/config', (_req, res) => res.json(getConfig()));
app.put('/api/config', (req, res) => {
  const { account: _a, capabilities: _c, ...patch } = req.body ?? {};
  if (patch.language && patch.language !== getConfig().language) codexCache = null; // its status text is localized
  res.json(saveConfig(patch));
});

// ---------------------------------------------------------------- projects
app.get('/api/projects', (_req, res) => {
  res.json(
    listProjects().map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      title: p.book.title,
      theme: p.book.theme,
      audience: p.book.audience,
      style: p.book.style,
      updatedAt: p.updatedAt,
      pages: p.pages.length,
      done: p.pages.filter((x) => x.status === 'done' || x.status === 'approved').length,
      approved: p.pages.filter((x) => x.status === 'approved').length,
      cover: p.cover.image ? `/api/projects/${p.id}/file/${p.cover.image}?w=200` : null,
      exported: p.exports.length > 0,
    })),
  );
});

app.post('/api/projects', (req, res) => {
  const name = String(req.body?.name ?? '').trim() || t('New book');
  res.json(createProject({ name, category: req.body?.category, theme: req.body?.theme }));
});

app.get('/api/projects/:id', (req, res) => res.json(readProject(pid(req))));

app.patch(
  '/api/projects/:id',
  wrap(async (req, res) => {
    const b = req.body ?? {};
    const p = await mutateProject(pid(req), (p) => {
      if (typeof b.name === 'string') p.name = b.name;
      // changing the audience updates the badge age, if it was still the default
      if (b.book?.audience && b.book.ageRange === undefined && p.book.ageRange === defaultAgeRange(p.book.audience)) b.book.ageRange = defaultAgeRange(b.book.audience);
      if (b.book) p.book = { ...p.book, ...b.book, language: 'en', extras: { ...p.book.extras, ...(b.book.extras ?? {}) } };
      if (b.cover) p.cover = { ...p.cover, ...pick(b.cover, ['prompt', 'overlayTitle', 'backColor', 'backText', 'textColor', 'ageBadge', 'badgeColor', 'countBadge', 'countBadgeColor']) };
      if (b.listing) p.listing = { ...p.listing, ...b.listing };
      if (b.checklist) p.checklist = { ...p.checklist, ...b.checklist };
      if (b.review && typeof b.review === 'object') {
        p.review ??= {};
        for (const [k, v] of Object.entries(b.review as Record<string, any>)) {
          if (v && typeof v.sig === 'string') p.review[k] = { at: now(), sig: v.sig };
          else delete p.review[k];
        }
      }
      return p;
    });
    res.json(p);
  }),
);

app.delete(
  '/api/projects/:id',
  wrap(async (req, res) => {
    await deleteProject(pid(req));
    res.json({ ok: true });
  }),
);

/** Duplicates settings + references (no pages): the starting point for the next book in a series. */
app.post(
  '/api/projects/:id/duplicate',
  wrap(async (req, res) => {
    const src = readProject(pid(req));
    const name = String(req.body?.name ?? '').trim() || t('{name} (copy)', { name: src.name });
    const dst = createProject({ name, category: src.category, theme: req.body?.theme ?? src.book.theme });
    for (const r of src.references) fs.copyFileSync(insideProject(src.id, `refs/${r.file}`), insideProject(dst.id, `refs/${r.file}`));
    const out = await mutateProject(dst.id, (p) => {
      p.book = { ...src.book, title: name, theme: req.body?.theme ?? src.book.theme };
      p.references = src.references.map((r) => ({ ...r }));
      p.cover = { ...p.cover, backColor: src.cover.backColor, textColor: src.cover.textColor, overlayTitle: src.cover.overlayTitle };
      p.listing = { ...p.listing, price: src.listing.price };
      return p;
    });
    res.json(out);
  }),
);

app.post('/api/projects/:id/open-folder', (req, res) => {
  const dir = projectDir(pid(req));
  const cmd = process.platform === 'win32' ? 'explorer' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  spawn(cmd, [dir], { detached: true, stdio: 'ignore' }).unref();
  res.json({ ok: true, dir });
});

/** KDP summary / pre-check. */
app.get(
  '/api/projects/:id/summary',
  wrap(async (req, res) => {
    const p = readProject(pid(req));
    const s = summary(p);
    const cfg = getConfig();
    const fx = await usdBrl(cfg);
    const finance = { ...DEFAULT_FINANCE, ...(cfg.finance ?? {}) };
    const fxInfo = { rate: fx.rate, at: fx.at, source: fx.source };
    res.json({
      ...s,
      earnings: {
        current: earnings(p.listing.price || 0, s.royalty.rate, s.royalty.cost, fxInfo, finance),
        suggested: earnings(s.suggested.price, s.suggested.rate, s.royalty.cost, fxInfo, finance),
      },
    });
  }),
);

function summary(p: Project) {
  const trim = getTrim(p.book.trim);
  const pageCount = interiorPageCount(p);
  const cover = coverSize(trim, pageCount, p.book.paper);
  const roy = royalty(p.listing.price || 0, trim, pageCount, getConfig().printCost);
  const ready = p.pages.filter((x) => x.image && (x.status === 'done' || x.status === 'approved'));
  const issues: { level: 'error' | 'warn' | 'ok'; text: string }[] = [];
  const add = (level: 'error' | 'warn' | 'ok', text: string) => issues.push({ level, text });
  if (!ready.length) add('error', t('No pages ready.'));
  else add('ok', t('{n} drawing(s) ready ({approved} approved).', { n: ready.length, approved: p.pages.filter((x) => x.status === 'approved').length }));
  const pending = p.pages.filter((x) => x.status === 'done').length;
  if (pending) add('warn', t('{n} generated page(s) not reviewed/approved yet.', { n: pending }));
  const lowRes = ready.filter((x) => x.widthPx && x.widthPx < 1500);
  if (lowRes.length) add('warn', t('{n} image(s) with low resolution.', { n: lowRes.length }));
  if (!p.cover.image) add('error', t('Cover has no art.'));
  if (!p.book.author) add('warn', t('Author/brand not set (it appears on the cover, the title page and KDP).'));
  if (!p.listing.description) add('warn', t('Listing (description/keywords) not created yet.'));
  if (p.listing.keywords.filter(Boolean).length < 7) add('warn', t('Use all 7 KDP keywords.'));
  if ((p.listing.title + p.listing.subtitle).length > 199) add('error', t('Title + subtitle exceed 200 characters.'));
  if (p.listing.price && p.listing.price < roy.minPrice) add('error', t('Price below the minimum (US$ {min}).', { min: roy.minPrice }));
  if (pageCount < SPINE_TEXT_MIN_PAGES) add('warn', t('No spine text (needs {min}+ pages; currently {n}).', { min: SPINE_TEXT_MIN_PAGES, n: pageCount }));
  const ip = scanProject(p);
  for (const h of ip)
    add(
      h.level,
      h.level === 'error'
        ? t('Intellectual property: "{term}" ({kind}) in {where}. Remove it or replace it with something original.', { term: h.term, kind: t(h.kind), where: h.where })
        : t('Metadata: "{term}" in {where}. KDP does not allow this kind of term.', { term: h.term, where: h.where }),
    );
  if (!ip.length) add('ok', t('No protected brand/character terms found in the texts and prompts.'));
  return {
    pageCount,
    drawings: ready.length,
    trim,
    spineIn: cover.spine,
    cover: { w: cover.w, h: cover.h },
    gutterIn: insideMargin(pageCount),
    pdfSig: { interior: pdfSig(p, 'interior'), cover: pdfSig(p, 'cover') },
    // simulation for "add pages": what the book looks like with N drawings
    growth: [20, 30, 40, 50, 60].map((n) => {
      const pages = pageCountForDrawings(p, n);
      const sg = suggestPrice(trim, pages, n, p.book.audience, getConfig().printCost);
      return { drawings: n, pages, cost: printingCost(trim, pages, getConfig().printCost), price: sg.price, royalty: sg.royalty, rate: sg.rate };
    }),
    royalty: roy,
    suggested: bookSuggestedPrice(p, pageCount, getConfig().printCost),
    issues,
    ip,
  };
}

/** What goes into each PDF: if it changes after the export, the PDF is out of date. */
function pdfSig(p: Project, kind: 'interior' | 'cover') {
  const pages = p.pages.filter((x) => x.image && (x.status === 'done' || x.status === 'approved')).map((x) => `${x.image}|${x.caption}`);
  const b = p.book;
  const base = [b.title, b.subtitle, b.author, b.trim, b.bleed, b.paper, b.year, JSON.stringify(b.extras), pages.length];
  const data = kind === 'interior' ? [...base, ...pages] : [...base, pages.slice(0, 3).join(), b.ageRange, JSON.stringify(pick(p.cover, ['image', 'overlayTitle', 'backColor', 'backText', 'textColor', 'ageBadge', 'badgeColor', 'countBadge', 'countBadgeColor'])), drawingCount(p), p.listing.description];
  let h = 5381;
  for (const ch of JSON.stringify(data)) h = ((h << 5) + h + ch.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
}

// ---------------------------------------------------------------- project files
app.get(
  '/api/projects/:id/file/*splat',
  wrap(async (req, res) => {
    const rel = ([] as string[]).concat((req.params as any).splat).join('/');
    const file = insideProject(pid(req), rel);
    if (!fs.existsSync(file)) return res.status(404).end();
    const w = Number(req.query.w);
    if (w && /\.(png|jpe?g|webp)$/i.test(file)) {
      res.type('image/webp').set('Cache-Control', 'max-age=31536000, immutable');
      return res.send(await thumb(file, Math.min(1200, w)));
    }
    if (req.query.download) res.attachment(path.basename(file));
    res.sendFile(file);
  }),
);

// ---------------------------------------------------------------- references
app.post(
  '/api/projects/:id/references',
  upload.array('files', 20),
  wrap(async (req, res) => {
    const files = (req.files as Express.Multer.File[]) ?? [];
    const p = await mutateProject(pid(req), async (p) => {
      for (const f of files) {
        const id = newId('ref_');
        const ext = (path.extname(f.originalname) || '.png').toLowerCase();
        const name = `${id}${ext}`;
        fs.writeFileSync(insideProject(p.id, `refs/${name}`), f.buffer);
        p.references.push({ id, file: name, original: f.originalname, note: '', createdAt: now() });
      }
      return p;
    });
    res.json(p);
  }),
);

app.patch(
  '/api/projects/:id/references/:refId',
  wrap(async (req, res) => {
    res.json(
      await mutateProject(pid(req), (p) => {
        const r = p.references.find((x) => x.id === req.params.refId);
        if (r && typeof req.body?.note === 'string') r.note = req.body.note;
        return p;
      }),
    );
  }),
);

app.delete(
  '/api/projects/:id/references/:refId',
  wrap(async (req, res) => {
    res.json(
      await mutateProject(pid(req), (p) => {
        const r = p.references.find((x) => x.id === req.params.refId);
        if (r) fs.rmSync(insideProject(p.id, `refs/${r.file}`), { force: true });
        p.references = p.references.filter((x) => x.id !== req.params.refId);
        return p;
      }),
    );
  }),
);

// ---------------------------------------------------------------- pages
app.post(
  '/api/projects/:id/pages',
  wrap(async (req, res) => {
    const items: { prompt: string; caption?: string }[] = Array.isArray(req.body?.pages) ? req.body.pages : [req.body];
    res.json(
      await mutateProject(pid(req), (p) => {
        for (const it of items) if (it?.prompt?.trim())
          p.pages.push({ id: newId('pg_'), prompt: it.prompt.trim(), caption: it.caption?.trim() ?? '', status: 'draft', versions: [] });
        return p;
      }),
    );
  }),
);

app.patch(
  '/api/projects/:id/pages/:pageId',
  wrap(async (req, res) => {
    res.json(
      await mutateProject(pid(req), (p) => {
        const pg = findPage(p, String(req.params.pageId));
        const b = req.body ?? {};
        if (typeof b.prompt === 'string') pg.prompt = b.prompt;
        if (typeof b.caption === 'string') pg.caption = b.caption;
        if (b.status === 'approved' || b.status === 'done' || b.status === 'draft') {
          if (b.status !== 'draft' && !pg.image) throw httpError(400, t('page has no image'));
          pg.status = b.status;
        }
        if (typeof b.image === 'string') {
          const v = pg.versions.find((x) => x.file === b.image);
          if (!v) throw httpError(400, t('version not found'));
          pg.image = v.file;
          if (pg.status === 'draft' || pg.status === 'error') pg.status = 'done';
        }
        return p;
      }),
    );
  }),
);

app.post(
  '/api/projects/:id/pages/bulk',
  wrap(async (req, res) => {
    const ids: string[] = req.body?.ids ?? [];
    const action: string = req.body?.action;
    res.json(
      await mutateProject(pid(req), (p) => {
        if (action === 'delete') p.pages = p.pages.filter((x) => !ids.includes(x.id));
        if (action === 'approve') for (const pg of p.pages) if (ids.includes(pg.id) && pg.image) pg.status = 'approved';
        if (action === 'unapprove') for (const pg of p.pages) if (ids.includes(pg.id) && pg.status === 'approved') pg.status = 'done';
        if (action === 'reorder') {
          const map = new Map(p.pages.map((x) => [x.id, x]));
          const ordered = ids.map((id) => map.get(id)).filter(Boolean) as Page[];
          p.pages = [...ordered, ...p.pages.filter((x) => !ids.includes(x.id))];
        }
        return p;
      }),
    );
  }),
);

/** Manual image upload (no credits spent): useful for testing or for using your own art. */
app.post(
  '/api/projects/:id/pages/:pageId/upload',
  upload.single('file'),
  wrap(async (req, res) => {
    const f = req.file;
    if (!f) throw httpError(400, t('missing file'));
    const p0 = readProject(pid(req));
    const trim = getTrim(p0.book.trim);
    const m = Math.max(p0.book.safeMargin, 0.375);
    const processed = await processLineArt(f.buffer, { maxWIn: trim.w - 2 * m, maxHIn: trim.h - 2 * m, threshold: p0.book.lineThreshold });
    const stamp = Date.now().toString(36);
    const pageId = String(req.params.pageId);
    const rawRel = `pages/raw/${pageId}-${stamp}${path.extname(f.originalname).toLowerCase() || '.png'}`;
    const fileRel = `pages/${pageId}-${stamp}.png`;
    fs.writeFileSync(insideProject(p0.id, rawRel), f.buffer);
    fs.writeFileSync(insideProject(p0.id, fileRel), processed.buffer);
    res.json(
      await mutateProject(p0.id, (p) => {
        const pg = findPage(p, pageId);
        pg.versions.push({ file: fileRel, raw: rawRel, source: 'upload', at: now() });
        Object.assign(pg, { image: fileRel, status: 'done', error: undefined, widthPx: processed.width, heightPx: processed.height });
        return p;
      }),
    );
  }),
);

app.get('/api/projects/:id/pages/:pageId/prompt', (req, res) => {
  const p = readProject(pid(req));
  res.json({ prompt: composeImagePrompt(p, findPage(p, String(req.params.pageId))) });
});

// ---------------------------------------------------------------- cover
/** Reapplies the safe-area fit to an AI-generated version (from the original PNG). */
app.post(
  '/api/projects/:id/cover/refit',
  wrap(async (req, res) => {
    const p0 = readProject(pid(req));
    const v = p0.cover.versions.find((x) => x.file === (req.body?.file || p0.cover.image));
    if (!v?.raw || !fs.existsSync(insideProject(p0.id, v.raw))) throw httpError(400, t('this version has no original file'));
    const trim = getTrim(p0.book.trim);
    const fileRel = `cover/front-${Date.now().toString(36)}-safe.jpg`;
    fs.writeFileSync(insideProject(p0.id, fileRel), await processCover(fs.readFileSync(insideProject(p0.id, v.raw)), trim.w + BLEED, trim.h + 2 * BLEED, FRONT_ART_INSET));
    res.json(
      await mutateProject(p0.id, (p) => {
        p.cover.versions.push({ ...v, file: fileRel, at: now(), safe: true });
        p.cover.image = fileRel;
        p.cover.status = 'done';
        return p;
      }),
    );
  }),
);

app.post(
  '/api/projects/:id/cover/upload',
  upload.single('file'),
  wrap(async (req, res) => {
    const f = req.file;
    if (!f) throw httpError(400, t('missing file'));
    const p0 = readProject(pid(req));
    const trim = getTrim(p0.book.trim);
    const stamp = Date.now().toString(36);
    const fileRel = `cover/front-${stamp}.jpg`;
    fs.writeFileSync(insideProject(p0.id, fileRel), await processCover(f.buffer, trim.w + 0.125, trim.h + 0.25));
    res.json(
      await mutateProject(p0.id, (p) => {
        p.cover.versions.push({ file: fileRel, source: 'upload', at: now() });
        p.cover.image = fileRel;
        p.cover.status = 'done';
        return p;
      }),
    );
  }),
);

app.post(
  '/api/projects/:id/cover/version',
  wrap(async (req, res) => {
    res.json(
      await mutateProject(pid(req), (p) => {
        if (!p.cover.versions.some((v) => v.file === req.body?.file)) throw httpError(400, t('version not found'));
        p.cover.image = req.body.file;
        return p;
      }),
    );
  }),
);

app.get('/api/projects/:id/cover/prompt', (req, res) => res.json({ prompt: composeCoverPrompt(readProject(pid(req))) }));

// ---------------------------------------------------------------- export
app.post(
  '/api/projects/:id/export',
  wrap(async (req, res) => {
    const kind: 'cover' | 'interior' = req.body?.kind === 'cover' ? 'cover' : 'interior';
    const p = readProject(pid(req));
    const out = kind === 'cover' ? await buildCover(p) : await buildInterior(p);
    await mutateProject(p.id, (pp) => {
      pp.exports = [{ kind, file: out.file, at: now(), pageCount: out.pageCount, warnings: out.warnings, sig: pdfSig(p, kind) }, ...pp.exports.filter((e) => e.file !== out.file)].slice(0, 20);
    });
    res.json(out);
  }),
);

// ---------------------------------------------------------------- jobs (Claude/EveryGen)
app.get('/api/jobs', (req, res) => res.json(listJobs(req.query.projectId as string | undefined)));
app.post('/api/jobs/:jobId/cancel', (req, res) => {
  cancelJob(String(req.params.jobId));
  res.json({ ok: true });
});

app.post(
  '/api/projects/:id/jobs',
  wrap(async (req, res) => {
    const p = readProject(pid(req));
    const kind = req.body?.kind as string;
    const cfg = getConfig();
    const created = [];
    switch (kind) {
      case 'cover-auto':
        created.push(enqueue('cover-auto', t('Fill in cover with AI · {name}', { name: p.name }), { projectId: p.id, params: { thenGenerate: !!req.body?.thenGenerate } }));
        break;
      case 'generate-refs': {
        const count = Math.max(1, Math.min(5, Number(req.body?.count) || 3));
        created.push(enqueue('generate-refs', t('Generate {count} reference(s) · {name}', { count, name: p.name }), { projectId: p.id, params: { count } }));
        break;
      }
      case 'analyze-refs':
        created.push(enqueue('analyze-refs', t('Analyze references · {name}', { name: p.name }), { projectId: p.id }));
        break;
      case 'plan-pages': {
        const count = Math.max(1, Math.min(80, Number(req.body?.count) || p.book.targetPages - p.pages.length || 10));
        const params = { count, hint: String(req.body?.hint ?? '').slice(0, 500), thenGenerate: !!req.body?.thenGenerate };
        created.push(enqueue('plan-pages', params.thenGenerate ? t('Create {count} pages · {name}', { count, name: p.name }) : t('Plan {count} pages · {name}', { count, name: p.name }), { projectId: p.id, params }));
        break;
      }
      case 'listing':
        created.push(enqueue('listing', t('Create KDP listing · {name}', { name: p.name }), { projectId: p.id }));
        break;
      case 'generate-cover':
        await mutateProject(p.id, (pp) => void (pp.cover.status = 'queued'));
        created.push(enqueue('generate-cover', t('Generate cover · {name}', { name: p.name }), { projectId: p.id, budgetCredits: cfg.maxCreditsPerImage }));
        break;
      case 'generate-pages': {
        const ids: string[] = (req.body?.pageIds ?? []).filter((id: string) => p.pages.some((x) => x.id === id));
        if (!ids.length) throw httpError(400, t('select some pages'));
        created.push(...(await enqueuePageGeneration(p.id, p.name, ids)));
        break;
      }
      default:
        throw httpError(400, t('invalid job type'));
    }
    res.json(created);
  }),
);

/** New description for a page (Claude). Not saved: the UI shows it for the user to accept. */
app.post(
  '/api/projects/:id/pages/:pageId/rewrite',
  wrap(async (req, res) => {
    const p = readProject(pid(req));
    const pg = findPage(p, String(req.params.pageId));
    const change = String(req.body?.change ?? '').slice(0, 400).trim();
    let last: any = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await runClaude({ prompt: rewritePagePrompt(p, pg, change), cwd: projectDir(p.id), timeoutMs: 3 * 60_000 });
      const out = extractJson<{ prompt?: string; caption?: string }>(r.text);
      last = { prompt: String(out.prompt ?? '').trim(), caption: String(out.caption ?? '').trim() };
      if (!last.prompt) continue;
      const hits = scanText(`${last.prompt} ${last.caption}`, 'page').filter((h) => h.level === 'error');
      if (!hits.length) return res.json(last);
    }
    if (!last?.prompt) throw httpError(502, t('Claude did not return a description'));
    res.json({ ...last, warning: t('contains a protected term; review it before using it') });
  }),
);

/** Suggests a new theme + working title (does not repeat existing projects). */
app.post(
  '/api/suggest-book',
  wrap(async (req, res) => {
    const b = req.body ?? {};
    const existing = listProjects().map((p) => ({ name: p.name, theme: p.book.theme, title: p.book.title }));
    const avoid: string[] = Array.isArray(b.avoid) ? b.avoid.slice(-15).map(String) : [];
    let last: any = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const out = await runClaude({
        prompt: suggestBookPrompt({
          audience: String(b.audience ?? 'kids'),
          style: String(b.style ?? 'kids-cartoon'),
          trim: String(b.trim ?? '8.5x11'),
          pages: Number(b.pages) || 30,
          hint: b.hint ? String(b.hint).slice(0, 300) : undefined,
          ageRange: b.ageRange ? String(b.ageRange) : defaultAgeRange(String(b.audience ?? 'kids')),
          existing,
          avoid: last ? [...avoid, `${last.name} (contains a protected term)`] : avoid,
          today: new Date().toISOString().slice(0, 10),
        }),
        cwd: DATA,
        timeoutMs: 3 * 60_000,
      });
      const s = extractJson(out.text);
      const hits = scanText(`${s.theme} ${s.name} ${s.subtitle ?? ''}`, 'suggestion', { metadata: true }).filter((h) => h.level === 'error');
      if (!hits.length)
        return res.json({
          theme: String(s.theme ?? ''),
          // make sure the title has no age, even if the model slips
          name: String(s.name ?? '').replace(/\s*[-–:|]?\s*(for\s+)?(kids|toddlers|children|boys|girls|teens)?\s*ages?\s*\d+\s*[-–+]\s*\d*\s*$/i, '').trim(),
          subtitle: String(s.subtitle ?? ''),
          why: String(s.why ?? ''),
        });
      last = s;
    }
    throw httpError(502, t("Couldn't get a suggestion without protected terms; try again."));
  }),
);

app.post(
  '/api/account/refresh',
  wrap(async (_req, res) => {
    if (getConfig().imageProvider === 'codex') return res.json({ provider: 'codex', ...(await codexStatusCached(true)) });
    res.json(enqueue('account', t('Refresh EveryGen account')));
  }),
);

// ---------------------------------------------------------------- docs
app.get('/api/docs', (_req, res) => {
  const dir = docsDir(currentLang());
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : [];
  res.json(
    files.map((f) => {
      const text = fs.readFileSync(path.join(dir, f), 'utf8');
      return { slug: f.replace(/\.md$/, ''), title: /^#\s+(.+)$/m.exec(text)?.[1] ?? f };
    }),
  );
});
app.get(
  '/api/docs/:slug',
  wrap(async (req, res) => {
    const slug = String(req.params.slug);
    if (!/^[\w-]+$/.test(slug)) throw httpError(400, t('invalid slug'));
    // same file name in every language; fall back to English if a translation is missing
    const file = [docsDir(currentLang()), docsDir('en')].map((d) => path.join(d, `${slug}.md`)).find((f) => fs.existsSync(f));
    if (!file) throw httpError(404, t('document not found'));
    const md = fs.readFileSync(file, 'utf8');
    res.json({ slug, html: await marked.parse(md) });
  }),
);

// ---------------------------------------------------------------- web (production build)
if (fs.existsSync(WEB_DIST)) {
  app.use(express.static(WEB_DIST));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(WEB_DIST, 'index.html')));
}

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message ?? String(err) });
});

const PORT = Number(process.env.PORT ?? 5178);
app.listen(PORT, '127.0.0.1', () => console.log(`ColorForge API at http://127.0.0.1:${PORT}`));

// ---------------------------------------------------------------- helpers
function findPage(p: Project, id: string): Page {
  const pg = p.pages.find((x) => x.id === id);
  if (!pg) throw httpError(404, t('page not found'));
  return pg;
}
function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}
function pick<T extends object>(o: any, keys: (keyof T | string)[]) {
  const out: any = {};
  for (const k of keys) if (o[k as string] !== undefined) out[k] = o[k as string];
  return out;
}
