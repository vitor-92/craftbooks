import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = process.env.COLORFORGE_DATA ?? path.join(ROOT, 'data');
export const PROJECTS = path.join(DATA, 'projects');
export const DOCS = path.join(ROOT, 'docs');
export const WEB_DIST = path.join(ROOT, 'web', 'dist');

export const projectDir = (id: string) => path.join(PROJECTS, safeId(id));

export function safeId(id: string): string {
  if (!/^[a-z0-9][a-z0-9_-]{0,80}$/i.test(id)) throw new Error(`id inválido: ${id}`);
  return id;
}

/** Resolve um caminho relativo dentro do projeto sem permitir escapar dele. */
export function insideProject(id: string, rel: string): string {
  const base = projectDir(id);
  const full = path.resolve(base, rel);
  if (full !== base && !full.startsWith(base + path.sep)) throw new Error('caminho fora do projeto');
  return full;
}
