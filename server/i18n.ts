// Server-side translation for user-facing text (API errors, job logs, labels sent to the UI).
//
// Source strings are written in English directly in the code: `t('Cover saved')`.
// Other languages map that English text to a translation (see server/i18n/pt.ts).
// A missing translation falls back to the English text, so nothing ever breaks.
//
// The language is the app setting `language` in data/config.json (shared with the web UI),
// because background jobs keep writing logs long after the HTTP request that started them.
//
// Content that goes INTO the book (prompts, titles, listing) is always English and must not use t().
import fs from 'node:fs';
import path from 'node:path';
import { DATA } from './paths.js';
import { PT_SERVER } from './i18n/pt.js';

export type Lang = 'en' | 'pt';
export const LANGS: { id: Lang; label: string; claudeName: string }[] = [
  { id: 'en', label: 'English', claudeName: 'English' },
  { id: 'pt', label: 'Português (Brasil)', claudeName: 'Brazilian Portuguese' },
];

const DICTS: Record<Lang, Record<string, string>> = { en: {}, pt: PT_SERVER };

let cache: { at: number; lang: Lang } | null = null;

/** Current UI language (read from data/config.json, cached for 2 s). */
export function currentLang(): Lang {
  if (cache && Date.now() - cache.at < 2000) return cache.lang;
  let lang: Lang = 'en';
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(DATA, 'config.json'), 'utf8'));
    if (raw.language === 'pt' || raw.language === 'en') lang = raw.language;
  } catch {
    /* no config yet: English */
  }
  cache = { at: Date.now(), lang };
  return lang;
}

/** Forget the cached language (call after the setting changes). */
export function resetLangCache() {
  cache = null;
}

/**
 * Translate an English UI string. `{name}` placeholders are filled from `vars`.
 *   t('Generating page {n} of {total}…', { n: 3, total: 30 })
 */
export function t(text: string, vars?: Record<string, string | number>): string {
  const out = DICTS[currentLang()][text] ?? text;
  return vars ? out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : out;
}

/** Name of the UI language for Claude prompts ("Write the explanation in Brazilian Portuguese"). */
export function uiLanguageName(): string {
  return LANGS.find((l) => l.id === currentLang())!.claudeName;
}
