// Presets de estilo para livros de colorir. Cada preset vira instruções de prompt para a EveryGen.

export interface StylePreset {
  id: string;
  label: string;
  audience: string;
  prompt: string;
}

export const COLORING_BASE =
  'black and white coloring book page, clean crisp black outlines on pure white background, ' +
  'no shading, no grayscale, no color, no gradients, no hatching fills, closed shapes ready to color, ' +
  'no text, no letters, no watermark, no border frame, full subject centered with comfortable white margin';

export const STYLE_PRESETS: StylePreset[] = [
  { id: 'bold-easy', label: 'Bold & Easy (traço grosso)', audience: 'toddlers/kids', prompt: 'very thick bold outlines, large simple shapes, minimal details, cute kawaii proportions, big areas to color' },
  { id: 'kids-cartoon', label: 'Cartoon infantil', audience: 'kids', prompt: 'thick clean outlines, friendly cartoon style, medium detail, simple background elements' },
  { id: 'cute-cozy', label: 'Cozy / fofinho', audience: 'kids/teens/adults', prompt: 'cozy cute illustration, medium-thick outlines, charming small props and cozy interior or nature background, balanced detail' },
  { id: 'detailed-adult', label: 'Detalhado adulto', audience: 'adults', prompt: 'intricate detailed line art, fine but solid outlines, rich ornamental patterns, fully detailed background' },
  { id: 'mandala', label: 'Mandala / padrões', audience: 'adults', prompt: 'symmetrical mandala and doodle tangle patterns integrated into the subject, intricate ornamental line work, relaxing pattern fills made of outlines only' },
  { id: 'realistic', label: 'Realista (line art)', audience: 'teens/adults', prompt: 'realistic proportions, elegant contour line art, natural details drawn with outlines only' },
  { id: 'anime', label: 'Anime / mangá', audience: 'teens', prompt: 'anime manga line art style, clean inked outlines, expressive characters, no screentone' },
  { id: 'custom', label: 'Personalizado (só referências)', audience: 'any', prompt: '' },
];

export function getStyle(id: string): StylePreset {
  return STYLE_PRESETS.find((s) => s.id === id) ?? STYLE_PRESETS[0];
}

export const AUDIENCE_LABEL: Record<string, string> = {
  toddlers: 'crianças pequenas (2–5 anos)',
  kids: 'crianças (4–8 anos)',
  teens: 'pré-adolescentes/adolescentes',
  adults: 'adultos',
};

export const AUDIENCE_EN: Record<string, string> = {
  toddlers: 'toddlers ages 2-5',
  kids: 'kids ages 4-8',
  teens: 'tweens and teens',
  adults: 'adults',
};
