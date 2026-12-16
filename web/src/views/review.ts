import type { Project, Summary } from '../api';

// ------------------------------------------------------------------ itens da revisão
// Cada item guarda a "assinatura" do conteúdo no momento em que foi marcado.
// Se o conteúdo mudar depois, a marca cai sozinha ("mudou desde a revisão").

export interface ReviewItem {
  id: string;
  title: string;
  hint: string;
  sig: string;
  /** Ainda não dá para revisar (ex.: PDF não gerado / desatualizado). */
  blocked?: string;
}

function hash(v: unknown) {
  let h = 5381;
  for (const ch of JSON.stringify(v)) h = ((h << 5) + h + ch.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
}

export const latest = (p: Project, kind: 'interior' | 'cover') => p.exports.find((e) => e.kind === kind);

export function reviewItems(p: Project, s: Summary | null): ReviewItem[] {
  const b = p.book;
  const L = p.listing;
  const pdf = (kind: 'interior' | 'cover') => {
    const e = latest(p, kind);
    if (!e) return { sig: 'none', blocked: 'PDF ainda não gerado' };
    if (s && e.sig && e.sig !== s.pdfSig[kind]) return { sig: e.file + e.at, blocked: 'PDF desatualizado: o conteúdo mudou depois que ele foi gerado' };
    return { sig: e.file + e.at };
  };
  return [
    { id: 'title', title: 'Título, subtítulo e autor', hint: 'Ortografia, sem idade no título, autor/marca certo.', sig: hash([b.title, b.subtitle, b.author, b.ageRange]) },
    {
      id: 'pages',
      title: 'Desenhos, um por um',
      hint: 'Traço limpo, sem texto estranho, sem cinza, sem deformações, nada parecido com personagem famoso.',
      sig: hash(p.pages.map((x) => [x.id, x.image, x.caption])),
      blocked: !p.pages.some((x) => x.image) ? 'Nenhum desenho pronto' : undefined,
    },
    { id: 'interior', title: 'PDF do miolo', hint: 'Ordem das páginas, folha de rosto, copyright, versos em branco, nada cortado.', ...pdf('interior') },
    { id: 'cover', title: 'Capa completa (PDF)', hint: 'Título legível, selo de idade, nada importante nas bordas, contracapa e código de barras.', ...pdf('cover') },
    { id: 'listing', title: 'Anúncio', hint: 'Título/subtítulo, descrição, 7 palavras-chave, categorias, preço.', sig: hash(L), blocked: !L.description ? 'Anúncio ainda não criado' : undefined },
    { id: 'kdp', title: 'Configurações do KDP', hint: 'Trim, papel, sangria, nº de páginas e lombada batem com o PDF.', sig: hash([b.trim, b.bleed, b.paper, s?.pageCount, s?.spineIn]) },
    { id: 'rights', title: 'Direitos autorais e IA', hint: 'Nada de personagem/marca de terceiros; conteúdo de IA declarado.', sig: hash([s?.ip, b.theme]) },
  ];
}

export function reviewProgress(p: Project, s: Summary | null) {
  const items = reviewItems(p, s);
  const ok = items.filter((it) => !it.blocked && p.review?.[it.id]?.sig === it.sig).length;
  return { ok, total: items.length, done: ok === items.length };
}
