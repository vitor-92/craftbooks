import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA, PROJECTS, projectDir } from './paths.js';
import { DEFAULT_PRINT_COST } from './kdp.js';
import { DEFAULT_FINANCE } from './money.js';
import { getCategory } from './categories.js';
import type { AppConfig, CategoryId, Project } from './types.js';
import { syncProjectCounts } from './counts.js';
import { resetLangCache, t } from './i18n.js';

export const newId = (prefix = '') => prefix + crypto.randomBytes(5).toString('hex');
export const now = () => new Date().toISOString();

fs.mkdirSync(PROJECTS, { recursive: true });

// ---------- config ----------
const CONFIG_FILE = path.join(DATA, 'config.json');
const DEFAULT_CONFIG: AppConfig = {
  language: 'en',
  imageProvider: 'codex',
  codexPath: 'auto',
  codexModel: '',
  codexParallel: 3,
  claudePath: 'claude',
  claudeModel: 'sonnet',
  claudeAgentModel: 'sonnet',
  everygenServer: 'everygen',
  imageModel: '',
  batchSize: 6,
  concurrency: 1,
  maxCreditsPerImage: 30,
  timeoutMinutes: 20,
  printCost: DEFAULT_PRINT_COST,
  finance: DEFAULT_FINANCE,
};

export function getConfig(): AppConfig {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    return { ...DEFAULT_CONFIG, ...raw, printCost: { ...DEFAULT_PRINT_COST, ...(raw.printCost ?? {}) }, finance: { ...DEFAULT_FINANCE, ...(raw.finance ?? {}) } };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(patch: Partial<AppConfig>): AppConfig {
  const cfg = { ...getConfig(), ...patch };
  writeJsonAtomic(CONFIG_FILE, cfg);
  resetLangCache();
  return cfg;
}

// ---------- projects ----------
const locks = new Map<string, Promise<unknown>>();

/** Serializes changes per project (jobs and the API touch the same JSON). */
export async function mutateProject<T>(id: string, fn: (p: Project) => T | Promise<T>): Promise<T> {
  const prev = locks.get(id) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((r) => (release = r));
  locks.set(id, prev.then(() => next));
  await prev.catch(() => {});
  try {
    const p = readProject(id);
    const out = await fn(p);
    syncProjectCounts(p); // drawing count in the texts follows the book
    p.updatedAt = now();
    writeJsonAtomic(path.join(projectDir(id), 'project.json'), p);
    return out;
  } finally {
    release();
  }
}

export function readProject(id: string): Project {
  const file = path.join(projectDir(id), 'project.json');
  if (!fs.existsSync(file)) throw Object.assign(new Error(t('project not found')), { status: 404 });
  const p: Project = JSON.parse(fs.readFileSync(file, 'utf8'));
  // migrate older projects
  if (p.book.ageRange === undefined) p.book.ageRange = defaultAgeRange(p.book.audience);
  if (p.cover.ageBadge === undefined) p.cover.ageBadge = p.book.audience !== 'adults';
  if (!p.cover.badgeColor) p.cover.badgeColor = '#FF5C8A';
  if (p.cover.countBadge === undefined) p.cover.countBadge = true;
  if (!p.cover.countBadgeColor) p.cover.countBadgeColor = '#FFB020';
  // caption under the drawing is off by default (only on if the user ticks it)
  if (p.book.extras.captions === undefined) p.book.extras.captions = false;
  return p;
}

export function defaultAgeRange(audience: string): string {
  return ({ toddlers: '2-5', kids: '4-8', teens: '8-12', adults: '' } as Record<string, string>)[audience] ?? '';
}

export function listProjects(): Project[] {
  return fs
    .readdirSync(PROJECTS, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(PROJECTS, d.name, 'project.json')))
    .map((d) => readProject(d.name))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function slugify(s: string) {
  return (
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'book'
  );
}

export function createProject(input: { name: string; category?: CategoryId; theme?: string }): Project {
  const cat = getCategory(input.category ?? 'coloring');
  let id = slugify(input.name);
  while (fs.existsSync(projectDir(id))) id = `${slugify(input.name)}-${newId().slice(0, 4)}`;
  const dir = projectDir(id);
  for (const sub of ['refs', 'pages/raw', 'cover', 'exports']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  const p: Project = {
    id,
    name: input.name,
    category: cat.id,
    createdAt: now(),
    updatedAt: now(),
    book: {
      title: input.name,
      subtitle: '',
      author: '',
      theme: input.theme ?? '',
      audience: cat.defaults.audience,
      ageRange: defaultAgeRange(cat.defaults.audience),
      style: cat.defaults.style,
      styleNotes: '',
      language: 'en',
      trim: cat.defaults.trim,
      bleed: false,
      paper: 'white',
      targetPages: cat.defaults.targetPages,
      lineThreshold: true,
      safeMargin: 0.5,
      extras: { titlePage: true, copyrightPage: true, belongsTo: true, testColors: true, thankYou: true, backText: '', captions: false },
      year: new Date().getFullYear(),
    },
    references: [],
    pages: [],
    cover: {
      prompt: '',
      versions: [],
      status: 'draft',
      overlayTitle: false,
      ageBadge: cat.defaults.audience !== 'adults',
      badgeColor: '#FF5C8A',
      countBadge: true,
      countBadgeColor: '#FFB020',
      backColor: '#FFF6E5',
      backText: '',
      textColor: '#2B2238',
    },
    listing: { title: '', subtitle: '', description: '', keywords: [], categories: [], price: 8.99, readingAge: '', notes: '' },
    exports: [],
    checklist: {},
  };
  writeJsonAtomic(path.join(dir, 'project.json'), p);
  return p;
}

export async function deleteProject(id: string) {
  await fsp.rm(projectDir(id), { recursive: true, force: true });
}

export function writeJsonAtomic(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}
