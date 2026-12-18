import type { Project, Summary } from '../api';
import { t } from '../i18n';

// ------------------------------------------------------------------ review items
// Each item stores the content "signature" at the moment it was checked.
// If the content changes later, the check drops automatically ("changed since review").

export interface ReviewItem {
  id: string;
  title: string;
  hint: string;
  sig: string;
  /** Cannot be reviewed yet (e.g. PDF not generated / out of date). */
  blocked?: string;
}

function hash(v: unknown) {
  let h = 5381;
  for (const ch of JSON.stringify(v)) h = ((h << 5) + h + ch.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
}

export const latest = (p: Project, kind: 'interior' | 'cover') => p.exports.find((e) => e.kind === kind);

export function reviewItems(p: Project, s: Summary | null): ReviewItem[] {
  const b = p.book;
  const L = p.listing;
  const pdf = (kind: 'interior' | 'cover') => {
    const e = latest(p, kind);
    if (!e) return { sig: 'none', blocked: t('PDF not generated yet') };
    if (s && e.sig && e.sig !== s.pdfSig[kind]) return { sig: e.file + e.at, blocked: t('PDF out of date: the content changed after it was generated') };
    return { sig: e.file + e.at };
  };
  return [
    { id: 'title', title: t('Title, subtitle and author'), hint: t('Spelling, no age in the title, correct author/brand.'), sig: hash([b.title, b.subtitle, b.author, b.ageRange]) },
    {
      id: 'pages',
      title: t('Drawings, one by one'),
      hint: t('Clean lines, no stray text, no gray, no deformities, nothing resembling a famous character.'),
      sig: hash(p.pages.map((x) => [x.id, x.image, x.caption])),
      blocked: !p.pages.some((x) => x.image) ? t('No drawings ready') : undefined,
    },
    { id: 'interior', title: t('Interior PDF'), hint: t('Page order, title page, copyright, blank backs, nothing cut off.'), ...pdf('interior') },
    { id: 'cover', title: t('Full cover (PDF)'), hint: t('Readable title, age badge, nothing important near the edges, back cover and barcode.'), ...pdf('cover') },
    { id: 'listing', title: t('Listing'), hint: t('Title/subtitle, description, 7 keywords, categories, price.'), sig: hash(L), blocked: !L.description ? t('Listing not created yet') : undefined },
    { id: 'kdp', title: t('KDP settings'), hint: t('Trim, paper, bleed, page count and spine match the PDF.'), sig: hash([b.trim, b.bleed, b.paper, s?.pageCount, s?.spineIn]) },
    { id: 'rights', title: t('Copyright and AI'), hint: t('No third-party characters/trademarks; AI content disclosed.'), sig: hash([s?.ip, b.theme]) },
  ];
}

export function reviewProgress(p: Project, s: Summary | null) {
  const items = reviewItems(p, s);
  const ok = items.filter((it) => !it.blocked && p.review?.[it.id]?.sig === it.sig).length;
  return { ok, total: items.length, done: ok === items.length };
}
