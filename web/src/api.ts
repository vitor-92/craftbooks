import { t } from './i18n';
import type { AppConfig, Job, Project } from '../../server/types';
import type { TrimSize } from '../../server/kdp';
export type { AppConfig, Job, Project, Page, PageStatus, Reference } from '../../server/types';
export type { TrimSize } from '../../server/kdp';

export interface Meta {
  language: 'en' | 'pt';
  languages: { id: 'en' | 'pt'; label: string }[];
  provider: 'codex' | 'everygen';
  codex: { ok: boolean; exe?: string; message: string; accounts?: { label: string; plan?: string; limitedUntil?: number }[] } | null;
  categories: { id: string; label: string; short: string; enabled: boolean; description: string }[];
  trims: TrimSize[];
  styles: { id: string; label: string; audience: string; prompt: string }[];
  kdp: { MIN_PAGES: number; MIN_DPI: number; SPINE_TEXT_MIN_PAGES: number };
  claude: { cmd: string; shell: boolean };
  account: AppConfig['account'] | null;
  capabilities: AppConfig['capabilities'] | null;
}

export interface ProjectSummaryItem {
  id: string;
  name: string;
  category: string;
  title: string;
  theme: string;
  audience: string;
  style: string;
  updatedAt: string;
  pages: number;
  done: number;
  approved: number;
  cover: string | null;
  exported: boolean;
}

export interface Earnings {
  price: number;
  rate: number;
  amazonFee: number;
  printCost: number;
  gross: number;
  withholding: number;
  netUsd: number;
  fx: { rate: number; at: string; source: 'auto' | 'manual' };
  fxLoss: number;
  brTax: number;
  brTaxDue: number;
  brCredit: number;
  brl: number;
  finance: { usWithholding: number; fxSpread: number; brIncomeTax: number; usdBrlFallback: number };
}

export interface Summary {
  pageCount: number;
  drawings: number;
  trim: TrimSize;
  spineIn: number;
  cover: { w: number; h: number };
  gutterIn: number;
  pdfSig: { interior: string; cover: string };
  earnings?: { current: Earnings; suggested: Earnings };
  growth?: { drawings: number; pages: number; cost: number; price: number; royalty: number; rate: number }[];
  royalty: { cost: number; rate: number; amazon: number; expanded: number; minPrice: number; expandedMinPrice: number };
  suggested: {
    price: number;
    low: number;
    high: number;
    royalty: number;
    rate: number;
    basis: 'market' | 'cost';
    drawings: number;
    pages: number;
    threshold: { price: number; royalty: number };
  };
  issues: { level: 'error' | 'warn' | 'ok'; text: string }[];
  ip: { term: string; kind: string; where: string; level: 'error' | 'warn' }[];
}

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { 'Content-Type': 'application/json' };
  }
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any).error ?? t('Error {status}', { status: res.status }));
  return data as T;
}

const P = (id: string) => `/api/projects/${encodeURIComponent(id)}`;

export const api = {
  meta: () => req<Meta>('GET', '/api/meta'),
  config: () => req<AppConfig>('GET', '/api/config'),
  saveConfig: (c: Partial<AppConfig>) => req<AppConfig>('PUT', '/api/config', c),
  projects: () => req<ProjectSummaryItem[]>('GET', '/api/projects'),
  createProject: (b: { name: string; theme?: string; category?: string }) => req<Project>('POST', '/api/projects', b),
  project: (id: string) => req<Project>('GET', P(id)),
  patchProject: (id: string, b: any) => req<Project>('PATCH', P(id), b),
  deleteProject: (id: string) => req('DELETE', P(id)),
  duplicate: (id: string, name: string, theme: string) => req<Project>('POST', `${P(id)}/duplicate`, { name, theme }),
  openFolder: (id: string) => req('POST', `${P(id)}/open-folder`),
  summary: (id: string) => req<Summary>('GET', `${P(id)}/summary`),
  uploadRefs: (id: string, files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    return req<Project>('POST', `${P(id)}/references`, fd);
  },
  patchRef: (id: string, refId: string, note: string) => req<Project>('PATCH', `${P(id)}/references/${refId}`, { note }),
  deleteRef: (id: string, refId: string) => req<Project>('DELETE', `${P(id)}/references/${refId}`),
  addPages: (id: string, pages: { prompt: string; caption?: string }[]) => req<Project>('POST', `${P(id)}/pages`, { pages }),
  rewritePage: (id: string, pageId: string, change: string) => req<{ prompt: string; caption: string; warning?: string }>('POST', `${P(id)}/pages/${pageId}/rewrite`, { change }),
  patchPage: (id: string, pageId: string, b: any) => req<Project>('PATCH', `${P(id)}/pages/${pageId}`, b),
  bulkPages: (id: string, action: 'delete' | 'approve' | 'unapprove' | 'reorder', ids: string[]) => req<Project>('POST', `${P(id)}/pages/bulk`, { action, ids }),
  uploadPage: (id: string, pageId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return req<Project>('POST', `${P(id)}/pages/${pageId}/upload`, fd);
  },
  pagePrompt: (id: string, pageId: string) => req<{ prompt: string }>('GET', `${P(id)}/pages/${pageId}/prompt`),
  uploadCover: (id: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return req<Project>('POST', `${P(id)}/cover/upload`, fd);
  },
  coverVersion: (id: string, file: string) => req<Project>('POST', `${P(id)}/cover/version`, { file }),
  coverRefit: (id: string, file?: string) => req<Project>('POST', `${P(id)}/cover/refit`, { file }),
  coverPrompt: (id: string) => req<{ prompt: string }>('GET', `${P(id)}/cover/prompt`),
  exportPdf: (id: string, kind: 'interior' | 'cover') => req<{ file: string; pageCount: number; warnings: string[] }>('POST', `${P(id)}/export`, { kind }),
  startJob: (id: string, kind: string, extra: Record<string, unknown> = {}) => req<Job[]>('POST', `${P(id)}/jobs`, { kind, ...extra }),
  jobs: (projectId?: string) => req<Job[]>('GET', `/api/jobs${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`),
  cancelJob: (jobId: string) => req('POST', `/api/jobs/${jobId}/cancel`),
  suggestBook: (b: { audience: string; style: string; trim: string; pages: number; hint?: string; avoid: string[] }) =>
    req<{ theme: string; name: string; subtitle: string; why: string }>('POST', '/api/suggest-book', b),
  refreshAccount: () => req<any>('POST', '/api/account/refresh'),
  docs: () => req<{ slug: string; title: string }[]>('GET', '/api/docs'),
  doc: (slug: string) => req<{ slug: string; html: string }>('GET', `/api/docs/${slug}`),
};

export const fileUrl = (projectId: string, rel: string, w?: number) => `${P(projectId)}/file/${rel}${w ? `?w=${w}` : ''}`;
