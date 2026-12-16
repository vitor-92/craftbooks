import type { CategoryId } from './types.js';

// Cada categoria de livro é um "plugin" com seus padrões. Hoje só "coloring" está ativa;
// as outras aparecem no painel como "em breve" e reaproveitam o mesmo pipeline
// (projeto → páginas → EveryGen → PDF KDP) quando forem implementadas.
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
    label: 'Livros de colorir',
    short: 'Colorir',
    enabled: true,
    description: 'Desenhos em line art preto e branco, um por página com verso em branco, prontos para o KDP.',
    defaults: { trim: '8.5x11', targetPages: 30, style: 'kids-cartoon', audience: 'kids' },
  },
  {
    id: 'activity',
    label: 'Livros de atividades',
    short: 'Atividades',
    enabled: false,
    description: 'Labirintos, ligue-os-pontos, caça-palavras, sudoku. (em breve)',
    defaults: { trim: '8.5x11', targetPages: 50, style: 'kids-cartoon', audience: 'kids' },
  },
  {
    id: 'journal',
    label: 'Diários & planners',
    short: 'Diários',
    enabled: false,
    description: 'Low-content: diários, planners, cadernos com capa ilustrada. (em breve)',
    defaults: { trim: '6x9', targetPages: 120, style: 'cute-cozy', audience: 'adults' },
  },
];

export const getCategory = (id: string) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
