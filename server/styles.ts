// Style presets for coloring books. Each preset becomes prompt instructions for the image generator.
// `label` is shown in the UI: it stays English here and is translated with t() in /api/meta.

export interface StylePreset {
  id: string;
  label: string;
  audience: string;
  prompt: string;
  /** For theme suggestions: what sells in this style on Amazon, and the keyword that should go in the title. */
  niche: string;
  titleKeyword?: string;
}

export const COLORING_BASE =
  'black and white coloring book page, clean crisp black outlines on pure white background, ' +
  'no shading, no grayscale, no color, no gradients, no hatching fills, closed shapes ready to color, ' +
  'no text, no letters, no watermark, no border frame, full subject centered with comfortable white margin';

export const STYLE_PRESETS: StylePreset[] = [
  { id: 'bold-easy', label: 'Bold & Easy (thick lines)', audience: 'toddlers/kids', prompt: 'very thick bold outlines, large simple shapes, minimal details, cute kawaii proportions, big areas to color', niche: '"Bold and Easy" books: big, simple drawings of everyday objects, food, animals, little houses, vehicles, plants. Bought for young children, seniors, people with low vision or anyone who wants to relax without effort. The hook is simplicity ("simple", "easy", "large print").', titleKeyword: 'Bold and Easy' },
  { id: 'kids-cartoon', label: 'Kids cartoon', audience: 'kids', prompt: 'thick clean outlines, friendly cartoon style, medium detail, simple background elements', niche: 'Kids cartoon: scenes about subjects children love (vehicles, dinosaurs, space, friendly little monsters, jobs, sports, funny food, robots, pirates, farm, ocean). Characters can be kids, animals, objects with faces, vehicles. They do not need to be baby animals or "cute".' },
  { id: 'cute-cozy', label: 'Cozy / cute', audience: 'kids/teens/adults', prompt: 'cozy cute illustration, medium-thick outlines, charming small props and cozy interior or nature background, balanced detail', niche: 'Cozy: warm, everyday settings (coffee shops, little houses, kitchens, bookstores, gardens, bedrooms, markets, seasons, hobbies). A big seller with adults and teens who want to relax. The star is the SETTING and its objects, not necessarily animals.', titleKeyword: 'Cozy' },
  { id: 'detailed-adult', label: 'Detailed (adult)', audience: 'adults', prompt: 'intricate detailed line art, fine but solid outlines, rich ornamental patterns, fully detailed background', niche: 'Detailed adult: rich, intricate scenes to color slowly (architecture, cities, secret gardens, forests, interiors, wildlife, original fantasy, stained glass, ocean, flowers, birds). Adult buyers looking for stress relief and mindfulness.' },
  { id: 'mandala', label: 'Mandala / patterns', audience: 'adults', prompt: 'symmetrical mandala and doodle tangle patterns integrated into the subject, intricate ornamental line work, relaxing pattern fills made of outlines only', niche: 'Mandalas and patterns: the PRODUCT is the mandala/pattern itself. Angles that sell: floral mandalas, animal mandalas (the animal formed or filled by patterns), ocean, butterflies, hearts, stars and cosmos, seasons, geometric, flower and leaf patterns, easy mandalas for beginners, large mandalas, mandalas for kids. Hook: relaxation, stress relief, mindfulness. The theme must describe the TYPE of mandala/pattern, not a scene with characters.', titleKeyword: 'Mandala' },
  { id: 'realistic', label: 'Realistic (line art)', audience: 'teens/adults', prompt: 'realistic proportions, elegant contour line art, natural details drawn with outlines only', niche: 'Realistic: real subjects drawn faithfully (birds, wild animals, horses, dogs by breed, classic cars and motorcycles, airplanes, trains, fish, insects, botanical flowers, landscapes). Bought by adults, teens and fans of the subject.' },
  { id: 'anime', label: 'Anime / manga', audience: 'teens', prompt: 'anime manga line art style, clean inked outlines, expressive characters, no screentone', niche: 'Anime/manga with ORIGINAL characters: girls and boys in fashion, school uniforms, kimonos, fantasy, mages, warriors, cafes, seasons, chibi. Never characters, names or worlds from existing anime.', titleKeyword: 'Anime' },
  { id: 'custom', label: 'Custom (references only)', audience: 'any', prompt: '', niche: 'Free style: follow whatever theme makes sense for the audience.' },
];

export function getStyle(id: string): StylePreset {
  return STYLE_PRESETS.find((s) => s.id === id) ?? STYLE_PRESETS[0];
}

/** Audience names used inside prompts (always English). */
export const AUDIENCE_EN: Record<string, string> = {
  toddlers: 'toddlers ages 2-5',
  kids: 'kids ages 4-8',
  teens: 'tweens and teens',
  adults: 'adults',
};
