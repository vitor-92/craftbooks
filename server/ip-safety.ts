// Segurança de propriedade intelectual (copyright, marcas, direito de imagem).
//
// Base (pesquisa dez/2026):
// - KDP Content Guidelines / IP FAQ: o publicador responde por violação de copyright, marca, direito
//   de imagem; vale também para conteúdo gerado/assistido por IA. Metadados não podem citar marcas
//   de terceiros sem autorização.
// - "Domínio público" não libera marca: Pooh (1926) e Mickey de "Steamboat Willie" (1928) estão em
//   domínio público só na versão original; as marcas da Disney continuam válidas.
// - Rudolph, Frosty e Grinch seguem protegidos por copyright e/ou marca.
// - "Zentangle" é marca registrada (Zentangle, Inc.); não usar em título/palavra-chave.
// - Relatos de contas KDP de colorir encerradas por marca em títulos/subtítulos.
// Isto NÃO é aconselhamento jurídico; é uma camada de prevenção.

/** Regras injetadas nos prompts do Claude (planejamento, anúncio, sugestões, análise de referências). */
export const IP_RULES_PT = `REGRAS OBRIGATÓRIAS DE PROPRIEDADE INTELECTUAL (o livro será vendido na Amazon KDP; violar = livro removido e conta encerrada):
1. Tudo deve ser ORIGINAL e genérico. Proibido: personagens, mascotes, marcas, logos, produtos, nomes ou bordões de terceiros
   (ex.: Disney/Pixar, Marvel/DC, Star Wars, Pokémon, Nintendo, Sanrio/Hello Kitty, Bluey, Peppa Pig, Paw Patrol, Cocomelon,
   Minecraft, Roblox, Fortnite, Barbie, LEGO, Labubu, Squishmallows, Harry Potter, Dr. Seuss/Grinch, Snoopy, Sonic etc.).
2. Nada de "no estilo de", "inspirado em", fan art, paródia ou "lookalike" de personagem conhecido — nem descrever um personagem
   famoso sem citar o nome (ex.: "rato com shorts vermelhos e luvas brancas", "urso amarelo de camiseta vermelha").
3. "Domínio público" NÃO é seguro: Winnie-the-Pooh, Mickey "Steamboat Willie", Peter Rabbit etc. continuam com MARCAS ativas. Evite.
4. Natal/feriados: use só figuras genéricas (Santa Claus, reindeer, snowman, elves, gingerbread). Proibido: Rudolph, Frosty,
   Grinch, Elf on the Shelf, personagens de filmes/especiais.
5. Sem pessoas reais (celebridades, influenciadores, políticos, atletas), sem times/ligas esportivas, sem marcas de carros
   (Ferrari, Jeep, VW…), sem prédios/obras com direitos de imagem, sem obras de artistas vivos.
6. Sem marcas de produtos em textos e palavras-chave: Crayola, Sharpie, Prismacolor, Copic, "Zentangle" (marca registrada:
   use "tangle patterns" / "doodle patterns"), "Kindle", "Amazon".
7. Metadados honestos: sem "best seller", "#1", "free", preços, promoções, nomes de outros autores ou promessas falsas.
8. Na dúvida, troque por uma alternativa claramente original.`;

/** Reforço curto para o prompt de imagem (vai para o gerador). */
export const IP_IMAGE_EN =
  'All characters and designs are 100% original; must not resemble any existing copyrighted or trademarked character, mascot, brand, logo or real person';

// ---------------------------------------------------------------------------
// Varredura de termos de risco (texto do livro, prompts e anúncio)

interface Term {
  re: RegExp;
  label: string;
  kind: 'personagem/franquia' | 'marca' | 'metadado proibido';
}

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
    'personagem/franquia',
  ),
  ...T(
    [
      'crayola', 'sharpie', 'prismacolor', 'copic', 'faber-castell', 'zentangle', 'lego', 'play-doh', 'nfl', 'nba', 'mlb',
      'nhl', 'fifa', 'ferrari', 'lamborghini', 'porsche', 'jeep', 'volkswagen', 'harley-davidson', 'coca-cola', "mcdonald's", 'starbucks', 'nike',
      'adidas', 'taylor swift', 'barney', 'netflix', 'youtube', 'tiktok',
    ],
    'marca',
  ),
  ...T(['best seller', 'bestseller', 'best-seller', '#1', 'number one', 'free', 'on sale', 'discount', 'cheap', 'kindle', 'amazon'], 'metadado proibido'),
];

export interface IpHit {
  term: string;
  kind: Term['kind'];
  where: string;
  /** error = personagem/marca de terceiro; warn = regra de metadados do KDP */
  level: 'error' | 'warn';
}

/** Procura termos de risco. `metadata` = título/subtítulo/palavras-chave (onde "free", "#1" etc. também valem). */
export function scanText(text: string, where: string, opts: { metadata?: boolean } = {}): IpHit[] {
  if (!text) return [];
  const hits: IpHit[] = [];
  for (const t of TERMS) {
    if (t.kind === 'metadado proibido' && !opts.metadata) continue;
    if (t.re.test(text)) hits.push({ term: t.label, kind: t.kind, where, level: t.kind === 'metadado proibido' ? 'warn' : 'error' });
  }
  return hits;
}

/** Varre o projeto inteiro e devolve os achados (sem repetir termo+lugar). */
export function scanProject(p: {
  book: { title: string; subtitle: string; theme: string; styleNotes: string };
  pages: { prompt: string; caption?: string }[];
  cover: { prompt: string; backText: string };
  listing: { title: string; subtitle: string; description: string; keywords: string[] };
}): IpHit[] {
  const hits = [
    ...scanText(`${p.book.title} ${p.book.subtitle}`, 'título do livro', { metadata: true }),
    ...scanText(p.book.theme, 'tema'),
    ...scanText(p.book.styleNotes, 'notas de estilo'),
    ...scanText(`${p.listing.title} ${p.listing.subtitle}`, 'título/subtítulo do anúncio', { metadata: true }),
    ...scanText(p.listing.keywords.join(' | '), 'palavras-chave', { metadata: true }),
    ...scanText(p.listing.description, 'descrição'),
    ...scanText(`${p.cover.prompt} ${p.cover.backText}`, 'capa'),
    ...p.pages.flatMap((pg, i) => scanText(`${pg.prompt} ${pg.caption ?? ''}`, `página ${i + 1}`)),
  ];
  const seen = new Set<string>();
  return hits.filter((h) => !seen.has(h.term + h.where) && seen.add(h.term + h.where));
}
