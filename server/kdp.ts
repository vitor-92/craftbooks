// Especificações Amazon KDP para livros impressos (paperback).
// Fonte: KDP Help — "Paperback Submission Guidelines", "Set Trim Size, Bleed, and Margins",
// "Create a Paperback Cover" e "Paperback Printing Cost". Confira periodicamente: a Amazon
// muda valores (sobretudo custos de impressão). Os custos ficam em data/config.json e podem
// ser editados pela tela de Config sem mexer no código.

export const PT = 72; // pontos PDF por polegada
export const BLEED = 0.125; // in
/** Área segura da capa: o KDP pede texto/elementos importantes a 0,125" para dentro do refile. */
export const COVER_SAFE = 0.125;
/** Margens da arte gerada por IA dentro do painel frontal (sangria + área segura + folga). */
export const FRONT_ART_INSET = { top: BLEED + COVER_SAFE + 0.1, right: BLEED + COVER_SAFE + 0.1, bottom: BLEED + COVER_SAFE + 0.1, left: COVER_SAFE + 0.125 };
export const MIN_PAGES = 24;
export const MAX_PAGES_BW_WHITE = 828;
export const SPINE_TEXT_MIN_PAGES = 80; // KDP: lombada com texto só com mais de 79 páginas
export const SPINE_TEXT_MARGIN = 0.0625; // in de cada lado do texto da lombada
export const BARCODE_BOX = { w: 2, h: 1.2 }; // área livre para o código de barras (contracapa)
export const MIN_DPI = 300;

export type PaperType = 'white' | 'cream';
// espessura por página (in) — tinta preta
export const PAPER_THICKNESS: Record<PaperType, number> = {
  white: 0.002252,
  cream: 0.0025,
};

export interface TrimSize {
  id: string;
  label: string;
  w: number; // in
  h: number; // in
  large: boolean; // "large trim" (> 6.12 de largura ou > 9 de altura) — afeta custo
  note?: string;
}

export const TRIM_SIZES: TrimSize[] = [
  { id: '8.5x11', label: '8,5" × 11" (21,6 × 27,9 cm)', w: 8.5, h: 11, large: true, note: 'Mais comum para livros de colorir' },
  { id: '8.5x8.5', label: '8,5" × 8,5" (quadrado)', w: 8.5, h: 8.5, large: true, note: 'Bom para infantil' },
  { id: '8x10', label: '8" × 10" (20,3 × 25,4 cm)', w: 8, h: 10, large: true },
  { id: '8.25x8.25', label: '8,25" × 8,25" (quadrado)', w: 8.25, h: 8.25, large: true },
  { id: '7x10', label: '7" × 10" (17,8 × 25,4 cm)', w: 7, h: 10, large: true },
  { id: '6x9', label: '6" × 9" (15,2 × 22,9 cm)', w: 6, h: 9, large: false, note: 'Formato bolso / adulto' },
];

export function getTrim(id: string): TrimSize {
  return TRIM_SIZES.find((t) => t.id === id) ?? TRIM_SIZES[0];
}

/** Margem interna (gutter) mínima, em polegadas, conforme número de páginas. */
export function insideMargin(pageCount: number): number {
  if (pageCount <= 150) return 0.375;
  if (pageCount <= 300) return 0.5;
  if (pageCount <= 500) return 0.625;
  if (pageCount <= 700) return 0.75;
  return 0.875;
}

/** Margem externa mínima (topo, base e lado de fora). */
export function outsideMargin(bleed: boolean): number {
  return bleed ? 0.375 : 0.25;
}

/** Tamanho final da página do PDF de miolo. Com sangria: +0,125" na largura e +0,25" na altura. */
export function interiorPageSize(trim: TrimSize, bleed: boolean) {
  return {
    w: trim.w + (bleed ? BLEED : 0),
    h: trim.h + (bleed ? BLEED * 2 : 0),
  };
}

export function spineWidth(pageCount: number, paper: PaperType = 'white'): number {
  return pageCount * PAPER_THICKNESS[paper];
}

/** Dimensões totais do PDF de capa (contracapa + lombada + capa, com sangria de 0,125" em volta). */
export function coverSize(trim: TrimSize, pageCount: number, paper: PaperType = 'white') {
  const spine = spineWidth(pageCount, paper);
  return {
    w: BLEED + trim.w + spine + trim.w + BLEED,
    h: BLEED + trim.h + BLEED,
    spine,
  };
}

export interface PrintCostTable {
  // custo de impressão por exemplar, papel branco/creme, tinta preta, Amazon.com (USD)
  regular: { lowMaxPages: number; lowFlat: number; fixed: number; perPage: number };
  large: { lowMaxPages: number; lowFlat: number; fixed: number; perPage: number };
  royaltyRate: number; // 60% nos marketplaces Amazon, a partir de royaltyThreshold
  lowRoyaltyRate: number; // 50% abaixo de royaltyThreshold
  royaltyThreshold: number; // US$ 9,99 na amazon.com
  expandedRate: number; // 40% na distribuição expandida
}

// Tabela KDP Amazon.com (vigente desde jun/2025). Edite em Config se a Amazon mudar.
export const DEFAULT_PRINT_COST: PrintCostTable = {
  regular: { lowMaxPages: 108, lowFlat: 2.3, fixed: 1.0, perPage: 0.012 },
  large: { lowMaxPages: 108, lowFlat: 2.84, fixed: 1.0, perPage: 0.017 },
  royaltyRate: 0.6,
  lowRoyaltyRate: 0.5,
  royaltyThreshold: 9.99,
  expandedRate: 0.4,
};

/** Taxa de royalty na Amazon para um preço: 60% a partir de US$ 9,99, 50% abaixo. */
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
 * Preço sugerido na amazon.com. Combina a faixa praticada por livros de colorir
 * (infantil ~US$ 6,99–9,99; adulto ~US$ 7,99–11,99, conforme nº de desenhos)
 * com um piso que garante pelo menos US$ 1 de royalty por venda (50% abaixo de US$ 9,99).
 * Também devolve o royalty em US$ 9,99, onde a taxa sobe para 60%.
 */
export function suggestPrice(trim: TrimSize, pageCount: number, drawings: number, audience: string, table = DEFAULT_PRINT_COST) {
  const kids = audience === 'toddlers' || audience === 'kids';
  const tiers = kids ? [6.99, 8.99, 9.99] : [7.99, 9.99, 11.99];
  // ~45+ desenhos já justificam o degrau de US$ 9,99 (60% de royalty)
  const market = drawings <= 25 ? tiers[0] : drawings < 45 ? tiers[1] : tiers[2];
  const cost = printingCost(trim, pageCount, table);
  const floor = (cost + 1) / table.lowRoyaltyRate; // royalty mínimo de US$ 1 (taxa de 50%)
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
    basis: price > market ? 'custo' : 'mercado',
    // degrau dos 60%: quanto renderia em US$ 9,99
    threshold: { price: table.royaltyThreshold, royalty: roy(table.royaltyThreshold) },
  };
}

/** Preço sugerido de um projeto, estimando as páginas pelo nº de desenhos planejados. */
export function bookSuggestedPrice(p: { pages: { image?: string }[]; book: { targetPages: number; audience: string; trim: string } }, pageCount: number, table = DEFAULT_PRINT_COST) {
  const drawings = Math.max(p.pages.length, p.book.targetPages || 0);
  const planned = Math.max(pageCount, Math.ceil((drawings * 2 + 6) / 2) * 2); // desenho + verso + extras
  return { ...suggestPrice(getTrim(p.book.trim), planned, drawings, p.book.audience, table), drawings, pages: planned };
}

/** Aspect ratio desejado para a arte de uma página (área útil). */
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
