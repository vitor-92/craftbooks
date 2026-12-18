import path from 'node:path';
import { COLORING_BASE, getStyle, AUDIENCE_EN } from './styles.js';
import { getTrim, pageAspect } from './kdp.js';
import type { AppConfig, Page, Project } from './types.js';
import { IP_IMAGE_EN, IP_RULES } from './ip-safety.js';
import { drawingCount } from './counts.js';
import { t, uiLanguageName } from './i18n.js';

/** Joins sentences without duplicated punctuation. */
const sentences = (parts: string[]) =>
  parts
    .map((x) => x.trim().replace(/[.\s]+$/, ''))
    .filter(Boolean)
    .join('. ') + '.';

/** Final prompt sent to the image model for one page. */
export function composeImagePrompt(p: Project, page: Pick<Page, 'prompt'>): string {
  const style = getStyle(p.book.style);
  return sentences([
    page.prompt,
    style.prompt,
    p.book.styleNotes ? `Style reference: ${p.book.styleNotes}` : '',
    `Audience: ${AUDIENCE_EN[p.book.audience] ?? p.book.audience}`,
    COLORING_BASE,
    IP_IMAGE_EN,
  ]);
}

export function composeCoverPrompt(p: Project): string {
  const base = p.cover.prompt.trim() || `Front cover illustration for a coloring book about ${p.book.theme}`;
  const text = p.cover.overlayTitle
    ? 'Leave the top third relatively calm for a title to be added later. Do NOT render any text or letters.'
    : `Include ONLY the book title as beautiful, perfectly spelled typography: "${p.book.title}". No subtitle, no age text, no other words.`;
  const badge = p.cover.ageBadge && p.book.ageRange ? 'Keep the top-right corner (about 18% of the width) free of important details: an age badge will be placed there' : '';
  const countBadge = p.cover.countBadge !== false ? 'Keep the bottom-right corner (about 22% of the width) free of characters and important details: a round stamp will be placed there' : '';
  return sentences([
    base.replace(/,?\s*(with )?no (text|letters|words)[^.,]*/gi, ''),
    'vibrant full color, professional coloring book cover, high contrast, eye-catching at thumbnail size on Amazon',
    // the style notes describe B&W line art (white background, no shading): they do not suit the full-color cover
    hasInteriorArt(p)
      ? 'The characters must look like the ones in the interior coloring pages (same species, proportions and cute design), but rendered as a polished full-color illustration with soft shading and a rich colorful background'
      : '',
    text,
    badge,
    countBadge,
    IP_IMAGE_EN,
    'Composition with a generous safe margin: the title text and every character must sit well inside the image, at least 8% away from every edge; only background (sky, clouds, pattern) may touch the edges',
  ]);
}

// ---------------------------------------------------------------------------
// Prompts for Claude (text)

export function analyzeRefsPrompt(p: Project): string {
  const files = p.references.map((r) => `- refs/${r.file}${r.note ? ` (user note: ${r.note})` : ''}`).join('\n');
  const lang = uiLanguageName();
  return `You are an art director for coloring books sold on Amazon KDP.
Read (with the Read tool) the reference images below, which are in the current directory:
${files}

Book theme: ${p.book.theme || '(not given)'}
Audience: ${AUDIENCE_EN[p.book.audience] ?? p.book.audience}

Describe the shared VISUAL STYLE (line weight, level of detail, character proportions, type of background, composition)
so that an image model can reproduce that style as black and white line art for coloring.
Describe the style only in generic terms: never name or describe identifiable features of characters/brands present in the references.
If any reference shows a third-party character, logo or brand, point it out in "warnings".

${IP_RULES}

Reply ONLY with a \`\`\`json block in this format:
{
  "styleNotes": "description in ENGLISH, 1-3 sentences, focused on style instructions for an image prompt",
  "suggestedPreset": "one of: bold-easy | kids-cartoon | cute-cozy | detailed-adult | mandala | realistic | anime | custom",
  "subjects": ["subject ideas seen in the references, in ${lang}"],
  "warnings": ["alerts in ${lang}, e.g. trademarked character identified"]
}`;
}

export function planPagesPrompt(p: Project, count: number, hint = ''): string {
  const existing = p.pages.map((pg) => `- ${pg.caption ? `[${pg.caption}] ` : ''}${pg.prompt}`).join('\n');
  const style = getStyle(p.book.style);
  return `You are an editor of best-selling coloring books on Amazon KDP.
Plan ${count} NEW pages for a coloring book.

Title: ${p.book.title}
Theme: ${p.book.theme}
Audience: ${AUDIENCE_EN[p.book.audience] ?? p.book.audience}
Style: ${style.label} — ${style.prompt}
${p.book.styleNotes ? `Style notes from the references: ${p.book.styleNotes}` : ''}
${existing ? `Pages that already exist (do NOT repeat subject or composition; the new ones must feel like the SAME book, same universe and same tone):\n${existing}` : ''}
${hint ? `Author's direction for these pages: ${hint}` : ''}

${IP_RULES}

Page rules:
- Each page = ONE clear, different scene/subject, with variety (poses, settings, activities), while keeping the theme cohesive.
- Prompts in ENGLISH, descriptive and visual, 1-2 sentences, without mentioning colors (it is line art) and without asking for text in the image.
- "caption" is a short, optional caption in ENGLISH (e.g. "Happy Dinosaur"); it may be "".

Reply ONLY with a \`\`\`json block:
{
  "pages": [{ "prompt": "...", "caption": "..." }],
  "coverPrompt": "prompt in English describing ONLY the scene of the cover's FULL-COLOR ART (characters, setting, eye-catching composition). Do not mention text, title or letters: that is handled separately."
}`;
}

export function listingPrompt(p: Project, pageCount: number, price: { min: number; suggested: number }): string {
  const subjects = p.pages.slice(0, 40).map((pg) => pg.caption || pg.prompt.slice(0, 80)).join('; ');
  return `You are an Amazon KDP SEO expert for coloring books. The book is sold ONLY on amazon.com (USA):
all listing content (title, subtitle, description, keywords) must be in American ENGLISH, written for US buyers.
Only the "notes" field is in ${uiLanguageName()}.
Create the book's listing.

Working title: ${p.book.title}
Working subtitle: ${p.book.subtitle}
Theme: ${p.book.theme}
Audience: ${AUDIENCE_EN[p.book.audience] ?? p.book.audience}
Format: ${getTrim(p.book.trim).label}, ${p.pages.length} drawings, ${pageCount} pages in total, single-sided printing (blank backs).
Page subjects: ${subjects}
Minimum price from the printing cost: US$ ${price.min.toFixed(2)}

${IP_RULES}

Amazon rules to follow:
- Title + subtitle combined < 200 characters.
- Short, clean TITLE, WITHOUT age/audience (no "for Kids Ages 4-8" in the title). The age range${p.book.ageRange ? ` (${p.book.ageRange})` : ''} goes in the SUBTITLE (e.g. "...for Kids Ages ${p.book.ageRange || '4-8'}") and in the readingAge field.
- Keywords and title without trademarks, even the "generic-sounding" ones (e.g. use "tangle patterns", never "Zentangle").
- Description: up to 4000 characters, may only use these HTML tags: <b> <i> <u> <br> <p> <ul> <ol> <li> <h4> <h5> <h6>.
- 7 keywords (each up to 50 characters), phrases buyers actually search for, without repeating words from the title.
- Up to 3 categories (store browse paths, e.g. "Books › Children's Books › Activities, Crafts & Games › Coloring Books").

Reply ONLY with a \`\`\`json block:
{
  "title": "...", "subtitle": "...",
  "description": "<p>...</p>",
  "keywords": ["", "", "", "", "", "", ""],
  "categories": ["", "", ""],
  "readingAge": "e.g. 4 - 8 years",
  "price": ${price.suggested},
  "notes": "quick tips in ${uiLanguageName()}: positioning, audience, series ideas"
}`;
}

// ---------------------------------------------------------------------------
// Prompts for Claude acting as the EveryGen agent (MCP)

function everygenRules(cfg: AppConfig) {
  return `You control EveryGen AI through the MCP tools of the "${cfg.everygenServer}" server (names start with "everygen_").
This process runs inside a local app; there is NOBODY to answer questions during execution.
The user has ALREADY APPROVED in the app the spending described below: do not ask for confirmation, but do not exceed the budget either.

EveryGen flow:
1. "everygen_get_capabilities" lists models, aspect ratios and reference limits. Use it to find the exact parameters.
2. "everygen_prepare_creation" produces a quote in credits, valid for 10 minutes.
3. "everygen_generate_image" starts the generation from the approved quote.
4. "everygen_get_task" checks the status; repeat until it finishes (if you need to wait, use the Bash command "sleep 10").
Results come back as media URLs. Do not download files: just return the URLs.`;
}

export function accountPrompt(cfg: AppConfig): string {
  return `${everygenRules(cfg)}

Task: gather account information, WITHOUT generating anything and without spending credits.
1. Call everygen_get_account.
2. Call everygen_get_capabilities.
3. Make ONE quote (everygen_prepare_creation) for ONE 3:4 image ("black and white coloring page line art of a cute cat")
   using the image model best suited to black and white line art${cfg.imageModel ? ` (user preference: ${cfg.imageModel})` : ''}.
   Do NOT call everygen_generate_image.

Reply ONLY with a \`\`\`json block:
{
  "credits": <number of available credits or null>,
  "plan": "plan name or null",
  "imageModels": [{ "id": "exact id", "name": "name", "ratios": ["1:1","3:4"], "maxReferences": 8, "notes": "" }],
  "recommendedModel": "id of the best model for line art",
  "creditsPerImage": <credits from the 1-image quote>,
  "paramHints": "how to pass model, ratio and reference images to the tools (exact field names)",
  "importFileHint": "what everygen_import_file accepts (url? base64? path?)"
}`;
}

export interface GenItem {
  key: string; // page id (or "cover")
  prompt: string;
  ratio: string;
}

export function generatePrompt(
  cfg: AppConfig,
  p: Project,
  items: GenItem[],
  opts: { budget: number; kind: 'pages' | 'cover' },
): string {
  const refs = p.references.map((r) => ({
    refId: r.id,
    file: path.join('refs', r.file),
    everygenAssetId: r.everygenAssetId ?? null,
  }));
  const hints = cfg.capabilities?.raw ? `\nAccount information gathered earlier (may help):\n${JSON.stringify(cfg.capabilities.raw).slice(0, 3000)}` : '';
  return `${everygenRules(cfg)}
${hints}

Task: generate ${items.length} image(s) for the book "${p.book.title}" (${opts.kind === 'cover' ? 'FULL-COLOR cover art' : 'black and white line art coloring book pages'}).
Approved budget: at most ${cfg.maxCreditsPerImage} credits per image and ${opts.budget} credits in total.
Model: ${cfg.imageModel || 'choose the image model with the best results for ' + (opts.kind === 'cover' ? 'full-color illustration with typography' : 'clean black and white line art')}; use the same model for every image in the batch.

Style reference images (files in the current directory; use Read if you need to see them):
${refs.length ? JSON.stringify(refs, null, 2) : '(none)'}
- If a reference already has an everygenAssetId, pass it as a reference in the generation.
- If it does not, try importing it with everygen_import_file (if the tool accepts that kind of input). If that is not possible, generate without it.
${opts.kind === 'pages' ? '- References are for STYLE ONLY; each page has its own subject.' : ''}

Items (use the given "ratio" or the closest one the model supports):
${JSON.stringify(items, null, 2)}

For each item: prepare_creation → if cost <= limit, generate_image → follow it with get_task until it finishes.
You may start several generations before following them. If an item fails, retry once and then record the error.

At the end, reply ONLY with a \`\`\`json block:
{
  "results": [{ "key": "item id", "status": "done" | "error", "url": "https://...", "credits": <number>, "model": "id", "taskId": "...", "error": "reason if it failed, in ${uiLanguageName()}" }],
  "referenceAssets": [{ "refId": "...", "assetId": "..." }],
  "creditsRemaining": <number or null>
}`;
}

export function suggestBookPrompt(input: {
  audience: string;
  style: string;
  trim: string;
  pages: number;
  hint?: string;
  ageRange?: string;
  existing: { name: string; theme: string; title: string }[];
  avoid: string[];
  today: string;
}): string {
  const existing = input.existing.map((e) => `- ${e.name} | theme: ${e.theme} | title: ${e.title}`).join('\n') || '(none)';
  const style = getStyle(input.style);
  const kw = style.titleKeyword;
  return `You are an expert in coloring book niches that sell on amazon.com (USA).
Suggest ONE NEW coloring book idea.

The chosen STYLE defines the niche: the idea must be what buyers of that style look for on Amazon.
- Style: ${style.label}${style.prompt ? ` (${style.prompt})` : ''}
- What sells in this style: ${style.niche}
- Audience: ${AUDIENCE_EN[input.audience] ?? input.audience}${input.ageRange ? ` (ages ${input.ageRange})` : ''}
- Format: ${input.trim}", ~${input.pages} drawings
${input.hint ? `- User request (top priority): ${input.hint}\n` : ''}
Date (today is ${input.today}): an EVERGREEN theme is the default. Use a US holiday only if the user's request mentions it,
or if it is a very strong angle for the style, with the date 1–3 months ahead. Do not force a holiday into every idea.

Books the user ALREADY HAS (do not repeat a theme, angle or similar title, and VARY the subject: if they are almost all
of the same kind, for example cute animals, steer away from that):
${existing}
${input.avoid.length ? `Suggestions already rejected in this session (do not repeat them or make variations of them):\n${input.avoid.map((a) => `- ${a}`).join('\n')}\n` : ''}
Rules:
- Do NOT use "cute", "baby", "little", baby animals or cute animals by default. Only when the style and audience call for it
  (e.g. Bold & Easy for toddlers) or the user asked for it.
- One clear main subject and one specific angle. Do not mix 3 ideas into one theme
  (bad: "baby animals decorating Earth Day garden mandalas with recycling patterns").
- The theme describes what appears on the pages, in language that works as an image prompt.
- Title with the keyword buyers type into search, at or near the start${kw ? ` (for this style, use "${kw}" in the title)` : ''}, plus "Coloring Book".
  Good examples of the shape: "Ocean Mandalas Coloring Book", "Cozy Bakery Coloring Book", "Classic Cars Coloring Book".

${IP_RULES}

Reply ONLY with a \`\`\`json block:
{
  "theme": "theme in ENGLISH, specific and focused, 5-14 words",
  "name": "title in ENGLISH, short and clean, WITHOUT age or audience",
  "subtitle": "subtitle in ENGLISH for Amazon: benefits + audience + age (if not adults) + number of drawings (e.g. 'Relaxing Floral and Geometric Patterns for Stress Relief | 30 Single-Sided Pages'). Title + subtitle < 200 characters.",
  "why": "1 sentence in ${uiLanguageName()}: why this niche can sell for this style and audience"
}`;
}

/** Variations for generating style REFERENCE images (References tab). `label` is translated with t() at use time. */
export const REFERENCE_SHOTS: { label: string; prompt: (theme: string) => string }[] = [
  { label: 'character sheet', prompt: (t) => `Character model sheet for a coloring book about ${t}: the main original character(s) shown in 3 or 4 different poses side by side on a plain white background, to define their look` },
  { label: 'full scene', prompt: (t) => `A typical full-page coloring scene for a book about ${t}, with a main subject and a simple setting` },
  { label: 'simple page', prompt: (t) => `A very simple coloring page for a book about ${t}: one big subject in the center with minimal background` },
  { label: 'setting', prompt: (t) => `Environment study for a coloring book about ${t}: the typical setting with a few props and no main character` },
  { label: 'detailed page', prompt: (t) => `A busier, more detailed coloring page for a book about ${t}, with several elements and decorative details` },
];

export function referencePrompt(p: Project, index: number): { label: string; prompt: string } {
  const shot = REFERENCE_SHOTS[index % REFERENCE_SHOTS.length];
  const theme = p.book.theme || p.book.title || 'cute original characters';
  return { label: t(shot.label), prompt: `${composeImagePrompt(p, { prompt: shot.prompt(theme) })} This image is a style reference for the whole book.` };
}

export function hasInteriorArt(p: Project) {
  return p.pages.some((pg) => pg.image && (pg.status === 'done' || pg.status === 'approved'));
}

/** Claude looks at the finished drawings (and the cover art, if any) and fills in the Cover tab. */
export function coverAutoPrompt(p: Project, files: string[], coverFile: string | null, pageCount: number): string {
  const captions = p.pages.slice(0, 40).map((pg) => pg.caption || pg.prompt.slice(0, 70)).join('; ');
  return `You are an art director for covers of coloring books sold on amazon.com (USA).
Read (with the Read tool) the interior drawings below, which are in the current directory:
${files.map((f) => `- ${f}`).join('\n') || '- (no finished drawings yet: use the theme and the subjects)'}
${coverFile ? `And the current cover art (full color): ${coverFile}. Choose the back cover colors to match it.` : 'There is no cover art yet: choose a cheerful palette that matches the theme.'}

Book:
- Title: ${p.book.title}
- Subtitle: ${p.book.subtitle || '(none)'}
- Theme: ${p.book.theme}
- Audience: ${AUDIENCE_EN[p.book.audience] ?? p.book.audience}${p.book.ageRange ? `, ages ${p.book.ageRange}` : ''}
- ${drawingCount(p)} drawings to color (${pageCount} interior pages in total), ${getTrim(p.book.trim).label}, single-sided printing
- Page subjects: ${captions || '(not planned)'}
${p.listing.description ? `- Listing description (tone reference): ${p.listing.description.replace(/<[^>]+>/g, ' ').slice(0, 900)}` : ''}

Fill in the cover:
1. "prompt": prompt in ENGLISH for the FRONT ART (full color), describing only the scene: the SAME characters that appear in the drawings (species, clothes, accessories, cute look), 3 to 5 of them featured, a setting from the theme, a centered composition that reads well as a thumbnail. Do not ask for text, title, age or line art style (the app adds typography and rules later). 1 paragraph, up to 90 words.
2. "backText": back cover text in ENGLISH, plain text (no HTML, no emoji): 1 hook sentence, a blank line, 3 to 4 short benefits starting with "• " (one per line), a blank line and 1 closing sentence inviting the reader to color. At most 75 words (it must fit above the barcode). If you mention a quantity, use EXACTLY ${drawingCount(p)} drawings (never the total interior page count). Do not use "best seller", "free", "Amazon" or brand names.
3. Hex colors (#RRGGBB) that match the art:
   - "backColor": background of the back cover and spine, a light/pastel or vivid color from the cover palette;
   - "textColor": text color with GOOD contrast on backColor (dark on a light background, white on a dark background);
   - "badgeColor": color of the age badge (the badge text is white; use a saturated color dark enough to stand out against the art).
4. "notes": 1 sentence in ${uiLanguageName()} explaining the choices.

${IP_RULES}

Reply ONLY with a \`\`\`json block in this format:
{ "prompt": "...", "backText": "...", "backColor": "#...", "textColor": "#...", "badgeColor": "#...", "notes": "..." }`;
}

/** Rewrites the description (prompt) of ONE page: a new scene or a change requested by the author. */
export function rewritePagePrompt(p: Project, page: Page, change: string): string {
  const others = p.pages.filter((x) => x.id !== page.id).map((x) => `- ${x.caption ? `[${x.caption}] ` : ''}${x.prompt.slice(0, 140)}`).join('\n');
  const style = getStyle(p.book.style);
  return `You are an editor of best-selling coloring books on Amazon KDP.
${change ? `Adjust this page's description following the author's request: "${change}". Keep everything the request did not ask to change.` : 'Create a NEW scene for this page, different from the current one and from the other pages of the book.'}

Book: ${p.book.title}
Theme: ${p.book.theme}
Audience: ${AUDIENCE_EN[p.book.audience] ?? p.book.audience}
Style: ${style.label} — ${style.prompt}
Current page: ${page.caption ? `[${page.caption}] ` : ''}${page.prompt}
Other pages of the book (do not repeat subject or composition):
${others || '(none)'}

${IP_RULES}

Rules: prompt in ENGLISH, 1-2 sentences, descriptive and visual, one clear scene in the same universe as the book, no colors (it is line art) and no text requested in the image. "caption" is a short caption in ENGLISH (2-4 words).

Reply ONLY with a \`\`\`json block: { "prompt": "...", "caption": "..." }`;
}
