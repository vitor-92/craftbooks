// Intellectual property safety (copyright, trademarks, right of publicity).
//
// Background (research, Dec 2026):
// - KDP Content Guidelines / IP FAQ: the publisher is liable for copyright, trademark and publicity-right
//   infringement; this also applies to AI-generated/assisted content. Metadata may not mention third-party
//   brands without permission.
// - "Public domain" does not clear trademarks: Pooh (1926) and Mickey from "Steamboat Willie" (1928) are
//   public domain only in their original versions; Disney's trademarks remain valid.
// - Rudolph, Frosty and the Grinch are still protected by copyright and/or trademark.
// - "Zentangle" is a registered trademark (Zentangle, Inc.); never use it in titles/keywords.
// - There are reports of coloring-book KDP accounts terminated over trademarks in titles/subtitles.
// This is NOT legal advice; it is a prevention layer.
import { t } from './i18n.js';

/** Rules injected into Claude prompts (planning, listing, suggestions, reference analysis). */
export const IP_RULES = `MANDATORY INTELLECTUAL PROPERTY RULES (the book will be sold on Amazon KDP; a violation = book removed and account terminated):
1. Everything must be ORIGINAL and generic. Forbidden: third-party characters, mascots, brands, logos, products, names or catchphrases
   (e.g. Disney/Pixar, Marvel/DC, Star Wars, Pokémon, Nintendo, Sanrio/Hello Kitty, Bluey, Peppa Pig, Paw Patrol, Cocomelon,
   Minecraft, Roblox, Fortnite, Barbie, LEGO, Labubu, Squishmallows, Harry Potter, Dr. Seuss/Grinch, Snoopy, Sonic etc.).
2. No "in the style of", "inspired by", fan art, parody or "lookalike" of a known character, and no describing a famous
   character without naming it (e.g. "mouse with red shorts and white gloves", "yellow bear in a red t-shirt").
3. "Public domain" is NOT safe: Winnie-the-Pooh, Mickey "Steamboat Willie", Peter Rabbit etc. still have active TRADEMARKS. Avoid them.
4. Christmas/holidays: only generic figures (Santa Claus, reindeer, snowman, elves, gingerbread). Forbidden: Rudolph, Frosty,
   Grinch, Elf on the Shelf, characters from movies/TV specials.
5. No real people (celebrities, influencers, politicians, athletes), no sports teams/leagues, no car brands
   (Ferrari, Jeep, VW…), no buildings/works with image rights, no works by living artists.
6. No product brands in text and keywords: Crayola, Sharpie, Prismacolor, Copic, "Zentangle" (registered trademark:
   use "tangle patterns" / "doodle patterns"), "Kindle", "Amazon".
7. Honest metadata: no "best seller", "#1", "free", prices, promotions, other authors' names or false promises.
8. When in doubt, swap it for a clearly original alternative.`;

/** Short reinforcement for the image prompt (sent to the image generator). */
export const IP_IMAGE_EN =
  'All characters and designs are 100% original; must not resemble any existing copyrighted or trademarked character, mascot, brand, logo or real person';

// ---------------------------------------------------------------------------
// Scan for risky terms (book text, prompts and listing)

type TermKind = 'character' | 'brand' | 'metadata';

interface Term {
  re: RegExp;
  label: string;
  kind: TermKind;
}

/** Translated name of a term kind, shown in the UI. */
const kindLabel = (k: TermKind) => (k === 'character' ? t('character/franchise') : k === 'brand' ? t('brand') : t('forbidden metadata'));

const T = (words: string[], kind: Term['kind']): Term[] =>
  words.map((w) => ({ re: new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s-]?')}([^a-z0-9]|$)`, 'i'), label: w, kind }));

const TERMS: Term[] = [
  ...T(
    [
      'disney', 'pixar', 'dreamworks', 'marvel', 'dc comics', 'star wars', 'pokemon', 'pokémon', 'pikachu', 'nintendo', 'super mario', 'zelda',
      'kirby', 'sonic the hedgehog', 'minecraft', 'roblox', 'fortnite', 'hello kitty', 'sanrio', 'kuromi', 'cinnamoroll', 'my melody',
      'pompompurin', 'bluey', 'peppa pig', 'paw patrol', 'cocomelon', 'baby shark', 'sesame street', 'elmo', 'barbie', 'bratz', 'polly pocket',
      'my little pony', 'care bears', 'smurf', 'smurfs', 'garfield', 'snoopy', 'charlie brown', 'spongebob', 'patrick star', 'mickey', 'minnie mouse',
      'donald duck', 'winnie the pooh', 'pooh bear', 'tigger', 'eeyore', 'elsa', 'olaf', 'lilo', 'moana', 'encanto', 'toy story', 'buzz lightyear',
      'harry potter', 'hogwarts', 'spider-man', 'spiderman', 'batman', 'superman', 'avengers', 'hulk', 'iron man', 'labubu', 'squishmallow',
      'squishmallows', 'rudolph', 'frosty the snowman', 'grinch', 'dr. seuss', 'dr seuss', 'cat in the hat', 'elf on the shelf', 'peter rabbit',
      'paddington', 'thomas the tank engine', 'curious george', 'dora the explorer', "gabby's dollhouse", 'kpop demon hunters', 'huntrix',
      'teenage mutant ninja turtles', 'ninja turtles', 'scooby-doo', 'scooby doo', 'tom and jerry', 'looney tunes', 'bugs bunny', 'shrek',
      'minions', 'despicable me', 'transformers', 'hot wheels', 'jurassic park', 'jurassic world', 'godzilla', 'sailor moon', 'naruto', 'dragon ball', 'demon slayer', 'studio ghibli', 'totoro', 'pusheen', 'stranger things', 'wednesday addams', 'addams family',
    ],
    'character',
  ),
  ...T(
    [
      'crayola', 'sharpie', 'prismacolor', 'copic', 'faber-castell', 'zentangle', 'lego', 'play-doh', 'nfl', 'nba', 'mlb',
      'nhl', 'fifa', 'ferrari', 'lamborghini', 'porsche', 'jeep', 'volkswagen', 'harley-davidson', 'coca-cola', "mcdonald's", 'starbucks', 'nike',
      'adidas', 'taylor swift', 'barney', 'netflix', 'youtube', 'tiktok',
    ],
    'brand',
  ),
  ...T(['best seller', 'bestseller', 'best-seller', '#1', 'number one', 'free', 'on sale', 'discount', 'cheap', 'kindle', 'amazon'], 'metadata'),
];

export interface IpHit {
  term: string;
  /** Translated kind label (character/franchise, brand, forbidden metadata). */
  kind: string;
  /** Translated place where the term was found (shown in the UI). */
  where: string;
  /** Stable, untranslated ID of the place (scanProject only), for filtering in code. */
  area?: 'book' | 'theme' | 'style' | 'listing' | 'keywords' | 'description' | 'cover' | 'page';
  /** error = third-party character/brand; warn = KDP metadata rule */
  level: 'error' | 'warn';
}

/** Looks for risky terms. `metadata` = title/subtitle/keywords (where "free", "#1" etc. also count). */
export function scanText(text: string, where: string, opts: { metadata?: boolean; area?: IpHit['area'] } = {}): IpHit[] {
  if (!text) return [];
  const hits: IpHit[] = [];
  for (const term of TERMS) {
    if (term.kind === 'metadata' && !opts.metadata) continue;
    if (term.re.test(text))
      hits.push({ term: term.label, kind: kindLabel(term.kind), where, ...(opts.area ? { area: opts.area } : {}), level: term.kind === 'metadata' ? 'warn' : 'error' });
  }
  return hits;
}

/** Scans the whole project and returns the findings (no repeated term+place). */
export function scanProject(p: {
  book: { title: string; subtitle: string; theme: string; styleNotes: string };
  pages: { prompt: string; caption?: string }[];
  cover: { prompt: string; backText: string };
  listing: { title: string; subtitle: string; description: string; keywords: string[] };
}): IpHit[] {
  const hits = [
    ...scanText(`${p.book.title} ${p.book.subtitle}`, t('book title'), { metadata: true, area: 'book' }),
    ...scanText(p.book.theme, t('theme'), { area: 'theme' }),
    ...scanText(p.book.styleNotes, t('style notes'), { area: 'style' }),
    ...scanText(`${p.listing.title} ${p.listing.subtitle}`, t('listing title/subtitle'), { metadata: true, area: 'listing' }),
    ...scanText(p.listing.keywords.join(' | '), t('listing keywords'), { metadata: true, area: 'keywords' }),
    ...scanText(p.listing.description, t('listing description'), { area: 'description' }),
    ...scanText(`${p.cover.prompt} ${p.cover.backText}`, t('cover'), { area: 'cover' }),
    ...p.pages.flatMap((pg, i) => scanText(`${pg.prompt} ${pg.caption ?? ''}`, t('page {n}', { n: i + 1 }), { area: 'page' })),
  ];
  const seen = new Set<string>();
  return hits.filter((h) => !seen.has(h.term + h.where) && seen.add(h.term + h.where));
}
