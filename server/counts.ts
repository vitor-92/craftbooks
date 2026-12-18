// Keeps the drawing count in the texts ("49 original designs", "| 30 Single-Sided Pages")
// equal to the book's real number. The AI writes those texts at one point and the book changes
// afterwards (pages added, redone, failed), so the number went stale in the subtitle, the back
// cover and the listing.
import type { Project } from './types.js';

/** Drawings that go into the PDF (ready ones); if none is ready yet, the planned ones. */
export function drawingCount(p: Project): number {
  const ready = p.pages.filter((pg) => pg.image && (pg.status === 'approved' || pg.status === 'done')).length;
  return ready || p.pages.length;
}

const SEP = '(?:\\s|<[^>]{1,40}>)+'; // whitespace or an HTML tag (<b>…</b>) between words
const NOUNS = '(?:coloring\\s+pages?|designs?|drawings?|pages?|illustrations?|scenes?|pictures?|images?)';
// A 2–3 digit number (not a price, not a range like "4-8", not a year), up to 5 words, then a counting noun.
// Measurements are skipped: "8.5 x 11 inch pages" (comes after "x"/"×") and "11 inch pages" (followed by a unit).
const DIM_BEFORE = '(?<![xX×*]\\s{0,2})';
const UNIT_AFTER = `(?!\\s{0,2}(?:["”″'’]|(?:inch|inches|in|cm|mm|ft|feet)\\b|[xX×]\\s{0,2}\\d))`;
const COUNT_RE = new RegExp(
  `(?<![\\d.,$/-])${DIM_BEFORE}\\b(\\d{2,3})(\\+?)${UNIT_AFTER}(?=(?:${SEP}[A-Za-z][A-Za-z'’-]*){0,5}?${SEP}${NOUNS}\\b)`,
  'gi',
);

export function syncCountText(text: string, n: number): string {
  if (!text || n < 10) return text;
  return text.replace(COUNT_RE, (m, num: string, plus: string) => (Number(num) >= 10 ? `${n}${plus}` : m));
}

/** Fixes every text in the project that has a count. Returns true if anything changed. */
export function syncProjectCounts(p: Project): boolean {
  const n = drawingCount(p);
  if (n < 10) return false;
  let changed = false;
  const fix = (s: string | undefined) => {
    const out = syncCountText(s ?? '', n);
    if (out !== (s ?? '')) changed = true;
    return out;
  };
  if (p.book.subtitle) p.book.subtitle = fix(p.book.subtitle);
  if (p.cover.backText) p.cover.backText = fix(p.cover.backText);
  if (p.listing) {
    if (p.listing.subtitle) p.listing.subtitle = fix(p.listing.subtitle);
    if (p.listing.description) p.listing.description = fix(p.listing.description);
  }
  return changed;
}
