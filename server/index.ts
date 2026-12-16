import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { marked } from 'marked';
import { CATEGORIES } from './categories.js';
import { STYLE_PRESETS } from './styles.js';
import { MIN_DPI, MIN_PAGES, SPINE_TEXT_MIN_PAGES, TRIM_SIZES, coverSize, getTrim, insideMargin, royalty, bookSuggestedPrice, BLEED, FRONT_ART_INSET, printingCost, suggestPrice } from './kdp.js';
import { DATA, DOCS, WEB_DIST, insideProject, projectDir } from './paths.js';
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
    categories: CATEGORIES,
    trims: TRIM_SIZES,
    styles: STYLE_PRESETS,
    kdp: { MIN_PAGES, MIN_DPI, SPINE_TEXT_MIN_PAGES },
    claude: resolveClaude(),
    account: cfg.account ?? null,
    capabilities: cfg.capabilities ?? null,
  });
}));
app.get('/api/config', (_req, res) => res.json(getConfig()));
app.put('/api/config', (req, res) => {
  const { account: _a, capabilities: _c, ...patch } = req.body ?? {};
  res.json(saveConfig(patch));
});

// ---------------------------------------------------------------- projetos
app.get('/api/projects', (_req, res) => {
  res.json(
    listProjects().map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      title: p.book.title,
      theme: p.book.theme,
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
  const name = String(req.body?.name ?? '').trim() || 'Novo livro';
  res.json(createProject({ name, category: req.body?.category, theme: req.body?.theme }));
});

app.get('/api/projects/:id', (req, res) => res.json(readProject(pid(req))));

app.patch(
  '/api/projects/:id',
  wrap(async (req, res) => {
    const b = req.body ?? {};
    const p = await mutateProject(pid(req), (p) => {
      if (typeof b.name === 'string') p.name = b.name;
      // trocar o público atualiza a idade do selo, se ela ainda era a padrão
      if (b.book?.audience && b.book.ageRange === undefined && p.book.ageRange === defaultAgeRange(p.book.audience)) b.book.ageRange = defaultAgeRange(b.book.audience);
      if (b.book) p.book = { ...p.book, ...b.book, language: 'en', extras: { ...p.book.extras, ...(b.book.extras ?? {}) } };
      if (b.cover) p.cover = { ...p.cover, ...pick(b.cover, ['prompt', 'overlayTitle', 'backColor', 'backText', 'textColor', 'ageBadge', 'badgeColor']) };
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

/** Duplica configurações + referências (sem páginas) — base para o próximo livro da série. */
app.post(
  '/api/projects/:id/duplicate',
  wrap(async (req, res) => {
    const src = readProject(pid(req));
    const name = String(req.body?.name ?? '').trim() || `${src.name} (cópia)`;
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

/** Resumo/pré-checagem KDP. */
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
  if (!ready.length) add('error', 'Nenhuma página pronta.');
  else add('ok', `${ready.length} desenho(s) prontos (${p.pages.filter((x) => x.status === 'approved').length} aprovados).`);
  const pending = p.pages.filter((x) => x.status === 'done').length;
  if (pending) add('warn', `${pending} página(s) geradas ainda não revisadas/aprovadas.`);
  const lowRes = ready.filter((x) => x.widthPx && x.widthPx < 1500);
  if (lowRes.length) add('warn', `${lowRes.length} imagem(ns) com resolução baixa.`);
  if (!p.cover.image) add('error', 'Capa sem arte.');
  if (!p.book.author) add('warn', 'Autor/marca não definido (aparece na capa, folha de rosto e KDP).');
  if (!p.listing.description) add('warn', 'Anúncio (descrição/palavras-chave) ainda não criado.');
  if (p.listing.keywords.filter(Boolean).length < 7) add('warn', 'Use as 7 palavras-chave do KDP.');
  if ((p.listing.title + p.listing.subtitle).length > 199) add('error', 'Título + subtítulo passam de 200 caracteres.');
  if (p.listing.price && p.listing.price < roy.minPrice) add('error', `Preço abaixo do mínimo (US$ ${roy.minPrice}).`);
  if (pageCount < SPINE_TEXT_MIN_PAGES) add('warn', `Lombada sem texto (precisa de ${SPINE_TEXT_MIN_PAGES}+ páginas; hoje ${pageCount}).`);
  const ip = scanProject(p);
  for (const h of ip)
    add(h.level, h.level === 'error' ? `Propriedade intelectual: "${h.term}" (${h.kind}) em ${h.where}. Remova ou troque por algo original.` : `Metadado: "${h.term}" em ${h.where} — o KDP não permite esse tipo de termo.`);
  if (!ip.length) add('ok', 'Nenhum termo de marca/personagem protegido encontrado nos textos e prompts.');
  return {
    pageCount,
    drawings: ready.length,
    trim,
    spineIn: cover.spine,
    cover: { w: cover.w, h: cover.h },
    gutterIn: insideMargin(pageCount),
    pdfSig: { interior: pdfSig(p, 'interior'), cover: pdfSig(p, 'cover') },
    // simulação para "adicionar páginas": quanto fica o livro com N desenhos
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

/** O que entra em cada PDF: se mudar depois da exportação, o PDF está desatualizado. */
function pdfSig(p: Project, kind: 'interior' | 'cover') {
  const pages = p.pages.filter((x) => x.image && (x.status === 'done' || x.status === 'approved')).map((x) => `${x.image}|${x.caption}`);
  const b = p.book;
  const base = [b.title, b.subtitle, b.author, b.trim, b.bleed, b.paper, b.year, JSON.stringify(b.extras), pages.length];
  const data = kind === 'interior' ? [...base, ...pages] : [...base, pages.slice(0, 3).join(), b.ageRange, JSON.stringify(pick(p.cover, ['image', 'overlayTitle', 'backColor', 'backText', 'textColor', 'ageBadge', 'badgeColor'])), p.listing.description];
  let h = 5381;
  for (const ch of JSON.stringify(data)) h = ((h << 5) + h + ch.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
}

// ---------------------------------------------------------------- arquivos do projeto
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

// ---------------------------------------------------------------- referências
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

// ---------------------------------------------------------------- páginas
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
          if (b.status !== 'draft' && !pg.image) throw httpError(400, 'página sem imagem');
          pg.status = b.status;
        }
        if (typeof b.image === 'string') {
          const v = pg.versions.find((x) => x.file === b.image);
          if (!v) throw httpError(400, 'versão inexistente');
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

/** Envio manual de imagem (sem gastar créditos) — útil p/ testar ou usar arte própria. */
app.post(
  '/api/projects/:id/pages/:pageId/upload',
  upload.single('file'),
  wrap(async (req, res) => {
    const f = req.file;
    if (!f) throw httpError(400, 'arquivo ausente');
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

// ---------------------------------------------------------------- capa
/** Reaplica o ajuste à área segura numa versão gerada por IA (a partir do PNG original). */
app.post(
  '/api/projects/:id/cover/refit',
  wrap(async (req, res) => {
    const p0 = readProject(pid(req));
    const v = p0.cover.versions.find((x) => x.file === (req.body?.file || p0.cover.image));
    if (!v?.raw || !fs.existsSync(insideProject(p0.id, v.raw))) throw httpError(400, 'essa versão não tem o arquivo original');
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
    if (!f) throw httpError(400, 'arquivo ausente');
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
        if (!p.cover.versions.some((v) => v.file === req.body?.file)) throw httpError(400, 'versão inexistente');
        p.cover.image = req.body.file;
        return p;
      }),
    );
  }),
);

app.get('/api/projects/:id/cover/prompt', (req, res) => res.json({ prompt: composeCoverPrompt(readProject(pid(req))) }));

// ---------------------------------------------------------------- exportação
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
        created.push(enqueue('cover-auto', `Preencher capa com IA · ${p.name}`, { projectId: p.id, params: { thenGenerate: !!req.body?.thenGenerate } }));
        break;
      case 'generate-refs': {
        const count = Math.max(1, Math.min(5, Number(req.body?.count) || 3));
        created.push(enqueue('generate-refs', `Gerar ${count} referência(s) · ${p.name}`, { projectId: p.id, params: { count } }));
        break;
      }
      case 'analyze-refs':
        created.push(enqueue('analyze-refs', `Analisar referências · ${p.name}`, { projectId: p.id }));
        break;
      case 'plan-pages': {
        const count = Math.max(1, Math.min(80, Number(req.body?.count) || p.book.targetPages - p.pages.length || 10));
        const params = { count, hint: String(req.body?.hint ?? '').slice(0, 500), thenGenerate: !!req.body?.thenGenerate };
        created.push(enqueue('plan-pages', `${params.thenGenerate ? 'Criar' : 'Planejar'} ${count} páginas · ${p.name}`, { projectId: p.id, params }));
        break;
      }
      case 'listing':
        created.push(enqueue('listing', `Criar anúncio KDP · ${p.name}`, { projectId: p.id }));
        break;
      case 'generate-cover':
        await mutateProject(p.id, (pp) => void (pp.cover.status = 'queued'));
        created.push(enqueue('generate-cover', `Gerar capa · ${p.name}`, { projectId: p.id, budgetCredits: cfg.maxCreditsPerImage }));
        break;
      case 'generate-pages': {
        const ids: string[] = (req.body?.pageIds ?? []).filter((id: string) => p.pages.some((x) => x.id === id));
        if (!ids.length) throw httpError(400, 'selecione páginas');
        created.push(...(await enqueuePageGeneration(p.id, p.name, ids)));
        break;
      }
      default:
        throw httpError(400, 'tipo de tarefa inválido');
    }
    res.json(created);
  }),
);

/** Nova descrição para uma página (Claude). Não salva: a UI mostra para o usuário aceitar. */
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
      const hits = scanText(`${last.prompt} ${last.caption}`, 'página').filter((h) => h.level === 'error');
      if (!hits.length) return res.json(last);
    }
    if (!last?.prompt) throw httpError(502, 'o Claude não devolveu uma descrição');
    res.json({ ...last, warning: 'contém termo protegido; revise antes de usar' });
  }),
);

/** Sugere tema + título provisório novos (não repete os projetos existentes). */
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
          avoid: last ? [...avoid, `${last.name} (contém termo protegido)`] : avoid,
          today: new Date().toISOString().slice(0, 10),
        }),
        cwd: DATA,
        timeoutMs: 3 * 60_000,
      });
      const s = extractJson(out.text);
      const hits = scanText(`${s.theme} ${s.name} ${s.subtitle ?? ''}`, 'sugestão', { metadata: true }).filter((h) => h.level === 'error');
      if (!hits.length)
        return res.json({
          theme: String(s.theme ?? ''),
          // garante título sem idade, mesmo se o modelo escorregar
          name: String(s.name ?? '').replace(/\s*[-–:|]?\s*(for\s+)?(kids|toddlers|children|boys|girls|teens)?\s*ages?\s*\d+\s*[-–+]\s*\d*\s*$/i, '').trim(),
          subtitle: String(s.subtitle ?? ''),
          why: String(s.why ?? ''),
        });
      last = s;
    }
    throw httpError(502, 'Não consegui uma sugestão sem termos protegidos; tente de novo.');
  }),
);

app.post(
  '/api/account/refresh',
  wrap(async (_req, res) => {
    if (getConfig().imageProvider === 'codex') return res.json({ provider: 'codex', ...(await codexStatusCached(true)) });
    res.json(enqueue('account', 'Atualizar conta EveryGen'));
  }),
);

// ---------------------------------------------------------------- documentação
app.get('/api/docs', (_req, res) => {
  const files = fs.existsSync(DOCS) ? fs.readdirSync(DOCS).filter((f) => f.endsWith('.md')).sort() : [];
  res.json(
    files.map((f) => {
      const text = fs.readFileSync(path.join(DOCS, f), 'utf8');
      return { slug: f.replace(/\.md$/, ''), title: /^#\s+(.+)$/m.exec(text)?.[1] ?? f };
    }),
  );
});
app.get(
  '/api/docs/:slug',
  wrap(async (req, res) => {
    const slug = String(req.params.slug);
    if (!/^[\w-]+$/.test(slug)) throw httpError(400, 'slug inválido');
    const file = path.join(DOCS, `${slug}.md`);
    if (!fs.existsSync(file)) throw httpError(404, 'documento não encontrado');
    const md = fs.readFileSync(file, 'utf8');
    res.json({ slug, html: await marked.parse(md) });
  }),
);

// ---------------------------------------------------------------- web (build de produção)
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
app.listen(PORT, '127.0.0.1', () => console.log(`ColorForge API em http://127.0.0.1:${PORT}`));

// ---------------------------------------------------------------- helpers
function findPage(p: Project, id: string): Page {
  const pg = p.pages.find((x) => x.id === id);
  if (!pg) throw httpError(404, 'página não encontrada');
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
