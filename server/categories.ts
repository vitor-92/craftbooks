import type { CategoryId } from './types.js';

// Each book category is a "plugin" with its own defaults. Only "coloring" is active today;
// the others show up in the dashboard as "coming soon" and will reuse the same pipeline
// (project → pages → image generator → KDP PDF) once implemented.
// label/short/description are shown in the UI: English here, translated with t() in /api/meta.
export interface CategoryDef {
  id: CategoryId;
  label: string;
  short: string;
  enabled: boolean;
  description: string;
  defaults: { trim: string; targetPages: number; style: string; audience: 'toddlers' | 'kids' | 'teens' | 'adults' };
}

export const CATEGORIES: CategoryDef[] = [
  {
    id: 'coloring',
    label: 'Coloring books',
    short: 'Coloring',
    enabled: true,
    description: 'Black and white line art drawings, one per page with a blank back, ready for KDP.',
    defaults: { trim: '8.5x11', targetPages: 30, style: 'kids-cartoon', audience: 'kids' },
  },
  {
    id: 'activity',
    label: 'Activity books',
    short: 'Activities',
    enabled: false,
    description: 'Mazes, dot-to-dot, word search, sudoku. (coming soon)',
    defaults: { trim: '8.5x11', targetPages: 50, style: 'kids-cartoon', audience: 'kids' },
  },
  {
    id: 'journal',
    label: 'Journals & planners',
    short: 'Journals',
    enabled: false,
    description: 'Low-content: journals, planners, notebooks with an illustrated cover. (coming soon)',
    defaults: { trim: '6x9', targetPages: 120, style: 'cute-cozy', audience: 'adults' },
  },
];

export const getCategory = (id: string) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
