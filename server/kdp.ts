// Amazon KDP specifications for print books (paperback).
// Source: KDP Help: "Paperback Submission Guidelines", "Set Trim Size, Bleed, and Margins",
// "Create a Paperback Cover" and "Paperback Printing Cost". Check them now and then: Amazon
// changes values (especially printing costs). Costs live in data/config.json and can be
// edited on the Settings screen without touching the code.

export const PT = 72; // PDF points per inch
export const BLEED = 0.125; // in
/** Cover safe area: KDP wants text/important elements 0.125" inside the trim line. */
export const COVER_SAFE = 0.125;
/** Margins of the AI-generated art inside the front panel (bleed + safe area + slack). */
export const FRONT_ART_INSET = { top: BLEED + COVER_SAFE + 0.1, right: BLEED + COVER_SAFE + 0.1, bottom: BLEED + COVER_SAFE + 0.1, left: COVER_SAFE + 0.125 };
export const MIN_PAGES = 24;
export const MAX_PAGES_BW_WHITE = 828;
export const SPINE_TEXT_MIN_PAGES = 80; // KDP: spine text only allowed above 79 pages
export const SPINE_TEXT_MARGIN = 0.0625; // in on each side of the spine text
export const BARCODE_BOX = { w: 2, h: 1.2 }; // area kept clear for the barcode (back cover)
export const MIN_DPI = 300;

export type PaperType = 'white' | 'cream';
// thickness per page (in), black ink
export const PAPER_THICKNESS: Record<PaperType, number> = {
  white: 0.002252,
  cream: 0.0025,
};

export interface TrimSize {
  id: string;
  label: string;
  w: number; // in
  h: number; // in
  large: boolean; // "large trim" (> 6.12 wide or > 9 tall): affects cost
  note?: string;
}

// label/note are shown in the UI: English here, translated with t() in /api/meta.
export const TRIM_SIZES: TrimSize[] = [
  { id: '8.5x11', label: '8.5" × 11" (21.6 × 27.9 cm)', w: 8.5, h: 11, large: true, note: 'Most common for coloring books' },
  { id: '8.5x8.5', label: '8.5" × 8.5" (square)', w: 8.5, h: 8.5, large: true, note: 'Good for kids' },
  { id: '8x10', label: '8" × 10" (20.3 × 25.4 cm)', w: 8, h: 10, large: true },
  { id: '8.25x8.25', label: '8.25" × 8.25" (square)', w: 8.25, h: 8.25, large: true },
  { id: '7x10', label: '7" × 10" (17.8 × 25.4 cm)', w: 7, h: 10, large: true },
  { id: '6x9', label: '6" × 9" (15.2 × 22.9 cm)', w: 6, h: 9, large: false, note: 'Pocket / adult size' },
];

export function getTrim(id: string): TrimSize {
  return TRIM_SIZES.find((t) => t.id === id) ?? TRIM_SIZES[0];
}

/** Minimum inside margin (gutter), in inches, by page count. */
export function insideMargin(pageCount: number): number {
  if (pageCount <= 150) return 0.375;
  if (pageCount <= 300) return 0.5;
  if (pageCount <= 500) return 0.625;
  if (pageCount <= 700) return 0.75;
  return 0.875;
}

/** Minimum outside margin (top, bottom and outer edge). */
export function outsideMargin(bleed: boolean): number {
  return bleed ? 0.375 : 0.25;
}

/** Final page size of the interior PDF. With bleed: +0.125" in width and +0.25" in height. */
export function interiorPageSize(trim: TrimSize, bleed: boolean) {
  return {
    w: trim.w + (bleed ? BLEED : 0),
    h: trim.h + (bleed ? BLEED * 2 : 0),
  };
}

export function spineWidth(pageCount: number, paper: PaperType = 'white'): number {
  return pageCount * PAPER_THICKNESS[paper];
}

/** Full size of the cover PDF (back + spine + front, with 0.125" bleed all around). */
export function coverSize(trim: TrimSize, pageCount: number, paper: PaperType = 'white') {
  const spine = spineWidth(pageCount, paper);
  return {
    w: BLEED + trim.w + spine + trim.w + BLEED,
    h: BLEED + trim.h + BLEED,
    spine,
  };
}

export interface PrintCostTable {
  // printing cost per copy, white/cream paper, black ink, Amazon.com (USD)
  regular: { lowMaxPages: number; lowFlat: number; fixed: number; perPage: number };
  large: { lowMaxPages: number; lowFlat: number; fixed: number; perPage: number };
  royaltyRate: number; // 60% on Amazon marketplaces, from royaltyThreshold up
  lowRoyaltyRate: number; // 50% below royaltyThreshold
  royaltyThreshold: number; // US$ 9.99 on amazon.com
  expandedRate: number; // 40% on expanded distribution
}

// KDP Amazon.com table (in effect since Jun 2025). Edit it in Settings if Amazon changes it.
export const DEFAULT_PRINT_COST: PrintCostTable = {
  regular: { lowMaxPages: 108, lowFlat: 2.3, fixed: 1.0, perPage: 0.012 },
  large: { lowMaxPages: 108, lowFlat: 2.84, fixed: 1.0, perPage: 0.017 },
  royaltyRate: 0.6,
  lowRoyaltyRate: 0.5,
  royaltyThreshold: 9.99,
  expandedRate: 0.4,
};

/** Amazon royalty rate for a list price: 60% from US$ 9.99 up, 50% below. */
export function royaltyRateFor(listPrice: number, table = DEFAULT_PRINT_COST) {
  return listPrice >= table.royaltyThreshold - 0.001 ? table.royaltyRate : table.lowRoyaltyRate;
}

export function printingCost(trim: TrimSize, pageCount: number, table = DEFAULT_PRINT_COST): number {
  const t = trim.large ? table.large : table.regular;
  if (pageCount <= t.lowMaxPages) return t.lowFlat;
  return t.fixed + t.perPage * pageCount;
}

export function royalty(listPrice: number, trim: TrimSize, pageCount: number, table = DEFAULT_PRINT_COST) {
  const cost = printingCost(trim, pageCount, table);
  const rate = royaltyRateFor(listPrice, table);
  const amazon = listPrice * rate - cost;
  const expanded = listPrice * table.expandedRate - cost;
  const minPrice = Math.ceil((cost / table.lowRoyaltyRate) * 100) / 100;
  const expandedMinPrice = Math.ceil((cost / table.expandedRate) * 100) / 100;
  return { cost: round2(cost), rate, amazon: round2(amazon), expanded: round2(expanded), minPrice, expandedMinPrice };
}

/**
 * Suggested price on amazon.com. Combines the usual range for coloring books
 * (kids ~US$ 6.99–9.99; adults ~US$ 7.99–11.99, depending on the number of drawings)
 * with a floor that guarantees at least US$ 1 royalty per sale (50% below US$ 9.99).
 * Also returns the royalty at US$ 9.99, where the rate goes up to 60%.
 * `basis` is a stable ID ('cost' = cost-driven, 'market' = market range) read by the web UI.
 */
export function suggestPrice(trim: TrimSize, pageCount: number, drawings: number, audience: string, table = DEFAULT_PRINT_COST) {
  const kids = audience === 'toddlers' || audience === 'kids';
  const tiers = kids ? [6.99, 8.99, 9.99] : [7.99, 9.99, 11.99];
  // ~45+ drawings justify the US$ 9.99 step (60% royalty)
  const market = drawings <= 25 ? tiers[0] : drawings < 45 ? tiers[1] : tiers[2];
  const cost = printingCost(trim, pageCount, table);
  const floor = (cost + 1) / table.lowRoyaltyRate; // minimum royalty of US$ 1 (50% rate)
  const toNinetyNine = (v: number) => Math.ceil(v + 0.01) - 0.01;
  const price = round2(Math.max(market, toNinetyNine(floor)));
  const low = round2(Math.max(toNinetyNine(cost / table.lowRoyaltyRate + 0.3), price - 1));
  const high = round2(Math.max(price + 2, table.royaltyThreshold));
  const roy = (v: number) => round2(v * royaltyRateFor(v, table) - cost);
  return {
    price,
    low,
    high,
    royalty: roy(price),
    rate: royaltyRateFor(price, table),
    basis: price > market ? 'cost' : 'market',
    // the 60% step: what it would earn at US$ 9.99
    threshold: { price: table.royaltyThreshold, royalty: roy(table.royaltyThreshold) },
  };
}

/** Suggested price for a project, estimating pages from the number of planned drawings. */
export function bookSuggestedPrice(p: { pages: { image?: string }[]; book: { targetPages: number; audience: string; trim: string } }, pageCount: number, table = DEFAULT_PRINT_COST) {
  const drawings = Math.max(p.pages.length, p.book.targetPages || 0);
  const planned = Math.max(pageCount, Math.ceil((drawings * 2 + 6) / 2) * 2); // drawing + blank back + extras
  return { ...suggestPrice(getTrim(p.book.trim), planned, drawings, p.book.audience, table), drawings, pages: planned };
}

/** Target aspect ratio for a page's art (live area). */
export function pageAspect(trim: TrimSize): string {
  const r = trim.w / trim.h;
  const candidates: [string, number][] = [
    ['1:1', 1],
    ['4:5', 0.8],
    ['3:4', 0.75],
    ['2:3', 2 / 3],
    ['9:16', 9 / 16],
  ];
  return candidates.reduce((best, c) => (Math.abs(c[1] - r) < Math.abs(best[1] - r) ? c : best))[0];
}

const round2 = (n: number) => Math.round(n * 100) / 100;
