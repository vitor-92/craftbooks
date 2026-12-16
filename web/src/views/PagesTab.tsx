import { useEffect, useState } from 'react';
import { api, fileUrl, type Page } from '../api';
import { useApp } from '../appState';
import { FilePick, Icon, Modal, StatusChip, useAction, useToast, usd } from '../components/ui';
import { IpBanner } from './ProjectView';
import { useProject } from './projectState';

export function PagesTab() {
  const { p, set, startJob } = useProject();
  const { meta } = useApp();
  const { run } = useAction();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [planning, setPlanning] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Page | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'review' | 'approved' | 'error'>('all');

  const busy = (pg: Page) => pg.status === 'queued' || pg.status === 'generating';
  const pending = p.pages.filter((x) => (x.status === 'draft' || x.status === 'error') && !x.image);
  const selected = p.pages.filter((x) => sel.has(x.id));
  const codex = meta?.provider === 'codex';
  const perImage = codex ? undefined : meta?.capabilities?.creditsPerImage;
  const visible = p.pages.filter((x) =>
    filter === 'all' ? true : filter === 'pending' ? !x.image && !busy(x) : filter === 'review' ? x.status === 'done' : filter === 'approved' ? x.status === 'approved' : x.status === 'error',
  );

  const toggle = (id: string) => {
    const s = new Set(sel);
    s.has(id) ? s.delete(id) : s.add(id);
    setSel(s);
  };
  const generate = (ids: string[]) => {
    if (!ids.length) return;
    const est = perImage ? ` (~${perImage * ids.length} créditos)` : '';
    if (ids.length > 3 && !confirm(`Gerar ${ids.length} página(s) ${codex ? 'no Codex' : 'na EveryGen'}${est}?`)) return;
    startJob('generate-pages', { pageIds: ids }, `${ids.length} página(s) na fila${est}`);
    setSel(new Set());
  };
  const move = (idx: number, dir: -1 | 1) => {
    const ids = p.pages.map((x) => x.id);
    const j = idx + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    run(() => api.bulkPages(p.id, 'reorder', ids).then(set));
  };

  return (
    <div>
      <div className="toolbar">
        <button className="btn magic" onClick={() => setPlanning(true)}>
          <Icon name="plus" /> Adicionar páginas
        </button>
        <button className="btn" onClick={() => setAdding(true)}>
          <Icon name="plus" /> Página manual
        </button>
        <span className="rail-sep" style={{ width: 1, height: 24, margin: '0 4px' }} />
        <button className="btn primary" disabled={!pending.length} onClick={() => generate(pending.map((x) => x.id))}>
          <Icon name="image" /> Gerar pendentes ({pending.length})
        </button>
        {selected.length > 0 && (
          <>
            <button className="btn" onClick={() => generate(selected.filter((x) => !busy(x)).map((x) => x.id))}>
              <Icon name="refresh" /> Gerar selecionadas ({selected.length})
            </button>
            <button className="btn" onClick={() => run(() => api.bulkPages(p.id, 'approve', [...sel]).then(set)).then(() => setSel(new Set()))}>
              <Icon name="check" /> Aprovar
            </button>
            <button
              className="btn danger"
              onClick={() => confirm(`Excluir ${selected.length} página(s)?`) && run(() => api.bulkPages(p.id, 'delete', [...sel]).then(set)).then(() => setSel(new Set()))}
            >
              <Icon name="trash" />
            </button>
            <button className="btn ghost" onClick={() => setSel(new Set())}>
              limpar seleção
            </button>
          </>
        )}
        <span className="spacer" />
        <select className="select" style={{ width: 170 }} value={filter} onChange={(e) => setFilter(e.target.value as any)}>
          <option value="all">Todas ({p.pages.length})</option>
          <option value="pending">Sem imagem</option>
          <option value="review">Para revisar ({p.pages.filter((x) => x.status === 'done').length})</option>
          <option value="approved">Aprovadas ({p.pages.filter((x) => x.status === 'approved').length})</option>
          <option value="error">Com erro ({p.pages.filter((x) => x.status === 'error').length})</option>
        </select>
        <button className="btn ghost sm" onClick={() => setSel(new Set(visible.map((x) => x.id)))}>
          selecionar todas
        </button>
      </div>

      <IpBanner filter={(w) => w.startsWith('página') || w === 'tema' || w === 'notas de estilo'} />
      {perImage != null && (
        <div className="hint" style={{ marginBottom: 12 }}>
          Custo estimado: ~{perImage} créditos/imagem · meta de {p.book.targetPages} desenhos ≈ {perImage * p.book.targetPages} créditos (+ capa). Dica: gere 1–2 primeiro e confira o estilo.
        </div>
      )}

      {p.pages.length === 0 ? (
        <div className="empty">
          <p>Nenhuma página ainda.</p>
          <button className="btn magic" onClick={() => setPlanning(true)}>
            <Icon name="sparkle" /> Deixar o Claude planejar {p.book.targetPages} páginas
          </button>
        </div>
      ) : (
        <div className="pages">
          {visible.map((pg) => {
            const idx = p.pages.indexOf(pg);
            return (
              <div key={pg.id} className={`pcard ${sel.has(pg.id) ? 'sel' : ''} ${pg.status === 'approved' ? 'approved' : ''}`}>
                <span className="pnum">{idx + 1}</span>
                <input type="checkbox" className="psel" checked={sel.has(pg.id)} onChange={() => toggle(pg.id)} />
                {pg.image ? (
                  <div className="pimg" onClick={() => setViewing(idx)}>
                    <img src={fileUrl(p.id, pg.image, 420)} alt="" loading="lazy" />
                    {busy(pg) && <div className="ovl pulse">gerando nova versão…</div>}
                  </div>
                ) : (
                  <div className="pimg placeholder">{busy(pg) ? <div className="ovl pulse">{pg.status === 'queued' ? 'na fila…' : 'desenhando…'}</div> : <span>{pg.caption || 'sem imagem'}</span>}</div>
                )}
                <div className="pbody">
                  <div className="row between">
                    <StatusChip status={pg.status} />
                    {pg.versions.length > 1 && (
                      <div className="versions" title="versões">
                        {pg.versions.map((v) => (
                          <button key={v.file} className={v.file === pg.image ? 'on' : ''} onClick={() => api.patchPage(p.id, pg.id, { image: v.file }).then(set)} />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="pprompt" title="clique para editar" onClick={() => setEditing(pg)}>
                    {pg.caption ? <b>{pg.caption} · </b> : null}
                    {pg.prompt}
                  </div>
                  {pg.error && <div className="perr">{pg.error}</div>}
                  <div className="pactions">
                    <button className="btn xs" disabled={busy(pg)} onClick={() => generate([pg.id])} title="Gerar imagem">
                      <Icon name={pg.image ? 'refresh' : 'image'} /> {pg.image ? 'refazer' : 'gerar'}
                    </button>
                    {pg.image && (
                      <button className={`btn xs ${pg.status === 'approved' ? '' : 'ghost'}`} onClick={() => api.patchPage(p.id, pg.id, { status: pg.status === 'approved' ? 'done' : 'approved' }).then(set)} title="Aprovar para o livro">
                        <Icon name="check" /> {pg.status === 'approved' ? 'ok' : 'aprovar'}
                      </button>
                    )}
                    <FilePick className="btn xs ghost" accept="image/*" onFiles={([f]) => run(() => api.uploadPage(p.id, pg.id, f).then(set), 'Imagem enviada')}>
                      <Icon name="upload" />
                    </FilePick>
                    <span className="spacer" />
                    <button className="btn xs ghost" onClick={() => move(idx, -1)} title="mover para trás">
                      <Icon name="up" />
                    </button>
                    <button className="btn xs ghost" onClick={() => move(idx, 1)} title="mover para frente">
                      <Icon name="down" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {planning && <PlanModal onClose={() => setPlanning(false)} />}
      {adding && <AddModal onClose={() => setAdding(false)} />}
      {editing && <EditModal page={editing} onClose={() => setEditing(null)} />}
      {viewing != null && p.pages[viewing] && <Lightbox index={viewing} setIndex={setViewing} onRegenerate={(id) => generate([id])} />}
    </div>
  );
}

function PlanModal({ onClose }: { onClose: () => void }) {
  const { p, summary, startJob } = useProject();
  const { meta } = useApp();
  const current = p.pages.length;
  const options = (summary?.growth ?? []).filter((g) => g.drawings > current);
  const best = options.find((g) => g.drawings === 50) ?? options[0];
  const [target, setTarget] = useState<number>(best?.drawings ?? current + 10);
  const [hint, setHint] = useState('');
  const [thenGenerate, setThenGenerate] = useState(true);
  const count = Math.max(1, Math.min(80, target - current));
  const sim = options.find((g) => g.drawings === target);
  const parallel = 3;
  const minutes = Math.ceil((count * 45) / parallel / 60);
  const codex = meta?.provider !== 'everygen';
  return (
    <Modal
      title="Adicionar páginas"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn magic"
            onClick={() => {
              startJob('plan-pages', { count, hint, thenGenerate }, thenGenerate ? `Claude criando ${count} cenas; depois o ${codex ? 'Codex' : 'gerador'} desenha…` : 'Claude planejando as páginas…');
              onClose();
            }}
          >
            <Icon name="sparkle" /> Adicionar {count} página{count > 1 ? 's' : ''}
          </button>
        </>
      }
    >
      <p className="muted" style={{ margin: 0 }}>
        O livro tem <b>{current}</b> desenho{current === 1 ? '' : 's'}. O Claude cria cenas novas no mesmo universo de <b>“{p.book.theme || p.book.title}”</b>, sem repetir as que já existem.
      </p>
      <div className="field">
        <label>Completar o livro até</label>
        <div className="grow-opts">
          {options.map((g) => (
            <button key={g.drawings} className={`grow-opt ${target === g.drawings ? 'on' : ''}`} onClick={() => setTarget(g.drawings)}>
              <b>
                {g.drawings} desenhos {g.drawings === 50 && <span className="chip" style={{ marginLeft: 4 }}>★ recomendado</span>}
              </b>
              <span>
                {g.pages} pág. · impressão {usd(g.cost)}
              </span>
              <span className="good">
                {usd(g.price)} → {usd(g.royalty)}/venda ({Math.round(g.rate * 100)}%)
              </span>
            </button>
          ))}
          <div className="grow-opt custom">
            <b>Outro total</b>
            <input className="input" type="number" min={current + 1} max={current + 80} value={target} onChange={(e) => setTarget(Number(e.target.value) || current + 1)} />
          </div>
        </div>
        <div className="hint">
          Vai adicionar <b>{count}</b> página{count > 1 ? 's' : ''}.{' '}
          {sim && sim.pages <= 108 ? 'Até 108 páginas a impressão custa o mesmo.' : sim ? 'Passa de 108 páginas: a impressão sobe uns centavos por desenho.' : ''}
        </div>
      </div>
      <div className="field">
        <label>Direcionamento (opcional)</label>
        <textarea className="input" rows={2} value={hint} onChange={(e) => setHint(e.target.value)} placeholder="ex.: mais bichinhos diferentes (raposa, coruja, panda), algumas cenas com dois amigos juntos, menos corações" />
      </div>
      <label className="check">
        <input type="checkbox" checked={thenGenerate} onChange={(e) => setThenGenerate(e.target.checked)} />
        <span>
          Gerar as imagens logo em seguida
          <div className="hint">
            {thenGenerate
              ? `O ${codex ? 'Codex' : 'gerador'} desenha tudo em seguida (~${minutes} min). Depois é só revisar e aprovar.`
              : 'Só cria os prompts: você revisa e gera depois com “Gerar pendentes”.'}
          </div>
        </span>
      </label>
    </Modal>
  );
}

function AddModal({ onClose }: { onClose: () => void }) {
  const { p, set } = useProject();
  const { run, busy } = useAction();
  const [text, setText] = useState('');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  return (
    <Modal
      title="Adicionar páginas"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={!lines.length || busy}
            onClick={() =>
              run(() =>
                api
                  .addPages(
                    p.id,
                    lines.map((l) => {
                      const [prompt, caption] = l.split('|').map((s) => s.trim());
                      return { prompt, caption };
                    }),
                  )
                  .then(set),
              ).then(onClose)
            }
          >
            Adicionar {lines.length || ''}
          </button>
        </>
      }
    >
      <div className="field">
        <label>Uma página por linha (opcional: “prompt | legenda”)</label>
        <textarea className="textarea" rows={8} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={'a baby elephant splashing water in a pond | Elephant\na fox reading a book under a mushroom'} />
        <div className="hint">Prompts em inglês funcionam melhor. Estilo e regras de line art são adicionados automaticamente.</div>
      </div>
    </Modal>
  );
}

function EditModal({ page, onClose }: { page: Page; onClose: () => void }) {
  const { p, set } = useProject();
  const { run } = useAction();
  const [prompt, setPrompt] = useState(page.prompt);
  const [caption, setCaption] = useState(page.caption ?? '');
  const [full, setFull] = useState('');
  useEffect(() => void api.pagePrompt(p.id, page.id).then((r) => setFull(r.prompt)), [p.id, page.id]);
  return (
    <Modal
      title="Editar página"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" onClick={() => run(() => api.patchPage(p.id, page.id, { prompt, caption }).then(set)).then(onClose)}>
            Salvar
          </button>
        </>
      }
    >
      <div className="field">
        <label>Cena (prompt)</label>
        <textarea className="textarea" rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      </div>
      <div className="field">
        <label>Legenda impressa na página (opcional)</label>
        <input className="input" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="ex.: Happy Turtle" />
      </div>
      {full && (
        <div className="field">
          <label>Prompt final enviado ao gerador de imagem</label>
          <div className="mono" style={{ background: 'var(--rail)', padding: 10, borderRadius: 8, color: 'var(--text-2)' }}>
            {full}
          </div>
        </div>
      )}
    </Modal>
  );
}

function Lightbox({ index, setIndex, onRegenerate }: { index: number; setIndex: (n: number | null) => void; onRegenerate: (id: string) => void }) {
  const { p, set } = useProject();
  const pg = p.pages[index];
  const toast = useToast();
  const [prompt, setPrompt] = useState(pg.prompt);
  const [caption, setCaption] = useState(pg.caption ?? '');
  const [change, setChange] = useState('');
  const [thinking, setThinking] = useState(false);
  // troca de página: volta para o texto salvo
  useEffect(() => {
    setPrompt(pg.prompt);
    setCaption(pg.caption ?? '');
    setChange('');
  }, [pg.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = prompt.trim() !== pg.prompt || caption.trim() !== (pg.caption ?? '');
  const busyGen = pg.status === 'generating' || pg.status === 'queued';
  const save = () => api.patchPage(p.id, pg.id, { prompt: prompt.trim(), caption: caption.trim() }).then(set);
  const rewrite = async () => {
    setThinking(true);
    try {
      const r = await api.rewritePage(p.id, pg.id, change);
      setPrompt(r.prompt);
      setCaption(r.caption);
      if (r.warning) toast(r.warning, 'error');
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setThinking(false);
    }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      // atalhos não valem enquanto digita
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) {
        if (e.key === 'Escape') t.blur();
        return;
      }
      if (e.key === 'Escape') setIndex(null);
      if (e.key === 'ArrowRight' && index < p.pages.length - 1) setIndex(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) setIndex(index - 1);
      if (e.key.toLowerCase() === 'a' && pg.image) api.patchPage(p.id, pg.id, { status: 'approved' }).then(set);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [index, p, pg, set, setIndex]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && setIndex(null)}>
      <div className="modal lightbox">
        <div className="lb-img">{pg.image ? <img src={fileUrl(p.id, pg.image, 1200)} alt="" /> : <span style={{ color: '#666' }}>sem imagem</span>}</div>
        <div className="lb-side">
          <div className="row between">
            <b>Página {index + 1} de {p.pages.length}</b>
            <button className="btn ghost icon" onClick={() => setIndex(null)}>
              <Icon name="x" />
            </button>
          </div>
          <StatusChip status={pg.status} />
          <div className="lb-edit">
            <input className="input" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="legenda (opcional)" />
            <textarea className="input" rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
            <div className="row" style={{ gap: 6 }}>
              <input className="input" style={{ flex: 1, fontSize: 12 }} value={change} onChange={(e) => setChange(e.target.value)} placeholder="o que mudar? (opcional)" onKeyDown={(e) => e.key === 'Enter' && !thinking && rewrite()} />
              <button className="btn sm magic" disabled={thinking} onClick={rewrite} title={change ? 'O Claude ajusta a descrição com o seu pedido' : 'O Claude cria outra cena para esta página'}>
                <Icon name="sparkle" /> {thinking ? 'pensando…' : change ? 'Ajustar' : 'Nova descrição'}
              </button>
            </div>
            {dirty && (
              <div className="row" style={{ gap: 6 }}>
                <button className="btn sm primary" disabled={busyGen} onClick={() => save().then(() => onRegenerate(pg.id))}>
                  <Icon name="refresh" /> Salvar e refazer
                </button>
                <button className="btn sm" onClick={save}>
                  Só salvar
                </button>
                <button className="btn sm ghost" onClick={() => (setPrompt(pg.prompt), setCaption(pg.caption ?? ''))}>
                  desfazer
                </button>
              </div>
            )}
          </div>
          {pg.widthPx ? <div className="hint">{pg.widthPx} × {pg.heightPx}px</div> : null}
          {pg.versions.length > 0 && (
            <>
              <div className="label">Versões</div>
              <div className="thumbs">
                {pg.versions.map((v) => (
                  <button key={v.file} className={v.file === pg.image ? 'on' : ''} onClick={() => api.patchPage(p.id, pg.id, { image: v.file }).then(set)} title={`${v.source}${v.model ? ' · ' + v.model : ''}`}>
                    <img src={fileUrl(p.id, v.file, 160)} alt="" />
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="row">
            {pg.image && (
              <button className={`btn ${pg.status === 'approved' ? '' : 'primary'}`} onClick={() => api.patchPage(p.id, pg.id, { status: pg.status === 'approved' ? 'done' : 'approved' }).then(set)}>
                <Icon name="check" /> {pg.status === 'approved' ? 'Desaprovar' : 'Aprovar (A)'}
              </button>
            )}
            <button className="btn" onClick={() => onRegenerate(pg.id)} disabled={busyGen} title="Gera outra versão com a descrição salva">
              <Icon name="refresh" /> {busyGen ? 'Gerando…' : 'Refazer'}
            </button>
          </div>
          <div className="spacer" />
          <div className="row between">
            <button className="btn sm" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              ← anterior
            </button>
            <button className="btn sm" disabled={index >= p.pages.length - 1} onClick={() => setIndex(index + 1)}>
              próxima →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
