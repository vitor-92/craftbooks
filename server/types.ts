import type { PaperType } from './kdp.js';

export type CategoryId = 'coloring' | 'activity' | 'journal';

export type PageStatus = 'draft' | 'queued' | 'generating' | 'done' | 'approved' | 'error';

export interface Reference {
  id: string;
  file: string; // nome do arquivo em refs/
  original: string;
  note: string;
  everygenAssetId?: string;
  /** Referência criada pela IA (não enviada pelo usuário). */
  generated?: 'codex';
  createdAt: string;
}

export interface PageVersion {
  /** Capa: arte já ajustada à área segura do KDP. */
  safe?: boolean;
  file: string; // pages/<arquivo>.png (processado)
  raw?: string; // pages/raw/<arquivo>
  source: 'everygen' | 'codex' | 'upload';
  model?: string;
  credits?: number;
  at: string;
}

export interface Page {
  id: string;
  prompt: string;
  caption?: string; // legenda opcional impressa na página (ex.: "Dragão")
  status: PageStatus;
  image?: string; // versão ativa (caminho relativo ao projeto)
  versions: PageVersion[];
  error?: string;
  widthPx?: number;
  heightPx?: number;
}

export interface BookSettings {
  title: string;
  subtitle: string;
  author: string;
  theme: string; // tema (ex.: "dinossauros fofos")
  audience: 'toddlers' | 'kids' | 'teens' | 'adults';
  /** Faixa etária exibida no selo da capa (ex.: "4-8"). Fica FORA do título. */
  ageRange: string;
  style: string; // id do preset de estilo
  styleNotes: string; // descrição gerada pelo Claude a partir das referências
  language: 'en' | 'pt' | 'es';
  trim: string;
  bleed: boolean;
  paper: PaperType;
  targetPages: number; // nº de desenhos
  lineThreshold: boolean; // converter para preto e branco puro
  safeMargin: number; // margem extra (in) ao redor do desenho
  extras: {
    titlePage: boolean;
    copyrightPage: boolean;
    belongsTo: boolean;
    testColors: boolean;
    thankYou: boolean;
    backText: string; // texto discreto no verso das páginas (evita página 100% em branco)
  };
  year: number;
}

export interface CoverSettings {
  prompt: string;
  image?: string;
  versions: PageVersion[];
  status: PageStatus;
  error?: string;
  overlayTitle: boolean; // escrever título sobre a arte (se a arte não tiver texto)
  ageBadge: boolean; // selo "AGES 4-8" no canto superior direito da capa
  badgeColor: string; // hex
  backColor: string; // hex
  backText: string; // texto da contracapa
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
  /** Assinatura do conteúdo usado (para saber se o PDF ficou desatualizado). */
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
  /** Passo de revisão: item → quando foi revisado e a assinatura do conteúdo naquele momento. */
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
  /** Quem gera as imagens: Codex (assinatura ChatGPT, padrão) ou EveryGen (MCP + créditos). */
  imageProvider: 'codex' | 'everygen';
  codexPath: string; // 'auto' = detecta o app Codex
  codexModel: string; // vazio = padrão do Codex
  codexParallel: number; // páginas geradas ao mesmo tempo
  claudePath: string;
  claudeModel: string; // modelo para texto/planejamento
  claudeAgentModel: string; // modelo que dirige a EveryGen
  everygenServer: string; // nome do servidor MCP no Claude Code
  imageModel: string; // id preferido (vazio = Claude escolhe o melhor p/ line art)
  batchSize: number;
  concurrency: number;
  maxCreditsPerImage: number;
  timeoutMinutes: number;
  printCost: import('./kdp.js').PrintCostTable;
  /** Impostos e câmbio (quanto chega na conta). */
  finance?: import('./money.js').FinanceConfig;
  account?: { credits?: number; plan?: string; checkedAt?: string; raw?: unknown };
  capabilities?: { checkedAt: string; models: unknown; creditsPerImage?: number; raw?: unknown };
}
