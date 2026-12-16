import path from 'node:path';
import { COLORING_BASE, getStyle, AUDIENCE_LABEL, AUDIENCE_EN } from './styles.js';
import { getTrim, pageAspect } from './kdp.js';
import type { AppConfig, Page, Project } from './types.js';
import { IP_IMAGE_EN, IP_RULES_PT } from './ip-safety.js';

/** Junta frases sem pontuação duplicada. */
const sentences = (parts: string[]) =>
  parts
    .map((x) => x.trim().replace(/[.\s]+$/, ''))
    .filter(Boolean)
    .join('. ') + '.';

/** Prompt final enviado ao modelo de imagem para uma página. */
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
  return sentences([
    base.replace(/,?\s*(with )?no (text|letters|words)[^.,]*/gi, ''),
    'vibrant full color, professional coloring book cover, high contrast, eye-catching at thumbnail size on Amazon',
    // as notas de estilo descrevem line art P&B (fundo branco, sem sombra): não servem para a capa colorida
    hasInteriorArt(p)
      ? 'The characters must look like the ones in the interior coloring pages (same species, proportions and cute design), but rendered as a polished full-color illustration with soft shading and a rich colorful background'
      : '',
    text,
    badge,
    IP_IMAGE_EN,
    'Composition with a generous safe margin: the title text and every character must sit well inside the image, at least 8% away from every edge; only background (sky, clouds, pattern) may touch the edges',
  ]);
}

// ---------------------------------------------------------------------------
// Prompts para o Claude (texto)

export function analyzeRefsPrompt(p: Project): string {
  const files = p.references.map((r) => `- refs/${r.file}${r.note ? ` (nota do usuário: ${r.note})` : ''}`).join('\n');
  return `Você é diretor de arte de livros de colorir para a Amazon KDP.
Leia (com a ferramenta Read) as imagens de referência abaixo, que estão no diretório atual:
${files}

Tema do livro: ${p.book.theme || '(não informado)'}
Público: ${AUDIENCE_LABEL[p.book.audience]}

Descreva o ESTILO VISUAL em comum (espessura do traço, nível de detalhe, proporções dos personagens, tipo de fundo, composição)
de forma que um modelo de imagem consiga reproduzir esse estilo em line art preto e branco para colorir.
Descreva apenas o estilo de forma genérica: nunca nomeie nem descreva traços identificáveis de personagens/marcas presentes nas referências.
Se alguma referência mostrar personagem, logo ou marca de terceiros, aponte em "warnings".

${IP_RULES_PT}

Responda SOMENTE com um bloco \`\`\`json no formato:
{
  "styleNotes": "descrição em INGLÊS, 1-3 frases, focada em instruções de estilo para prompt de imagem",
  "suggestedPreset": "um de: bold-easy | kids-cartoon | cute-cozy | detailed-adult | mandala | realistic | anime | custom",
  "subjects": ["ideias de assuntos vistos nas referências, em português"],
  "warnings": ["alertas, ex.: personagem de marca registrada identificado"]
}`;
}

export function planPagesPrompt(p: Project, count: number, hint = ''): string {
  const existing = p.pages.map((pg) => `- ${pg.caption ? `[${pg.caption}] ` : ''}${pg.prompt}`).join('\n');
  const style = getStyle(p.book.style);
  return `Você é editor de livros de colorir best-sellers na Amazon KDP.
Planeje ${count} páginas NOVAS para um livro de colorir.

Título: ${p.book.title}
Tema: ${p.book.theme}
Público: ${AUDIENCE_LABEL[p.book.audience]}
Estilo: ${style.label} — ${style.prompt}
${p.book.styleNotes ? `Notas de estilo das referências: ${p.book.styleNotes}` : ''}
${existing ? `Páginas que já existem (NÃO repita assunto nem composição; as novas devem parecer do MESMO livro, mesmo universo e mesmo tom):\n${existing}` : ''}
${hint ? `Direcionamento do autor para estas páginas: ${hint}` : ''}

${IP_RULES_PT}

Regras das páginas:
- Cada página = UMA cena/assunto claro e diferente, com variedade (poses, cenários, atividades), mantendo o tema coeso.
- Prompts em INGLÊS, descritivos e visuais, 1-2 frases, sem mencionar cores (é line art) e sem pedir texto na imagem.
- "caption" é uma legenda curta e opcional em INGLÊS (ex.: "Happy Dinosaur"); pode ser "".

Responda SOMENTE com um bloco \`\`\`json:
{
  "pages": [{ "prompt": "...", "caption": "..." }],
  "coverPrompt": "prompt em inglês descrevendo SÓ a cena da ARTE COLORIDA da capa (personagens, cenário, composição chamativa). Não mencione texto, título ou letras: isso é tratado à parte."
}`;
}

export function listingPrompt(p: Project, pageCount: number, price: { min: number; suggested: number }): string {
  const subjects = p.pages.slice(0, 40).map((pg) => pg.caption || pg.prompt.slice(0, 80)).join('; ');
  return `Você é especialista em SEO da Amazon KDP para livros de colorir. O livro é vendido SOMENTE na amazon.com (EUA):
todo o conteúdo do anúncio (título, subtítulo, descrição, palavras-chave) deve estar em INGLÊS americano, pensando no comprador dos EUA.
Só o campo "notes" é em português.
Crie o anúncio do livro.

Título provisório: ${p.book.title}
Subtítulo provisório: ${p.book.subtitle}
Tema: ${p.book.theme}
Público: ${AUDIENCE_LABEL[p.book.audience]}
Formato: ${getTrim(p.book.trim).label}, ${p.pages.length} desenhos, ${pageCount} páginas no total, impressão só de um lado (verso em branco).
Assuntos das páginas: ${subjects}
Preço mínimo pelo custo de impressão: US$ ${price.min.toFixed(2)}

${IP_RULES_PT}

Regras da Amazon a respeitar:
- Título + subtítulo somados < 200 caracteres.
- TÍTULO curto e limpo, SEM idade/público (nada de "for Kids Ages 4-8" no título). A faixa etária${p.book.ageRange ? ` (${p.book.ageRange})` : ''} vai no SUBTÍTULO (ex.: "...for Kids Ages ${p.book.ageRange || '4-8'}") e no campo readingAge.
- Palavras-chave e título sem marcas registradas, mesmo as "genéricas" (ex.: use "tangle patterns", nunca "Zentangle").
- Descrição: até 4000 caracteres, pode usar só estas tags HTML: <b> <i> <u> <br> <p> <ul> <ol> <li> <h4> <h5> <h6>.
- 7 palavras-chave (cada uma até 50 caracteres), frases que compradores realmente buscam, sem repetir palavras do título.
- Até 3 categorias (caminhos de navegação da loja, ex.: "Books › Children's Books › Activities, Crafts & Games › Coloring Books").

Responda SOMENTE com um bloco \`\`\`json:
{
  "title": "...", "subtitle": "...",
  "description": "<p>...</p>",
  "keywords": ["", "", "", "", "", "", ""],
  "categories": ["", "", ""],
  "readingAge": "ex.: 4 - 8 years",
  "price": ${price.suggested},
  "notes": "dicas rápidas em português: posicionamento, público, ideias de série"
}`;
}

// ---------------------------------------------------------------------------
// Prompts para o Claude como agente da EveryGen (MCP)

function everygenRules(cfg: AppConfig) {
  return `Você controla a EveryGen AI pelas ferramentas MCP do servidor "${cfg.everygenServer}" (nomes começam com "everygen_").
Este processo roda dentro de um aplicativo local; NÃO há ninguém para responder perguntas durante a execução.
O usuário JÁ APROVOU no aplicativo o gasto descrito abaixo: não peça confirmação, mas também não ultrapasse o orçamento.

Fluxo da EveryGen:
1. "everygen_get_capabilities" lista modelos, proporções (ratios) e limites de referência. Use-a para descobrir os parâmetros exatos.
2. "everygen_prepare_creation" gera um orçamento (quote) em créditos, válido por 10 minutos.
3. "everygen_generate_image" inicia a geração a partir do quote aprovado.
4. "everygen_get_task" consulta o status; repita até concluir (se precisar esperar, use o comando Bash "sleep 10").
Os resultados vêm como URLs de mídia. Não baixe arquivos: apenas devolva as URLs.`;
}

export function accountPrompt(cfg: AppConfig): string {
  return `${everygenRules(cfg)}

Tarefa: levantar informações da conta, SEM gerar nada e sem gastar créditos.
1. Chame everygen_get_account.
2. Chame everygen_get_capabilities.
3. Faça UM orçamento (everygen_prepare_creation) de UMA imagem 3:4 ("black and white coloring page line art of a cute cat")
   usando o modelo de imagem mais indicado para line art preto e branco${cfg.imageModel ? ` (preferência do usuário: ${cfg.imageModel})` : ''}.
   NÃO chame everygen_generate_image.

Responda SOMENTE com um bloco \`\`\`json:
{
  "credits": <número de créditos disponíveis ou null>,
  "plan": "nome do plano ou null",
  "imageModels": [{ "id": "id exato", "name": "nome", "ratios": ["1:1","3:4"], "maxReferences": 8, "notes": "" }],
  "recommendedModel": "id do melhor modelo para line art",
  "creditsPerImage": <créditos do orçamento de 1 imagem>,
  "paramHints": "como passar modelo, ratio e imagens de referência nas ferramentas (nomes exatos dos campos)",
  "importFileHint": "o que everygen_import_file aceita (url? base64? caminho?)"
}`;
}

export interface GenItem {
  key: string; // id da página (ou "cover")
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
  const hints = cfg.capabilities?.raw ? `\nInformações já levantadas da conta (podem ajudar):\n${JSON.stringify(cfg.capabilities.raw).slice(0, 3000)}` : '';
  return `${everygenRules(cfg)}
${hints}

Tarefa: gerar ${items.length} imagem(ns) para o livro "${p.book.title}" (${opts.kind === 'cover' ? 'arte COLORIDA de capa' : 'páginas de livro de colorir em line art preto e branco'}).
Orçamento aprovado: no máximo ${cfg.maxCreditsPerImage} créditos por imagem e ${opts.budget} créditos no total.
Modelo: ${cfg.imageModel || 'escolha o modelo de imagem com melhor resultado para ' + (opts.kind === 'cover' ? 'ilustração colorida com tipografia' : 'line art preto e branco limpo')}; use o mesmo modelo para todas as imagens do lote.

Imagens de referência de estilo (arquivos no diretório atual; use Read se precisar vê-las):
${refs.length ? JSON.stringify(refs, null, 2) : '(nenhuma)'}
- Se uma referência já tem everygenAssetId, passe-o como referência na geração.
- Se não tem, tente importá-la com everygen_import_file (se a ferramenta aceitar esse tipo de entrada). Se não for possível, gere sem ela.
${opts.kind === 'pages' ? '- Referências servem SÓ para estilo; cada página tem seu próprio assunto.' : ''}

Itens (use o "ratio" indicado ou o mais próximo suportado pelo modelo):
${JSON.stringify(items, null, 2)}

Para cada item: prepare_creation → se custo <= limite, generate_image → acompanhe com get_task até terminar.
Você pode iniciar várias gerações antes de acompanhar. Se um item falhar, tente mais 1 vez e depois registre o erro.

Ao final, responda SOMENTE com um bloco \`\`\`json:
{
  "results": [{ "key": "id do item", "status": "done" | "error", "url": "https://...", "credits": <número>, "model": "id", "taskId": "...", "error": "motivo se falhou" }],
  "referenceAssets": [{ "refId": "...", "assetId": "..." }],
  "creditsRemaining": <número ou null>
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
  const existing = input.existing.map((e) => `- ${e.name} | tema: ${e.theme} | título: ${e.title}`).join('\n') || '(nenhum)';
  return `Você é especialista em nichos de livros de colorir que vendem na amazon.com (EUA).
Sugira UMA ideia NOVA de livro de colorir.

Contexto:
- Público: ${AUDIENCE_LABEL[input.audience] ?? input.audience}${input.ageRange ? ` (idade ${input.ageRange})` : ''}
- Estilo do traço: ${getStyle(input.style).label}
- Formato: ${input.trim}", ~${input.pages} desenhos
- Hoje é ${input.today}. Pode ser um tema perene OU sazonal dos EUA cuja data esteja 1–3 meses à frente (tempo de produzir e indexar).
${input.hint ? `- Pedido do usuário: ${input.hint}` : ''}

Livros que o usuário JÁ TEM (não repita tema, ângulo nem título parecido):
${existing}
${input.avoid.length ? `Sugestões já recusadas nesta sessão (não repita):\n${input.avoid.map((a) => `- ${a}`).join('\n')}` : ''}

Busque um ângulo específico (público + tema + gancho), não um tema genérico. Ex.: "baby farm animals doing cozy chores" em vez de "animals".

${IP_RULES_PT}

Responda SOMENTE com um bloco \`\`\`json:
{
  "theme": "tema em INGLÊS, específico, 5-12 palavras",
  "name": "título em INGLÊS, curto e limpo, SEM idade nem público (ex.: 'Cozy Farm Animals Coloring Book')",
  "subtitle": "subtítulo em INGLÊS para a Amazon: benefícios + público + idade + nº de desenhos (ex.: 'Cute and Easy Designs of Baby Animals Doing Chores for Kids Ages 4-8 | 30 Single-Sided Pages'). Título + subtítulo < 200 caracteres.",
  "why": "1 frase em português: por que esse nicho pode vender"
}`;
}

/** Variações para gerar imagens de REFERÊNCIA de estilo (aba Referências). */
export const REFERENCE_SHOTS: { label: string; prompt: (theme: string) => string }[] = [
  { label: 'folha de personagem', prompt: (t) => `Character model sheet for a coloring book about ${t}: the main original character(s) shown in 3 or 4 different poses side by side on a plain white background, to define their look` },
  { label: 'cena completa', prompt: (t) => `A typical full-page coloring scene for a book about ${t}, with a main subject and a simple setting` },
  { label: 'página simples', prompt: (t) => `A very simple coloring page for a book about ${t}: one big subject in the center with minimal background` },
  { label: 'cenário', prompt: (t) => `Environment study for a coloring book about ${t}: the typical setting with a few props and no main character` },
  { label: 'página detalhada', prompt: (t) => `A busier, more detailed coloring page for a book about ${t}, with several elements and decorative details` },
];

export function referencePrompt(p: Project, index: number): { label: string; prompt: string } {
  const shot = REFERENCE_SHOTS[index % REFERENCE_SHOTS.length];
  const theme = p.book.theme || p.book.title || 'cute original characters';
  return { label: shot.label, prompt: `${composeImagePrompt(p, { prompt: shot.prompt(theme) })} This image is a style reference for the whole book.` };
}

export function hasInteriorArt(p: Project) {
  return p.pages.some((pg) => pg.image && (pg.status === 'done' || pg.status === 'approved'));
}

/** Claude olha os desenhos prontos (e a arte da capa, se houver) e preenche a aba Capa. */
export function coverAutoPrompt(p: Project, files: string[], coverFile: string | null, pageCount: number): string {
  const captions = p.pages.slice(0, 40).map((pg) => pg.caption || pg.prompt.slice(0, 70)).join('; ');
  return `Você é diretor de arte de capas de livros de colorir vendidos na amazon.com (EUA).
Leia (com a ferramenta Read) os desenhos do miolo abaixo, que estão no diretório atual:
${files.map((f) => `- ${f}`).join('\n') || '- (nenhum desenho pronto ainda: use o tema e os assuntos)'}
${coverFile ? `E a arte atual da capa (colorida): ${coverFile}. Escolha as cores da contracapa para combinar com ela.` : 'Ainda não há arte de capa: escolha uma paleta alegre que combine com o tema.'}

Livro:
- Título: ${p.book.title}
- Subtítulo: ${p.book.subtitle || '(sem)'}
- Tema: ${p.book.theme}
- Público: ${AUDIENCE_LABEL[p.book.audience]}${p.book.ageRange ? `, idade ${p.book.ageRange}` : ''}
- ${p.pages.length} desenhos, ${pageCount} páginas, ${getTrim(p.book.trim).label}, impressão de um lado só
- Assuntos das páginas: ${captions || '(não planejados)'}
${p.listing.description ? `- Descrição do anúncio (referência de tom): ${p.listing.description.replace(/<[^>]+>/g, ' ').slice(0, 900)}` : ''}

Preencha a capa:
1. "prompt": prompt em INGLÊS para a ARTE DA FRENTE (colorida), descrevendo só a cena: os MESMOS personagens que aparecem nos desenhos (espécie, roupas, acessórios, jeito fofo), 3 a 5 deles em destaque, cenário do tema, composição centralizada e legível em miniatura. Não peça texto, título, idade nem estilo line art (o app adiciona tipografia e regras depois). 1 parágrafo, até 90 palavras.
2. "backText": texto da contracapa em INGLÊS, texto puro (sem HTML, sem emoji): 1 frase-gancho, uma linha em branco, 3 a 4 benefícios curtos começando com "• " (um por linha), uma linha em branco e 1 frase final convidando a colorir. No máximo 75 palavras (precisa caber acima do código de barras). Não use "best seller", "free", "Amazon" nem nomes de marcas.
3. Cores em hex (#RRGGBB) para combinar com a arte:
   - "backColor": fundo da contracapa e lombada, uma cor clara/pastel ou viva da paleta da capa;
   - "textColor": cor do texto com BOM contraste sobre backColor (escuro sobre fundo claro, branco sobre fundo escuro);
   - "badgeColor": cor do selo de idade (o texto do selo é branco; use uma cor saturada e escura o bastante, que destaque sobre a arte).
4. "notes": 1 frase em português explicando as escolhas.

${IP_RULES_PT}

Responda SOMENTE com um bloco \`\`\`json no formato:
{ "prompt": "...", "backText": "...", "backColor": "#...", "textColor": "#...", "badgeColor": "#...", "notes": "..." }`;
}

/** Reescreve a descrição (prompt) de UMA página: cena nova ou ajuste pedido pelo autor. */
export function rewritePagePrompt(p: Project, page: Page, change: string): string {
  const others = p.pages.filter((x) => x.id !== page.id).map((x) => `- ${x.caption ? `[${x.caption}] ` : ''}${x.prompt.slice(0, 140)}`).join('\n');
  const style = getStyle(p.book.style);
  return `Você é editor de livros de colorir best-sellers na Amazon KDP.
${change ? `Ajuste a descrição desta página seguindo o pedido do autor: "${change}". Mantenha o que não foi pedido para mudar.` : 'Crie uma NOVA cena para esta página, diferente da atual e das outras páginas do livro.'}

Livro: ${p.book.title}
Tema: ${p.book.theme}
Público: ${AUDIENCE_LABEL[p.book.audience]}
Estilo: ${style.label} — ${style.prompt}
Página atual: ${page.caption ? `[${page.caption}] ` : ''}${page.prompt}
Outras páginas do livro (não repita assunto nem composição):
${others || '(nenhuma)'}

${IP_RULES_PT}

Regras: prompt em INGLÊS, 1-2 frases, descritivo e visual, uma cena clara no mesmo universo do livro, sem cores (é line art) e sem pedir texto na imagem. "caption" é uma legenda curta em INGLÊS (2-4 palavras).

Responda SOMENTE com um bloco \`\`\`json: { "prompt": "...", "caption": "..." }`;
}
