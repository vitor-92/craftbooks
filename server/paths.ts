import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { t } from './i18n.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = process.env.COLORFORGE_DATA ?? path.join(ROOT, 'data');
export const PROJECTS = path.join(DATA, 'projects');
/** In-app guide: docs/<lang>/*.md (English is the fallback). Developer docs live in docs/developer/. */
export const DOCS = path.join(ROOT, 'docs');
export const docsDir = (lang: string) => path.join(DOCS, lang === 'pt' ? 'pt' : 'en');
export const WEB_DIST = path.join(ROOT, 'web', 'dist');

export const projectDir = (id: string) => path.join(PROJECTS, safeId(id));

export function safeId(id: string): string {
  if (!/^[a-z0-9][a-z0-9_-]{0,80}$/i.test(id)) throw new Error(t('invalid id: {id}', { id }));
  return id;
}

/** Resolve a path relative to the project folder without letting it escape. */
export function insideProject(id: string, rel: string): string {
  const base = projectDir(id);
  const full = path.resolve(base, rel);
  if (full !== base && !full.startsWith(base + path.sep)) throw new Error(t('path outside the project'));
  return full;
}
