// Web UI translation.
//
// Source strings are written in English directly in the components: `t('Create book')`.
// Other languages map that English text to a translation (see web/src/i18n/pt-*.ts).
// A missing translation falls back to the English text.
//
// The language is stored in the server config (`language`, shared with job logs) and cached in
// localStorage so the first paint is already in the right language. Changing it reloads the page.
import { PT } from './i18n/pt';

export type Lang = 'en' | 'pt';
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'pt', label: 'Português (Brasil)' },
];
const DICTS: Record<Lang, Record<string, string>> = { en: {}, pt: PT };
const KEY = 'cf.lang';

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'pt') return saved;
  } catch {
    /* no storage */
  }
  return navigator.language?.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

let current: Lang = detect();
document.documentElement.lang = current === 'pt' ? 'pt-BR' : 'en';

export const getLang = () => current;
/** Locale for numbers and dates (Intl / toLocaleString). */
export const locale = () => (current === 'pt' ? 'pt-BR' : 'en-US');

/**
 * Translate an English UI string. `{name}` placeholders are filled from `vars`.
 *   t('{n} pages', { n: 30 })
 */
export function t(text: string, vars?: Record<string, string | number>): string {
  const out = DICTS[current][text] ?? text;
  return vars ? out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : out;
}

/** Applies a language and reloads if it changed. Returns true when a reload was triggered. */
export function applyLang(lang: string | undefined): boolean {
  if ((lang !== 'en' && lang !== 'pt') || lang === current) return false;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* no storage */
  }
  current = lang;
  location.reload();
  return true;
}
