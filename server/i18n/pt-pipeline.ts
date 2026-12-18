// Portuguese for: server/prompts.ts, ip-safety.ts, claude.ts, codex.ts, styles.ts, categories.ts, kdp.ts, images.ts, pdf.ts
export const PT_SERVER_PIPELINE: Record<string, string> = {
  // styles.ts: STYLE_PRESETS[].label (translated in /api/meta)
  'Bold & Easy (thick lines)': 'Bold & Easy (traço grosso)',
  'Kids cartoon': 'Cartoon infantil',
  'Cozy / cute': 'Cozy / fofinho',
  'Detailed (adult)': 'Detalhado adulto',
  'Mandala / patterns': 'Mandala / padrões',
  'Realistic (line art)': 'Realista (line art)',
  'Anime / manga': 'Anime / mangá',
  'Custom (references only)': 'Personalizado (só referências)',

  // categories.ts: CATEGORIES[].label/short/description (translated in /api/meta)
  'Coloring books': 'Livros de colorir',
  Coloring: 'Colorir',
  'Black and white line art drawings, one per page with a blank back, ready for KDP.':
    'Desenhos em line art preto e branco, um por página com verso em branco, prontos para o KDP.',
  'Activity books': 'Livros de atividades',
  Activities: 'Atividades',
  'Mazes, dot-to-dot, word search, sudoku. (coming soon)': 'Labirintos, ligue-os-pontos, caça-palavras, sudoku. (em breve)',
  'Journals & planners': 'Diários & planners',
  Journals: 'Diários',
  'Low-content: journals, planners, notebooks with an illustrated cover. (coming soon)':
    'Low-content: diários, planners, cadernos com capa ilustrada. (em breve)',

  // kdp.ts: TRIM_SIZES[].label/note (translated in /api/meta)
  '8.5" × 11" (21.6 × 27.9 cm)': '8,5" × 11" (21,6 × 27,9 cm)',
  '8.5" × 8.5" (square)': '8,5" × 8,5" (quadrado)',
  '8" × 10" (20.3 × 25.4 cm)': '8" × 10" (20,3 × 25,4 cm)',
  '8.25" × 8.25" (square)': '8,25" × 8,25" (quadrado)',
  '7" × 10" (17.8 × 25.4 cm)': '7" × 10" (17,8 × 25,4 cm)',
  '6" × 9" (15.2 × 22.9 cm)': '6" × 9" (15,2 × 22,9 cm)',
  'Most common for coloring books': 'Mais comum para livros de colorir',
  'Good for kids': 'Bom para infantil',
  'Pocket / adult size': 'Formato bolso / adulto',

  // prompts.ts: REFERENCE_SHOTS[].label (translated in referencePrompt)
  'character sheet': 'folha de personagem',
  'full scene': 'cena completa',
  'simple page': 'página simples',
  setting: 'cenário',
  'detailed page': 'página detalhada',

  // ip-safety.ts: kinds and places of the risky-term scan
  'character/franchise': 'personagem/franquia',
  brand: 'marca',
  'forbidden metadata': 'metadado proibido',
  'book title': 'título do livro',
  theme: 'tema',
  'style notes': 'notas de estilo',
  'listing title/subtitle': 'título/subtítulo do anúncio',
  'listing keywords': 'palavras-chave',
  'listing description': 'descrição',
  cover: 'capa',
  'page {n}': 'página {n}',
  page: 'página',
  suggestion: 'sugestão',

  // claude.ts
  '⏱ timed out, stopping Claude': '⏱ tempo esgotado, encerrando Claude',
  '⚠ tool error: {msg}': '⚠ erro de ferramenta: {msg}',
  '▶ Claude started ({model})': '▶ Claude iniciado ({model})',
  'The MCP server "{name}" is not configured in Claude Code. Run: claude mcp add --scope user --transport http {name} https://everygen-ai.com/api/mcp':
    'O servidor MCP "{name}" não está configurado no Claude Code. Rode: claude mcp add --scope user --transport http {name} https://everygen-ai.com/api/mcp',
  'EveryGen needs a login: open a terminal, run "claude", type /mcp, choose "{name}" and click Authenticate.':
    'A EveryGen precisa de login: abra um terminal, rode "claude", digite /mcp, escolha "{name}" e clique em Authenticate.',
  'MCP "{name}" has status "{status}". Check it with "claude mcp list".': 'MCP "{name}" com status "{status}". Verifique com "claude mcp list".',
  'Could not run Claude Code ({cmd}): {msg}. Install it with "npm i -g @anthropic-ai/claude-code" or set the path in Settings.':
    'Não consegui executar o Claude Code ({cmd}): {msg}. Instale com "npm i -g @anthropic-ai/claude-code" ou ajuste o caminho em Config.',
  'Claude finished without a result (exit code {code}).': 'Claude terminou sem resultado (código {code}).',
  'Claude reply has no valid JSON: {text}': 'Resposta do Claude sem JSON válido: {text}',

  // codex.ts
  'Codex not found. Install the Codex app (OpenAI) and log in, or set the path to codex.exe in Settings.':
    'Codex não encontrado. Instale o app Codex (OpenAI) e faça login, ou informe o caminho do codex.exe em Config.',
  'no response': 'sem resposta',
  '{n} accounts': '{n} contas',
  main: 'principal',
  '⛔ account {account} hit its limit (back at {time})': '⛔ conta {account} atingiu o limite (volta {time})',
  'using {account}': 'usando {account}',
  'All Codex accounts ({n}) hit their usage limit. The first one is back at {time}.':
    'Todas as contas do Codex ({n}) atingiram o limite de uso. A primeira volta {time}.',
  'Codex did not generate an image.': 'Codex não gerou imagem.',
  '⏱ timed out, stopping Codex': '⏱ tempo esgotado, encerrando Codex',
  'Could not run Codex ({exe}): {msg}': 'Não consegui executar o Codex ({exe}): {msg}',
  cancelled: 'cancelado',
  'Account {account}: usage limit reached.': 'Conta {account}: limite de uso atingido.',
  'Log in to the Codex app.': 'Faça login no app Codex.',
  'Subscription usage limit reached; try again later.': 'Limite de uso da assinatura atingido; tente mais tarde.',
  'Reply: {text}.': 'Resposta: {text}.',
  'Codex did not generate an image (exit code {code}).': 'Codex não gerou imagem (código {code}).',

  // images.ts
  'download failed ({status}) {url}': 'download falhou ({status}) {url}',
  'downloaded file is empty/too small': 'arquivo baixado vazio/pequeno demais',

  // pdf.ts: export warnings
  'No approved/finished drawings: the PDF will only have extra pages.': 'Nenhum desenho aprovado/pronto — o PDF terá só páginas extras.',
  '{n} blank page(s) added to reach the KDP minimum of {min} pages.': '{n} página(s) em branco adicionadas para atingir o mínimo de {min} páginas do KDP.',
  'Image not found: {file}': 'Imagem não encontrada: {file}',
  'Page {n}: resolution {dpi} DPI (< {min}). Regenerate it or use a larger image.':
    'Página {n}: resolução {dpi} DPI (< {min}). Regenere ou use imagem maior.',
  'Cover has no art: generate or upload the cover image.': 'Capa sem arte — gere ou envie a imagem da capa.',
  'Spine without text: KDP only allows text with {min}+ pages (this book has {n}).':
    'Lombada sem texto: o KDP só permite texto com {min}+ páginas (este livro tem {n}).',
  'Back cover text was cut so it does not overlap the barcode area.': 'Texto da contracapa foi cortado para não invadir a área do código de barras.',
};
