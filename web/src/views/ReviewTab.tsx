import { useState, type ReactNode } from 'react';
import { api, fileUrl } from '../api';
import { latest, reviewItems, type ReviewItem } from './review';
import { go } from '../appState';
import { Icon, inch, usd, useAction } from '../components/ui';
import { useProject } from './projectState';
import { KV, sanitizeHtml } from './PublishTabs';

// ------------------------------------------------------------------ aba
export function ReviewTab() {
  const { p, summary: s, patch, reload } = useProject();
  const { run, busy } = useAction();
  const items = reviewItems(p, s);
  const state = (it: ReviewItem) => {
    const r = p.review?.[it.id];
    if (it.blocked) return 'blocked';
    if (!r) return 'todo';
    return r.sig === it.sig ? 'ok' : 'stale';
  };
  const ok = items.filter((it) => state(it) === 'ok').length;

  const mark = (it: ReviewItem, on: boolean) => {
    patch({ review: { [it.id]: on ? { sig: it.sig } : null } });
    if (on) {
      // pula para o próximo item pendente
      const next = items.find((x) => x.id !== it.id && state(x) !== 'ok');
      if (next) setTimeout(() => document.getElementById(`rv-${next.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    }
  };
  const genPdfs = () =>
    run(async () => {
      await api.exportPdf(p.id, 'interior');
      await api.exportPdf(p.id, 'cover');
      reload();
    }, 'PDFs gerados para revisão');

  return (
    <div className="review">
      <aside className="review-nav card">
        <h3>Revisão</h3>
        <div className="sub">Confira cada parte e marque. Se algo mudar depois, a marca cai sozinha.</div>
        <div className="progress">
          <div style={{ width: `${(ok / items.length) * 100}%` }} />
        </div>
        <div className="hint" style={{ marginBottom: 8 }}>
          {ok}/{items.length} revisados{ok === items.length ? ' · tudo pronto para exportar 🎉' : ''}
        </div>
        {items.map((it, i) => {
          const st = state(it);
          return (
            <button key={it.id} className={`rv-link ${st}`} onClick={() => document.getElementById(`rv-${it.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              <span className="rv-dot">{st === 'ok' ? <Icon name="check" /> : i + 1}</span>
              <span>
                {it.title}
                {st === 'stale' && <small>mudou desde a revisão</small>}
                {st === 'blocked' && <small>{it.blocked}</small>}
              </span>
            </button>
          );
        })}
        <button className="btn sm" style={{ marginTop: 10, width: '100%' }} disabled={busy} onClick={genPdfs}>
          <Icon name="file" /> {busy ? 'Gerando PDFs…' : 'Gerar PDFs de novo'}
        </button>
        {ok === items.length && (
          <button className="btn primary sm" style={{ marginTop: 6, width: '100%' }} onClick={() => go(`b/${p.id}/exportar`)}>
            Ir para Exportar →
          </button>
        )}
      </aside>

      <div className="stack">
        {items.map((it, i) => (
          <Section key={it.id} n={i + 1} it={it} st={state(it)} onMark={(on) => mark(it, on)} reviewedAt={p.review?.[it.id]?.at}>
            {it.id === 'title' && <TitleReview />}
            {it.id === 'pages' && <PagesReview />}
            {(it.id === 'interior' || it.id === 'cover') && <PdfReview kind={it.id} blocked={it.blocked} onGenerate={genPdfs} busy={busy} />}
            {it.id === 'listing' && <ListingReview />}
            {it.id === 'kdp' && <KdpReview />}
            {it.id === 'rights' && <RightsReview />}
          </Section>
        ))}
      </div>
    </div>
  );
}

function Section(props: { n: number; it: ReviewItem; st: string; reviewedAt?: string; onMark: (on: boolean) => void; children: ReactNode }) {
  const { n, it, st, reviewedAt, onMark, children } = props;
  return (
    <div id={`rv-${it.id}`} className={`card rv-section ${st}`}>
      <div className="row between" style={{ alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
        <div>
          <h3>
            {n}. {it.title}
          </h3>
          <div className="sub" style={{ margin: 0 }}>
            {it.hint}
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          {st === 'ok' ? (
            <button className="btn sm rv-done" onClick={() => onMark(false)} title="Clique para desmarcar">
              <Icon name="check" /> Revisado
            </button>
          ) : (
            <button className="btn sm primary" disabled={st === 'blocked'} onClick={() => onMark(true)}>
              <Icon name="check" /> {st === 'stale' ? 'Revisar de novo' : 'Marcar como revisado'}
            </button>
          )}
          <div className="hint" style={{ marginTop: 4 }}>
            {st === 'ok' && reviewedAt && `em ${new Date(reviewedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`}
            {st === 'stale' && <span style={{ color: 'var(--sun)' }}>mudou desde a revisão</span>}
            {st === 'blocked' && <span style={{ color: 'var(--sun)' }}>{it.blocked}</span>}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

const EditLink = ({ tab, label = 'editar' }: { tab: string; label?: string }) => {
  const { p } = useProject();
  return (
    <button className="btn xs ghost" onClick={() => go(`b/${p.id}/${tab}`)}>
      <Icon name="edit" /> {label}
    </button>
  );
};

function TitleReview() {
  const { p } = useProject();
  const b = p.book;
  const ageInTitle = /\bages?\s*\d/i.test(b.title) || /\bfor (kids|toddlers|adults|teens)\b/i.test(b.title);
  const len = (p.listing.title || b.title).length + (p.listing.subtitle || b.subtitle).length;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="rv-title">
        <div className="t">{b.title || <i>sem título</i>}</div>
        {b.subtitle && <div className="s">{b.subtitle}</div>}
        <div className="a">by {b.author || <span style={{ color: 'var(--pink)' }}>autor não definido</span>}</div>
      </div>
      <ul className="issues">
        <li className={ageInTitle ? 'error' : 'ok'}>
          <span className="dot" /> {ageInTitle ? 'O título menciona idade/público: mova isso para o subtítulo.' : 'Título sem idade/público.'}
        </li>
        <li className={b.ageRange ? 'ok' : 'warn'}>
          <span className="dot" /> {b.ageRange ? `Selo da capa: AGES ${b.ageRange}${p.cover.ageBadge ? '' : ' (selo desligado na aba Capa)'}` : 'Sem faixa etária definida.'}
        </li>
        <li className={len > 199 ? 'error' : 'ok'}>
          <span className="dot" /> Título + subtítulo: {len}/200 caracteres.
        </li>
        <li className={b.title === p.listing.title || !p.listing.title ? 'ok' : 'warn'}>
          <span className="dot" />
          {b.title === p.listing.title || !p.listing.title ? 'Título do livro igual ao do anúncio.' : `O anúncio usa outro título: “${p.listing.title}”. No KDP o título deve bater com a capa.`}
        </li>
      </ul>
      <div>
        <EditLink tab="livro" />
      </div>
    </div>
  );
}

function PagesReview() {
  const { p, set } = useProject();
  const pages = p.pages.filter((x) => x.image);
  const approved = pages.filter((x) => x.status === 'approved').length;
  const toggle = (id: string, on: boolean) => api.bulkPages(p.id, on ? 'approve' : 'unapprove', [id]).then(set);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row between">
        <span className="hint">
          Clique no desenho para aprovar/desaprovar · {approved}/{pages.length} aprovados
        </span>
        <span className="row" style={{ gap: 6 }}>
          {approved < pages.length && (
            <button className="btn xs" onClick={() => api.bulkPages(p.id, 'approve', pages.map((x) => x.id)).then(set)}>
              Aprovar todos
            </button>
          )}
          <EditLink tab="paginas" label="refazer/editar páginas" />
        </span>
      </div>
      <div className="rv-pages">
        {pages.map((pg) => {
          const n = p.pages.indexOf(pg) + 1;
          const on = pg.status === 'approved';
          return (
            <div key={pg.id} className={`rv-page ${on ? 'on' : ''}`}>
              <button className="img" onClick={() => toggle(pg.id, !on)} title={on ? 'Aprovado: clique para desaprovar' : 'Clique para aprovar'}>
                <img src={fileUrl(p.id, pg.image!, 420)} alt="" loading="lazy" />
                <span className="badge">{on ? <Icon name="check" /> : n}</span>
              </button>
              <div className="cap">
                <span>
                  {n}. {pg.caption || <i style={{ color: 'var(--muted)' }}>sem legenda</i>}
                </span>
                <a href={fileUrl(p.id, pg.image!)} target="_blank" rel="noreferrer" title="Ver em tamanho real">
                  <Icon name="eye" />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PdfReview({ kind, blocked, onGenerate, busy }: { kind: 'interior' | 'cover'; blocked?: string; onGenerate: () => void; busy: boolean }) {
  const { p } = useProject();
  const e = latest(p, kind);
  return (
    <div className="stack" style={{ gap: 10 }}>
      {blocked && (
        <div className="row between rv-warn">
          <span>⚠ {blocked}.</span>
          <button className="btn sm primary" disabled={busy} onClick={onGenerate}>
            <Icon name="file" /> {busy ? 'Gerando…' : 'Gerar PDFs'}
          </button>
        </div>
      )}
      {e && (
        <>
          <iframe className={`rv-pdf ${kind}`} src={`${fileUrl(p.id, e.file)}?v=${encodeURIComponent(e.at)}#view=${kind === 'cover' ? 'Fit' : 'FitH'}`} title={kind} />
          <div className="row between">
            <span className="hint">
              <span className="mono">{e.file.replace('exports/', '')}</span> · {e.pageCount} páginas · gerado {new Date(e.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
            </span>
            <a className="btn xs" href={fileUrl(p.id, e.file)} target="_blank" rel="noreferrer">
              <Icon name="eye" /> abrir em nova aba
            </a>
          </div>
          {e.warnings?.map((w, i) => (
            <div key={i} className="hint" style={{ color: 'var(--sun)' }}>
              ⚠ {w}
            </div>
          ))}
        </>
      )}
      <div>
        <EditLink tab={kind === 'cover' ? 'capa' : 'livro'} label={kind === 'cover' ? 'editar capa' : 'páginas extras do miolo'} />
      </div>
    </div>
  );
}

function ListingReview() {
  const { p, summary: s } = useProject();
  const L = p.listing;
  if (!L.description) return <EditLink tab="anuncio" label="criar o anúncio" />;
  const kw = L.keywords.filter(Boolean);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="rv-title">
        <div className="t">{L.title}</div>
        {L.subtitle && <div className="s">{L.subtitle}</div>}
      </div>
      <div className="md rv-desc" dangerouslySetInnerHTML={{ __html: sanitizeHtml(L.description) }} />
      <div>
        <div className="k-label">Palavras-chave ({kw.length}/7)</div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {kw.map((k) => (
            <span key={k} className="chip">
              {k}
            </span>
          ))}
        </div>
      </div>
      <div>
        <div className="k-label">Categorias ({L.categories.filter(Boolean).length}/3)</div>
        {L.categories.filter(Boolean).map((c) => (
          <div key={c} className="hint">
            {c}
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 18 }}>
        <span>
          <span className="k-label">Preço</span> <b>{usd(L.price || 0)}</b>
          {s && <span className="hint"> · royalty {usd(s.royalty.amazon)} · sugerido {usd(s.suggested.price)}</span>}
        </span>
        <span>
          <span className="k-label">Idade (reading age)</span> <b>{L.readingAge || p.book.ageRange || '—'}</b>
        </span>
      </div>
      <div>
        <EditLink tab="anuncio" />
      </div>
    </div>
  );
}

function KdpReview() {
  const { p, summary: s } = useProject();
  if (!s) return null;
  const issues = s.issues.filter((i) => i.level !== 'ok' && !/Propriedade intelectual|Metadado/.test(i.text));
  return (
    <div className="grid2" style={{ alignItems: 'start' }}>
      <table className="md" style={{ width: '100%', fontSize: 12.5 }}>
        <tbody>
          <KV k="Ink and paper" v={`Black & white interior with ${p.book.paper} paper`} />
          <KV k="Trim size" v={`${s.trim.w} x ${s.trim.h} in`} />
          <KV k="Bleed settings" v={p.book.bleed ? 'Bleed (PDF only)' : 'No Bleed'} />
          <KV k="Cover finish" v="Matte" />
          <KV k="Páginas do PDF" v={String(s.pageCount)} />
          <KV k="Lombada" v={inch(s.spineIn, 4)} />
          <KV k="Capa (PDF)" v={`${inch(s.cover.w)} × ${inch(s.cover.h, 2)}`} />
        </tbody>
      </table>
      <ul className="issues" style={{ margin: 0 }}>
        {issues.length ? (
          issues.map((i, k) => (
            <li key={k} className={i.level}>
              <span className="dot" /> {i.text}
            </li>
          ))
        ) : (
          <li className="ok">
            <span className="dot" /> Nenhum alerta da pré-checagem.
          </li>
        )}
      </ul>
    </div>
  );
}

function RightsReview() {
  const { summary: s } = useProject();
  const [open, setOpen] = useState(false);
  const hits = s?.ip ?? [];
  return (
    <div className="stack" style={{ gap: 10 }}>
      <ul className="issues" style={{ margin: 0 }}>
        {hits.length ? (
          hits.map((h, i) => (
            <li key={i} className={h.level}>
              <span className="dot" /> “{h.term}” em {h.where} ({h.kind})
            </li>
          ))
        ) : (
          <li className="ok">
            <span className="dot" /> Nenhum termo de marca/personagem protegido nos textos e prompts.
          </li>
        )}
        <li className="warn">
          <span className="dot" /> A varredura só lê textos: olhe os desenhos e a capa procurando personagens, logos ou marcas conhecidas.
        </li>
        <li className="warn">
          <span className="dot" /> No KDP, declare “AI-generated content: Yes” para as imagens (texto: conforme o caso).
        </li>
      </ul>
      <div>
        <button className="btn xs ghost" onClick={() => setOpen(!open)}>
          {open ? 'esconder' : 'o que conferir?'}
        </button>{' '}
        <a className="btn xs ghost" href="#/docs/08-regras-direitos-e-ia">
          guia de direitos e IA
        </a>
      </div>
      {open && (
        <ul className="hint" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Nenhum personagem parecido com Disney, Pixar, Pokémon, Bluey, Peppa, Sanrio, Marvel etc.</li>
          <li>Nenhum logo, marca de produto, time ou carro reconhecível.</li>
          <li>Título, subtítulo e palavras-chave sem marcas nem nomes de personagens.</li>
          <li>Sem “best seller”, “free”, “Amazon” ou promessas no anúncio.</li>
        </ul>
      )}
    </div>
  );
}
