import type { PaperType } from './kdp.js';

export type CategoryId = 'coloring' | 'activity' | 'journal';

export type PageStatus = 'draft' | 'queued' | 'generating' | 'done' | 'approved' | 'error';

export interface Reference {
  id: string;
  file: string; // file name inside refs/
  original: string;
  note: string;
  everygenAssetId?: string;
  /** Reference created by the AI (not uploaded by the user). */
  generated?: 'codex';
  createdAt: string;
}

export interface PageVersion {
  /** Cover: art already fitted to the KDP safe area. */
  safe?: boolean;
  file: string; // pages/<file>.png (processed)
  raw?: string; // pages/raw/<file>
  source: 'everygen' | 'codex' | 'upload';
  model?: string;
  credits?: number;
  at: string;
}

export interface Page {
  id: string;
  prompt: string;
  caption?: string; // optional caption printed on the page (e.g. "Dragon")
  status: PageStatus;
  image?: string; // active version (path relative to the project)
  versions: PageVersion[];
  error?: string;
  widthPx?: number;
  heightPx?: number;
}

export interface BookSettings {
  title: string;
  subtitle: string;
  author: string;
  theme: string; // theme (e.g. "cute dinosaurs")
  audience: 'toddlers' | 'kids' | 'teens' | 'adults';
  /** Age range shown in the cover badge (e.g. "4-8"). Never goes in the title. */
  ageRange: string;
  style: string; // style preset id
  styleNotes: string; // description written by Claude from the references
  language: 'en' | 'pt' | 'es';
  trim: string;
  bleed: boolean;
  paper: PaperType;
  targetPages: number; // number of drawings
  lineThreshold: boolean; // convert to pure black and white
  safeMargin: number; // extra margin (in) around the drawing
  extras: {
    titlePage: boolean;
    copyrightPage: boolean;
    belongsTo: boolean;
    testColors: boolean;
    thankYou: boolean;
    backText: string; // subtle text on the back of pages (avoids 100% blank pages)
    /** Print the drawing's name (caption) under each page. Default: no, just the drawing. */
    captions?: boolean;
  };
  year: number;
}

export interface CoverSettings {
  prompt: string;
  image?: string;
  versions: PageVersion[];
  status: PageStatus;
  error?: string;
  overlayTitle: boolean; // write the title over the art (if the art has no text)
  ageBadge: boolean; // "AGES 4-8" badge in the cover's top-right corner
  badgeColor: string; // hex
  countBadge?: boolean; // "50 COLORING PAGES" badge in the cover's bottom-right corner
  countBadgeColor?: string; // hex
  backColor: string; // hex
  backText: string; // back cover text
  textColor: string;
}

export interface Listing {
  title: string;
  subtitle: string;
  description: string;
  keywords: string[];
  categories: string[];
  price: number;
  readingAge: string;
  notes: string;
}

export interface ExportRecord {
  kind: 'interior' | 'cover' | 'bundle';
  file: string;
  at: string;
  pageCount?: number;
  warnings?: string[];
  /** Signature of the content used (to tell whether the PDF is out of date). */
  sig?: string;
}

export interface Project {
  id: string;
  name: string;
  category: CategoryId;
  createdAt: string;
  updatedAt: string;
  book: BookSettings;
  references: Reference[];
  pages: Page[];
  cover: CoverSettings;
  listing: Listing;
  exports: ExportRecord[];
  checklist: Record<string, boolean>;
  /** Review step: item → when it was reviewed and the content signature at that moment. */
  review?: Record<string, { at: string; sig: string }>;
}

export type JobKind = 'analyze-refs' | 'plan-pages' | 'listing' | 'quote' | 'generate-pages' | 'generate-cover' | 'generate-refs' | 'cover-auto' | 'account';
export type JobStatus = 'queued' | 'running' | 'done' | 'error' | 'cancelled';

export interface Job {
  id: string;
  kind: JobKind;
  projectId?: string;
  pageIds?: string[];
  status: JobStatus;
  label: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  log: string[];
  result?: unknown;
  costUsd?: number;
  budgetCredits?: number;
  params?: Record<string, unknown>;
}

export interface AppConfig {
  /** UI language (web app, job logs, Claude explanations). Book content is always English. */
  language: 'en' | 'pt';
  /** Who generates images: Codex (ChatGPT subscription, default) or EveryGen (MCP + credits). */
  imageProvider: 'codex' | 'everygen';
  codexPath: string; // 'auto' = detect the Codex app
  codexModel: string; // empty = Codex default
  codexParallel: number; // pages generated at the same time
  claudePath: string;
  claudeModel: string; // model for text/planning
  claudeAgentModel: string; // model that drives EveryGen
  everygenServer: string; // MCP server name in Claude Code
  imageModel: string; // preferred id (empty = Claude picks the best for line art)
  batchSize: number;
  concurrency: number;
  maxCreditsPerImage: number;
  timeoutMinutes: number;
  printCost: import('./kdp.js').PrintCostTable;
  /** Taxes and exchange rate (how much reaches the bank account). */
  finance?: import('./money.js').FinanceConfig;
  account?: { credits?: number; plan?: string; checkedAt?: string; raw?: unknown };
  capabilities?: { checkedAt: string; models: unknown; creditsPerImage?: number; raw?: unknown };
}
