import { useEffect, useState } from 'react';
import { api, fileUrl, type Page } from '../api';
import { useApp } from '../appState';
import { FilePick, Icon, Modal, StatusChip, useAction, useToast, usd } from '../components/ui';
import { IpBanner } from './ProjectView';
import { useProject } from './projectState';
import { t } from '../i18n';

// IP-scan locations shown on this tab (`where` comes from the server, in either UI language)
const PAGE_WHERE = /^(page|p\u00e1gina) \d/i;
const BOOK_WHERE = ['theme', 'style notes', 'tema', 'notas de estilo'];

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
    const est = perImage ? ` ${t('(~{n} credits)', { n: perImage * ids.length })}` : '';
    if (ids.length > 3 && !confirm(t(codex ? 'Generate {n} pages in Codex{est}?' : 'Generate {n} pages in EveryGen{est}?', { n: ids.length, est }))) return;
    startJob('generate-pages', { pageIds: ids }, ids.length === 1 ? t('1 page queued{est}', { est }) : t('{n} pages queued{est}', { n: ids.length, est }));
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
          <Icon name="plus" /> {t('Add pages')}
        </button>
        <button className="btn" onClick={() => setAdding(true)}>
          <Icon name="plus" /> {t('Manual page')}
        </button>
        <span className="rail-sep" style={{ width: 1, height: 24, margin: '0 4px' }} />
        <button className="btn primary" disabled={!pending.length} onClick={() => generate(pending.map((x) => x.id))}>
          <Icon name="image" /> {t('Generate pending ({n})', { n: pending.length })}
        </button>
        {selected.length > 0 && (
          <>
            <button className="btn" onClick={() => generate(selected.filter((x) => !busy(x)).map((x) => x.id))}>
              <Icon name="refresh" /> {t('Generate selected ({n})', { n: selected.length })}
            </button>
            <button className="btn" onClick={() => run(() => api.bulkPages(p.id, 'approve', [...sel]).then(set)).then(() => setSel(new Set()))}>
              <Icon name="check" /> {t('Approve')}
            </button>
            <button
              className="btn danger"
              onClick={() => confirm(selected.length === 1 ? t('Delete 1 page?') : t('Delete {n} pages?', { n: selected.length })) && run(() => api.bulkPages(p.id, 'delete', [...sel]).then(set)).then(() => setSel(new Set()))}
            >
              <Icon name="trash" />
            </button>
            <button className="btn ghost" onClick={() => setSel(new Set())}>
              {t('clear selection')}
            </button>
          </>
        )}
        <span className="spacer" />
        <select className="select" style={{ width: 170 }} value={filter} onChange={(e) => setFilter(e.target.value as any)}>
          <option value="all">{t('All ({n})', { n: p.pages.length })}</option>
          <option value="pending">{t('No image')}</option>
          <option value="review">{t('To review ({n})', { n: p.pages.filter((x) => x.status === 'done').length })}</option>
          <option value="approved">{t('Approved ({n})', { n: p.pages.filter((x) => x.status === 'approved').length })}</option>
          <option value="error">{t('With errors ({n})', { n: p.pages.filter((x) => x.status === 'error').length })}</option>
        </select>
        <button className="btn ghost sm" onClick={() => setSel(new Set(visible.map((x) => x.id)))}>
          {t('select all')}
        </button>
      </div>

      <IpBanner filter={(w) => PAGE_WHERE.test(w) || BOOK_WHERE.includes(w)} />
      {perImage != null && (
        <div className="hint" style={{ marginBottom: 12 }}>
          {t('Estimated cost: ~{per} credits/image · target of {target} drawings ≈ {total} credits (+ cover). Tip: generate 1–2 first and check the style.', { per: perImage, target: p.book.targetPages, total: perImage * p.book.targetPages })}
        </div>
      )}

      {p.pages.length === 0 ? (
        <div className="empty">
          <p>{t('No pages yet.')}</p>
          <button className="btn magic" onClick={() => setPlanning(true)}>
            <Icon name="sparkle" /> {t('Let Claude plan {n} pages', { n: p.book.targetPages })}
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
                    {busy(pg) && <div className="ovl pulse">{t('generating new version…')}</div>}
                  </div>
                ) : (
                  <div className="pimg placeholder">{busy(pg) ? <div className="ovl pulse">{pg.status === 'queued' ? t('queued…') : t('drawing…')}</div> : <span>{pg.caption || t('no image')}</span>}</div>
                )}
                <div className="pbody">
                  <div className="row between">
                    <StatusChip status={pg.status} />
                    {pg.versions.length > 1 && (
                      <div className="versions" title={t('versions')}>
                        {pg.versions.map((v) => (
                          <button key={v.file} className={v.file === pg.image ? 'on' : ''} onClick={() => api.patchPage(p.id, pg.id, { image: v.file }).then(set)} />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="pprompt" title={t('click to edit')} onClick={() => setEditing(pg)}>
                    {pg.caption ? <b>{pg.caption} · </b> : null}
                    {pg.prompt}
                  </div>
                  {pg.error && <div className="perr">{pg.error}</div>}
                  <div className="pactions">
                    <button className="btn xs" disabled={busy(pg)} onClick={() => generate([pg.id])} title={t('Generate image')}>
                      <Icon name={pg.image ? 'refresh' : 'image'} /> {pg.image ? t('redo') : t('generate')}
                    </button>
                    {pg.image && (
                      <button className={`btn xs ${pg.status === 'approved' ? '' : 'ghost'}`} onClick={() => api.patchPage(p.id, pg.id, { status: pg.status === 'approved' ? 'done' : 'approved' }).then(set)} title={t('Approve for the book')}>
                        <Icon name="check" /> {pg.status === 'approved' ? 'ok' : t('approve')}
                      </button>
                    )}
                    <FilePick className="btn xs ghost" accept="image/*" onFiles={([f]) => run(() => api.uploadPage(p.id, pg.id, f).then(set), t('Image uploaded'))}>
                      <Icon name="upload" />
                    </FilePick>
                    <span className="spacer" />
                    <button className="btn xs ghost" onClick={() => move(idx, -1)} title={t('move back')}>
                      <Icon name="up" />
                    </button>
                    <button className="btn xs ghost" onClick={() => move(idx, 1)} title={t('move forward')}>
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
      title={t('Add pages')}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button
            className="btn magic"
            onClick={() => {
              startJob('plan-pages', { count, hint, thenGenerate }, thenGenerate
                  ? t(codex ? 'Claude creating {n} scenes; then Codex draws them…' : 'Claude creating {n} scenes; then the generator draws them…', { n: count })
                  : t('Claude planning the pages…'));
              onClose();
            }}
          >
            <Icon name="sparkle" /> {count > 1 ? t('Add {n} pages', { n: count }) : t('Add 1 page')}
          </button>
        </>
      }
    >
      <p className="muted" style={{ margin: 0 }}>
        {t('The book has')} <b>{current}</b> {current === 1 ? t('drawing.') : t('drawings.')} {t('Claude creates new scenes in the same world as')}{' '}
        <b>“{p.book.theme || p.book.title}”</b>
        {t(', without repeating the existing ones.')}
      </p>
      <div className="field">
        <label>{t('Fill the book up to')}</label>
        <div className="grow-opts">
          {options.map((g) => (
            <button key={g.drawings} className={`grow-opt ${target === g.drawings ? 'on' : ''}`} onClick={() => setTarget(g.drawings)}>
              <b>
                {t('{n} drawings', { n: g.drawings })} {g.drawings === 50 && <span className="chip" style={{ marginLeft: 4 }}>{t('★ recommended')}</span>}
              </b>
              <span>
                {t('{pages} pp. · printing {cost}', { pages: g.pages, cost: usd(g.cost) })}
              </span>
              <span className="good">
                {t('{price} → {royalty}/sale ({pct}%)', { price: usd(g.price), royalty: usd(g.royalty), pct: Math.round(g.rate * 100) })}
              </span>
            </button>
          ))}
          <div className="grow-opt custom">
            <b>{t('Other total')}</b>
            <input className="input" type="number" min={current + 1} max={current + 80} value={target} onChange={(e) => setTarget(Number(e.target.value) || current + 1)} />
          </div>
        </div>
        <div className="hint">
          {t('Will add')} <b>{count}</b> {count > 1 ? t('pages.') : t('page.')}{' '}
          {sim && sim.pages <= 108 ? t('Up to 108 pages the printing costs the same.') : sim ? t('Over 108 pages: printing goes up a few cents per drawing.') : ''}
        </div>
      </div>
      <div className="field">
        <label>{t('Direction (optional)')}</label>
        <textarea className="input" rows={2} value={hint} onChange={(e) => setHint(e.target.value)} placeholder={t('e.g. more different animals (fox, owl, panda), some scenes with two friends together, fewer hearts')} />
      </div>
      <label className="check">
        <input type="checkbox" checked={thenGenerate} onChange={(e) => setThenGenerate(e.target.checked)} />
        <span>
          {t('Generate the images right after')}
          <div className="hint">
            {thenGenerate
              ? t(codex ? 'Codex draws everything right after (~{min} min). Then just review and approve.' : 'The generator draws everything right after (~{min} min). Then just review and approve.', { min: minutes })
              : t('Only creates the prompts: you review them and generate later with “Generate pending”.')}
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
      title={t('Add pages')}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            {t('Cancel')}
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
            {lines.length ? t('Add {n}', { n: lines.length }) : t('Add')}
          </button>
        </>
      }
    >
      <div className="field">
        <label>{t('One page per line (optional: “prompt | caption”)')}</label>
        <textarea className="textarea" rows={8} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={'a baby elephant splashing water in a pond | Elephant\na fox reading a book under a mushroom'} />
        <div className="hint">{t('Prompts in English work best. Style and line-art rules are added automatically.')}</div>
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
      title={t('Edit page')}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button className="btn primary" onClick={() => run(() => api.patchPage(p.id, page.id, { prompt, caption }).then(set)).then(onClose)}>
            {t('Save')}
          </button>
        </>
      }
    >
      <div className="field">
        <label>{t('Scene (prompt)')}</label>
        <textarea className="textarea" rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      </div>
      <div className="field">
        <label>{t('Caption printed on the page (optional)')}</label>
        <input className="input" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={t('e.g. {example}', { example: 'Happy Turtle' })} />
      </div>
      {full && (
        <div className="field">
          <label>{t('Final prompt sent to the image generator')}</label>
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
  // page changed: go back to the saved text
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
      // no shortcuts while typing
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')) {
        if (e.key === 'Escape') el.blur();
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
        <div className="lb-img">{pg.image ? <img src={fileUrl(p.id, pg.image, 1200)} alt="" /> : <span style={{ color: '#666' }}>{t('no image')}</span>}</div>
        <div className="lb-side">
          <div className="row between">
            <b>{t('Page {n} of {total}', { n: index + 1, total: p.pages.length })}</b>
            <button className="btn ghost icon" onClick={() => setIndex(null)}>
              <Icon name="x" />
            </button>
          </div>
          <StatusChip status={pg.status} />
          <div className="lb-edit">
            <input className="input" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={t('caption (optional)')} />
            <textarea className="input" rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
            <div className="row" style={{ gap: 6 }}>
              <input className="input" style={{ flex: 1, fontSize: 12 }} value={change} onChange={(e) => setChange(e.target.value)} placeholder={t('what to change? (optional)')} onKeyDown={(e) => e.key === 'Enter' && !thinking && rewrite()} />
              <button className="btn sm magic" disabled={thinking} onClick={rewrite} title={change ? t('Claude adjusts the description to your request') : t('Claude creates another scene for this page')}>
                <Icon name="sparkle" /> {thinking ? t('thinking…') : change ? t('Adjust') : t('New description')}
              </button>
            </div>
            {dirty && (
              <div className="row" style={{ gap: 6 }}>
                <button className="btn sm primary" disabled={busyGen} onClick={() => save().then(() => onRegenerate(pg.id))}>
                  <Icon name="refresh" /> {t('Save and redo')}
                </button>
                <button className="btn sm" onClick={save}>
                  {t('Just save')}
                </button>
                <button className="btn sm ghost" onClick={() => (setPrompt(pg.prompt), setCaption(pg.caption ?? ''))}>
                  {t('undo')}
                </button>
              </div>
            )}
          </div>
          {pg.widthPx ? <div className="hint">{pg.widthPx} × {pg.heightPx}px</div> : null}
          {pg.versions.length > 0 && (
            <>
              <div className="label">{t('Versions')}</div>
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
                <Icon name="check" /> {pg.status === 'approved' ? t('Unapprove') : t('Approve (A)')}
              </button>
            )}
            <button className="btn" onClick={() => onRegenerate(pg.id)} disabled={busyGen} title={t('Generates another version with the saved description')}>
              <Icon name="refresh" /> {busyGen ? t('Generating…') : t('Redo')}
            </button>
          </div>
          <div className="spacer" />
          <div className="row between">
            <button className="btn sm" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              {t('← previous')}
            </button>
            <button className="btn sm" disabled={index >= p.pages.length - 1} onClick={() => setIndex(index + 1)}>
              {t('next →')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
