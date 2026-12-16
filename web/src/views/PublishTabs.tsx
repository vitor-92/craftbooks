import { useEffect, useState } from 'react';
import { api, fileUrl } from '../api';
import { go } from '../appState';
import { FilePick, Icon, TextField, useAction, useToast, usd, inch } from '../components/ui';
import { IpBanner, SummaryCard } from './ProjectView';
import { reviewProgress } from './review';
import { useProject } from './projectState';

// ------------------------------------------------------------------ Capa
export function CoverTab() {
  const { p, set, patch, summary, startJob, jobs } = useProject();
  const { run } = useAction();
  const [full, setFull] = useState('');
  const c = p.cover;
  const [thenGenerate, setThenGenerate] = useState(!c.image);
  const filling = jobs.some((j) => j.kind === 'cover-auto' && (j.status === 'running' || j.status === 'queued'));
  const lastFill = jobs.find((j) => j.kind === 'cover-auto' && j.status === 'done')?.result as { notes?: string } | undefined;
  const ready = p.pages.filter((x) => x.image && (x.status === 'approved' || x.status === 'done')).length;
  const generating = c.status === 'queued' || c.status === 'generating' || jobs.some((j) => j.kind === 'generate-cover' && j.status === 'running');
  useEffect(() => void api.coverPrompt(p.id).then((r) => setFull(r.prompt)), [p.id, c.prompt, c.overlayTitle, c.ageBadge, p.book.ageRange, p.book.title, p.book.subtitle]);

  const H = 320;
  const s = summary;
  const scale = s ? H / s.cover.h : 1;
  const trimW = s?.trim.w ?? 8.5;
  const back = (trimW + 0.125) * scale;
  const spine = (s?.spineIn ?? 0.1) * scale;
  const samples = p.pages.filter((x) => x.image && (x.status === 'approved' || x.status === 'done')).slice(0, 3);

  return (
    <div className="grid2" style={{ gridTemplateColumns: '1.25fr 1fr', alignItems: 'start' }}>
      <div className="stack">
        <div className="cover-wrap">
          <div className="cover-prev" style={{ height: H }}>
            <div className="back" style={{ width: back, background: c.backColor, color: c.textColor }}>
              <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
                {samples.map((x) => (
                  <img key={x.id} src={fileUrl(p.id, x.image!, 160)} style={{ width: `${100 / 3}%`, background: '#fff', border: `1px solid ${c.textColor}` }} alt="" />
                ))}
              </div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{c.backText || stripHtml(p.listing.description) || 'Texto da contracapa…'}</div>
              <div className="barcode" style={{ width: 2 * scale, height: 1.2 * scale }}>
                código de barras (KDP)
              </div>
            </div>
            <div className="spine" style={{ width: Math.max(spine, 2), background: c.backColor }} title={`Lombada ${s?.spineIn.toFixed(3)}"`} />
            <div className="front" style={{ width: back }}>
              {c.image ? <img src={fileUrl(p.id, c.image, 900)} alt="" /> : <div className="empty-front">capa sem arte</div>}
              {(c.overlayTitle || !c.image) && <div className="title-ovl">{p.book.title}</div>}
              {c.ageBadge && p.book.ageRange && (
                <div className="age-badge" style={{ background: c.badgeColor, width: 1.24 * scale, height: 1.24 * scale, right: 0.4 * scale, top: (0.4 + 0.125) * scale }}>
                  <small>AGES</small>
                  <b>{p.book.ageRange}</b>
                </div>
              )}
            </div>
          </div>
          <div className="hint" style={{ marginTop: 10 }}>
            Contracapa · lombada {s ? inch(s.spineIn) : ''} · capa — PDF final {s ? `${inch(s.cover.w)} × ${inch(s.cover.h, 2)}` : ''} com sangria de 0,125"
          </div>
        </div>
        {(() => {
          const cur = c.versions.find((v) => v.file === c.image);
          return cur && cur.raw && !cur.safe ? (
            <div className="card row between" style={{ borderColor: 'var(--sun)', gap: 12 }}>
              <div>
                <b style={{ color: 'var(--sun)' }}>⚠ Esta arte vai de borda a borda</b>
                <div className="hint">O título ou personagens podem ser cortados no refile do KDP. Ajuste para caber na área segura (a borda vira um prolongamento desfocado da arte).</div>
              </div>
              <button className="btn primary sm" style={{ flexShrink: 0 }} onClick={() => run(() => api.coverRefit(p.id).then(set), 'Capa ajustada à área segura')}>
                Ajustar à área segura
              </button>
            </div>
          ) : null;
        })()}
        {c.versions.length > 0 && (
          <div className="card">
            <h3>Versões da arte</h3>
            <div className="thumbs" style={{ marginTop: 10 }}>
              {c.versions.map((v) => (
                <button key={v.file} className={v.file === c.image ? 'on' : ''} onClick={() => api.coverVersion(p.id, v.file).then(set)}>
                  <img src={fileUrl(p.id, v.file, 200)} alt="" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="stack">
        <div className="card stack autofill">
          <div className="row between" style={{ alignItems: 'flex-start', gap: 12 }}>
            <div>
              <h3>Preencher tudo com IA</h3>
              <div className="sub" style={{ margin: 0 }}>
                O Claude olha {ready ? `${Math.min(ready, 6)} dos ${ready} desenhos prontos` : 'o tema (ainda sem desenhos prontos)'}
                {c.image ? ', a arte atual' : ''} e as infos do livro, e preenche o prompt da capa, o texto da contracapa e as cores (fundo, texto e selo).
              </div>
            </div>
            <button className="btn magic" style={{ flexShrink: 0 }} disabled={filling || generating} onClick={() => startJob('cover-auto', { thenGenerate }, thenGenerate ? 'Claude preenchendo a capa; depois o Codex gera a arte…' : 'Claude preenchendo a capa…')}>
              <Icon name="sparkle" /> {filling ? 'Preenchendo…' : 'Preencher capa'}
            </button>
          </div>
          <label className="check">
            <input type="checkbox" checked={thenGenerate} onChange={(e) => setThenGenerate(e.target.checked)} />
            <span>Gerar a arte da capa em seguida{c.image ? ' (cria uma nova versão)' : ''}</span>
          </label>
          {lastFill?.notes && <div className="hint" style={{ color: 'var(--teal)' }}>💡 {lastFill.notes}</div>}
        </div>
        <div className="card stack">
          <div>
            <h3>Arte da capa (colorida)</h3>
            <div className="sub">A capa é o que vende: personagens grandes, cores fortes, legível em miniatura.</div>
          </div>
          <TextField label="Prompt da capa" multiline rows={4} value={c.prompt} onSave={(v) => patch({ cover: { prompt: v } })} placeholder="ex.: a cheerful group of baby dinosaurs playing in a colorful jungle, crayons scattered around" />
          <label className="check">
            <input type="checkbox" checked={!c.overlayTitle} onChange={(e) => patch({ cover: { overlayTitle: !e.target.checked } })} />
            <span>
              A IA escreve o título na arte
              <div className="hint">Modelos como GPT Image escrevem bem. Desmarque para o app sobrepor o título numa faixa branca.</div>
            </span>
          </label>
          <div className="row" style={{ gap: 12, alignItems: 'center' }}>
            <label className="check" style={{ flex: 1 }}>
              <input type="checkbox" checked={!!c.ageBadge} onChange={(e) => patch({ cover: { ageBadge: e.target.checked } })} />
              <span>
                Selo de idade no canto da capa {p.book.ageRange ? `(“AGES ${p.book.ageRange}”)` : ''}
                <div className="hint">{p.book.ageRange ? 'A faixa etária fica fora do título. Edite a faixa na aba Livro.' : 'Defina a faixa etária na aba Livro para mostrar o selo.'}</div>
              </span>
            </label>
            {c.ageBadge && <input type="color" className="input" title="Cor do selo" style={{ width: 46, height: 34, padding: 3 }} value={c.badgeColor || '#FF5C8A'} onChange={(e) => patch({ cover: { badgeColor: e.target.value } })} />}
          </div>
          {full && <div className="mono" style={{ background: 'var(--rail)', padding: 10, borderRadius: 8, color: 'var(--text-2)', fontSize: 11 }}>{full}</div>}
          <div className="row">
            <button className="btn primary" disabled={generating} onClick={() => startJob('generate-cover', {}, 'Capa na fila')}>
              <Icon name="sparkle" /> {generating ? 'Gerando capa…' : c.image ? 'Gerar outra versão' : 'Gerar capa'}
            </button>
            <FilePick className="btn" accept="image/*" onFiles={([f]) => run(() => api.uploadCover(p.id, f).then(set), 'Capa enviada')}>
              <Icon name="upload" /> Enviar arte
            </FilePick>
          </div>
          {c.error && <div className="perr">{c.error}</div>}
        </div>
        <div className="card stack">
          <div>
            <h3>Contracapa e lombada</h3>
            <div className="sub">O app monta a contracapa com 3 amostras de páginas + texto, deixando livre a área do código de barras.</div>
          </div>
          <div className="grid2">
            <div className="field">
              <label>Cor de fundo</label>
              <input type="color" className="input" style={{ height: 38, padding: 3 }} value={c.backColor} onChange={(e) => patch({ cover: { backColor: e.target.value } })} />
            </div>
            <div className="field">
              <label>Cor do texto</label>
              <input type="color" className="input" style={{ height: 38, padding: 3 }} value={c.textColor} onChange={(e) => patch({ cover: { textColor: e.target.value } })} />
            </div>
          </div>
          <TextField label="Texto da contracapa (inglês)" multiline rows={5} value={c.backText} onSave={(v) => patch({ cover: { backText: v } })} placeholder="Vazio = usa a descrição do anúncio." />
          {s && s.pageCount < 80 && <div className="hint">Lombada sem texto: o KDP só aceita texto na lombada com 80+ páginas (hoje {s.pageCount}).</div>}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Anúncio
export function ListingTab() {
  const { p, patch, summary, startJob, jobs } = useProject();
  const toast = useToast();
  const L = p.listing;
  const running = jobs.some((j) => j.kind === 'listing' && (j.status === 'running' || j.status === 'queued'));
  const setL = (listing: any) => patch({ listing });
  const kw = [...L.keywords, ...Array(7).fill('')].slice(0, 7);
  const cats = [...L.categories, ...Array(3).fill('')].slice(0, 3);
  const titleLen = (L.title + L.subtitle).length;

  return (
    <div className="grid2" style={{ gridTemplateColumns: '1.4fr 1fr', alignItems: 'start' }}>
      <div className="stack">
        <IpBanner filter={(w) => w.includes('anúncio') || w === 'palavras-chave' || w === 'descrição' || w === 'título do livro'} />
        <div className="card stack">
          <div className="row between">
            <div>
              <h3>Anúncio na Amazon (amazon.com)</h3>
              <div className="sub" style={{ margin: 0 }}>Tudo em inglês. Use “copiar” para colar direto nos campos do KDP.</div>
            </div>
            <button className="btn magic" disabled={running} onClick={() => startJob('listing', {}, 'Claude escrevendo o anúncio…')}>
              <Icon name="sparkle" /> {running ? 'Escrevendo…' : L.description ? 'Reescrever com Claude' : 'Criar com Claude'}
            </button>
          </div>
          <TextField label="Título" copy value={L.title} onSave={(v) => setL({ title: v })} />
          <TextField label="Subtítulo" copy value={L.subtitle} onSave={(v) => setL({ subtitle: v })} hint={<span className={titleLen > 199 ? 'perr' : ''}>Título + subtítulo: {titleLen}/200 caracteres</span>} />
          <div className="row">
            <button
              className="btn xs"
              onClick={() => {
                patch({ book: { title: L.title, subtitle: L.subtitle } });
                toast('Título/subtítulo aplicados ao livro (capa e folha de rosto)');
              }}
            >
              usar este título no livro
            </button>
          </div>
          <TextField label="Descrição (HTML simples)" copy multiline rows={10} max={4000} value={L.description} onSave={(v) => setL({ description: v })} />
          {L.description && (
            <details>
              <summary className="hint" style={{ cursor: 'pointer' }}>pré-visualizar descrição</summary>
              <div className="md" style={{ fontSize: 13, background: 'var(--surface)', padding: 12, borderRadius: 8, marginTop: 8 }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(L.description) }} />
            </details>
          )}
        </div>
        <div className="card stack">
          <div className="row between">
            <h3>7 palavras-chave</h3>
            <button
              className="btn xs ghost"
              onClick={() => {
                navigator.clipboard.writeText(kw.filter(Boolean).join('\n'));
                toast('Palavras-chave copiadas');
              }}
            >
              <Icon name="copy" /> copiar todas
            </button>
          </div>
          <div className="grid2">
            {kw.map((k, i) => (
              <TextField key={i} max={50} value={k} onSave={(v) => setL({ keywords: kw.map((x, j) => (j === i ? v : x)) })} placeholder={`palavra-chave ${i + 1}`} />
            ))}
          </div>
          <h3 style={{ marginTop: 8 }}>Categorias (até 3)</h3>
          {cats.map((c, i) => (
            <TextField key={i} copy value={c} onSave={(v) => setL({ categories: cats.map((x, j) => (j === i ? v : x)) })} placeholder="Books › Children's Books › Activities, Crafts & Games › Coloring Books" />
          ))}
        </div>
      </div>
      <div className="stack">
        <div className="card stack">
          <h3>Preço & idade</h3>
          <div className="grid2">
            <div className="field">
              <label>Preço de lista (US$)</label>
              <input className="input" type="number" step={0.01} min={0} defaultValue={L.price} key={L.price} onBlur={(e) => setL({ price: Number(e.target.value) })} />
            </div>
            <TextField label="Faixa etária" value={L.readingAge} onSave={(v) => setL({ readingAge: v })} placeholder="4 - 8 years" />
          </div>
          {summary && (
            <div className="hint">
              Impressão {usd(summary.royalty.cost)} · royalty 60% ≈ <b style={{ color: summary.royalty.amazon > 0 ? 'var(--leaf)' : 'var(--pink)' }}>{usd(summary.royalty.amazon)}</b> por venda · mínimo {usd(summary.royalty.minPrice)}
            </div>
          )}
        </div>
        {L.notes && (
          <div className="card">
            <h3>Notas do Claude</h3>
            <div className="muted" style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>{L.notes}</div>
          </div>
        )}
        {summary && <SummaryCard s={summary} />}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Exportar
const CHECKLIST: { id: string; text: string; doc?: string }[] = [
  { id: 'kdp-details', text: 'KDP › Detalhes: idioma English, título/subtítulo, autor, descrição, palavras-chave, categorias', doc: '05-publicar-no-kdp' },
  { id: 'kdp-ai', text: 'KDP › Declarei conteúdo gerado por IA (imagens: sim)', doc: '05-publicar-no-kdp' },
  { id: 'kdp-isbn', text: 'KDP › Conteúdo: ISBN gratuito do KDP atribuído' },
  { id: 'kdp-print', text: 'KDP › Tinta preta, papel branco, trim correto, sem sangria (bleed) se exportado sem, capa fosca (matte)' },
  { id: 'kdp-upload', text: 'Enviei o PDF do miolo e o PDF da capa; o Previewer não mostrou erros' },
  { id: 'kdp-price', text: 'KDP › Preço definido (amazon.com) e territórios: todos (pode vender só nos EUA sem restringir)', doc: '07-precos-e-royalties' },
  { id: 'proof', text: 'Pedi uma cópia de prova (proof copy) antes de divulgar' },
  { id: 'published', text: 'Publicado! (aprovação leva até 72h)' },
];

export function ExportTab() {
  const { p, set, summary, reload } = useProject();
  const { run, busy } = useAction();
  const s = summary;
  const rv = reviewProgress(p, s);
  const exp = async (kind: 'interior' | 'cover') => {
    const r = await run(() => api.exportPdf(p.id, kind), kind === 'interior' ? 'PDF do miolo gerado' : 'PDF da capa gerado');
    if (r) {
      reload();
      window.open(fileUrl(p.id, r.file), '_blank');
    }
  };
  return (
    <div className="grid2" style={{ gridTemplateColumns: '1.3fr 1fr', alignItems: 'start' }}>
      <div className="stack">
        <div className="card">
          <h3>Pré-checagem KDP</h3>
          <div className="sub">Corrija os itens vermelhos antes de enviar.</div>
          <ul className="issues">
            <li className={rv.done ? 'ok' : 'warn'}>
              <span className="dot" />
              <span>
                Revisão: {rv.ok}/{rv.total} itens revisados.{' '}
                {!rv.done && (
                  <a href={`#/b/${p.id}/revisao`} onClick={(e) => (e.preventDefault(), go(`b/${p.id}/revisao`))}>
                    Abrir revisão →
                  </a>
                )}
              </span>
            </li>
            {s?.issues.map((i, k) => (
              <li key={k} className={i.level}>
                <span className="dot" />
                {i.text}
              </li>
            ))}
          </ul>
        </div>
        <div className="card stack">
          <div>
            <h3>Gerar arquivos</h3>
            <div className="sub">Entram só páginas aprovadas ou prontas, na ordem da aba Páginas.</div>
          </div>
          <div className="row">
            <button className="btn primary" disabled={busy} onClick={() => exp('interior')}>
              <Icon name="file" /> PDF do miolo (interior)
            </button>
            <button className="btn primary" disabled={busy} onClick={() => exp('cover')}>
              <Icon name="file" /> PDF da capa (cover)
            </button>
          </div>
          {p.exports.length > 0 && (
            <ul className="issues">
              {p.exports.map((e) => (
                <li key={e.file} className="ok">
                  <span className="dot" />
                  <div style={{ flex: 1 }}>
                    <div className="row between">
                      <span>
                        <b>{e.kind === 'interior' ? 'Miolo' : 'Capa'}</b> · <span className="mono">{e.file.replace('exports/', '')}</span>
                      </span>
                      <span className="row" style={{ gap: 4 }}>
                        <a className="btn xs" href={fileUrl(p.id, e.file)} target="_blank" rel="noreferrer">
                          <Icon name="eye" />
                        </a>
                        <a className="btn xs" href={`${fileUrl(p.id, e.file)}?download=1`}>
                          <Icon name="download" />
                        </a>
                      </span>
                    </div>
                    <div className="hint">
                      {new Date(e.at).toLocaleString('pt-BR')} · {e.pageCount} páginas
                    </div>
                    {e.warnings?.map((w, i) => (
                      <div key={i} className="hint" style={{ color: 'var(--sun)' }}>
                        ⚠ {w}
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card">
          <h3>Checklist de publicação</h3>
          <div className="sub">
            Passo a passo completo no <a href="#/docs/05-publicar-no-kdp">guia</a>.
          </div>
          <div className="stack" style={{ gap: 4 }}>
            <label className="check" onClick={(e) => (e.preventDefault(), go(`b/${p.id}/revisao`))} style={{ cursor: 'pointer' }}>
              <input type="checkbox" readOnly checked={rv.done} />
              <span>
                Revisão completa no app ({rv.ok}/{rv.total}){' '}
                <a href={`#/b/${p.id}/revisao`}>{rv.done ? '(ver)' : '(revisar)'}</a>
              </span>
            </label>
            {CHECKLIST.map((c) => (
              <label key={c.id} className="check">
                <input type="checkbox" checked={!!p.checklist[c.id]} onChange={(e) => api.patchProject(p.id, { checklist: { [c.id]: e.target.checked } }).then(set)} />
                <span>
                  {c.text}
                  {c.doc && (
                    <>
                      {' '}
                      <a href={`#/docs/${c.doc}`} onClick={(e) => (e.preventDefault(), go(`docs/${c.doc}`))}>
                        (como?)
                      </a>
                    </>
                  )}
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="stack">
        {s && (
          <div className="card">
            <h3>O que selecionar no KDP</h3>
            <div className="sub">Na tela “Paperback Content”.</div>
            <table className="md" style={{ width: '100%', fontSize: 12.5 }}>
              <tbody>
                <KV k="Ink and paper" v={`Black & white interior with ${p.book.paper} paper`} />
                <KV k="Trim size" v={`${s.trim.w} x ${s.trim.h} in`} />
                <KV k="Bleed settings" v={p.book.bleed ? 'Bleed (PDF only)' : 'No Bleed'} />
                <KV k="Paperback cover finish" v="Matte (recomendado p/ colorir)" />
                <KV k="Páginas do PDF" v={String(s.pageCount)} />
                <KV k="Lombada" v={inch(s.spineIn, 4)} />
                <KV k="AI-generated content" v="Yes — images (ver guia)" />
              </tbody>
            </table>
          </div>
        )}
        {s && <SummaryCard s={s} />}
      </div>
    </div>
  );
}

export function KV({ k, v }: { k: string; v: string }) {
  return (
    <tr>
      <td style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{k}</td>
      <td style={{ color: 'var(--text)', fontWeight: 700 }}>{v}</td>
    </tr>
  );
}

export function stripHtml(s: string) {
  return (s || '').replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim();
}
/** Só as tags que o KDP aceita. */
export function sanitizeHtml(html: string) {
  return html.replace(/<(?!\/?(b|i|u|br|p|ul|ol|li|h4|h5|h6)\b)[^>]*>/gi, '').replace(/\son\w+="[^"]*"/gi, '');
}
