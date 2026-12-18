import { useCallback, useEffect, useMemo, useState } from 'react';
import { ProjectContext, useProject } from './projectState';
import { api, fileUrl, type Earnings, type Job, type Project, type Reference, type Summary } from '../api';
import { go, useApp } from '../appState';
import { DropZone, ErrorBoundary, Icon, TextField, useAction, useToast, usd, inch } from '../components/ui';
import { JobCard } from './QueueView';
import { PagesTab } from './PagesTab';
import { CoverTab, ExportTab, ListingTab } from './PublishTabs';
import { ReviewTab } from './ReviewTab';
import { reviewProgress } from './review';
import { t, locale } from '../i18n';

/** Placeholder with an English example value: "e.g. …". */
const eg = (example: string) => t('e.g. {example}', { example });

const TABS = [
  { id: 'book', label: t('Book') },
  { id: 'references', label: t('References') },
  { id: 'pages', label: t('Pages') },
  { id: 'cover', label: t('Cover') },
  { id: 'listing', label: t('Listing') },
  { id: 'review', label: t('Review') },
  { id: 'export', label: t('Export') },
];

export function ProjectView({ id, tab }: { id: string; tab: string }) {
  const { jobs: allJobs, reloadJobs, reloadProjects } = useApp();
  const [p, setP] = useState<Project | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [err, setErr] = useState('');
  const toast = useToast();

  const reload = useCallback(() => {
    api.project(id).then(setP).catch((e) => setErr(e.message));
    api.summary(id).then(setSummary).catch(() => {});
  }, [id]);
  useEffect(reload, [reload]);

  const jobs = useMemo(() => allJobs.filter((j) => j.projectId === id), [allJobs, id]);
  // reload the project when one of its jobs changes status or makes progress
  const sig = jobs.map((j) => `${j.id}:${j.status}:${j.log.length}`).join('|');
  useEffect(() => {
    if (jobs.length) reload();
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = useCallback(
    (np: Project) => {
      setP(np);
      api.summary(id).then(setSummary).catch(() => {});
    },
    [id],
  );
  const patch = useCallback(
    async (b: any) => {
      try {
        set(await api.patchProject(id, b));
        if (b.name || b.book?.theme || b.book?.title) reloadProjects();
      } catch (e: any) {
        toast(e.message, 'error');
      }
    },
    [id, set, toast, reloadProjects],
  );
  const startJob = useCallback(
    async (kind: string, extra: Record<string, unknown> = {}, ok?: string) => {
      try {
        await api.startJob(id, kind, extra);
        reloadJobs();
        reload();
        if (ok) toast(ok);
      } catch (e: any) {
        toast(e.message, 'error');
      }
    },
    [id, reloadJobs, reload, toast],
  );

  if (err) return <div className="main-inner"><div className="empty">{err}</div></div>;
  if (!p) return null;

  const done = {
    book: !!(p.book.theme && p.book.author),
    references: !!p.book.styleNotes || p.references.length > 0,
    pages: p.pages.length > 0 && p.pages.every((x) => x.status === 'approved'),
    cover: !!p.cover.image,
    listing: !!p.listing.description,
    review: reviewProgress(p, summary).done,
    export: p.exports.some((e) => e.kind === 'interior') && p.exports.some((e) => e.kind === 'cover'),
  } as Record<string, boolean>;

  const ready = p.pages.filter((x) => x.image).length;
  return (
    <ProjectContext.Provider value={{ p, set, patch, summary, jobs, startJob, reload }}>
      <div className="main-inner">
        <div className="ph">
          <div style={{ minWidth: 0 }}>
            <h1>{p.book.title || p.name}</h1>
            <div className="sub">
              {p.book.theme || t('no theme')} · {p.book.trim}" · {t('{ready}/{total} pages ready', { ready, total: p.pages.length })}
              {summary ? ` · ${t('{n} pp. in the PDF', { n: summary.pageCount })}` : ''}
            </div>
          </div>
          <div className="spacer" />
          <DuplicateButton />
          <button className="btn sm ghost" onClick={() => api.openFolder(p.id)} title={t('Open project folder')}>
            <Icon name="folder" /> {t('folder')}
          </button>
          <DeleteButton id={p.id} name={p.name} />
        </div>
        <div className="steps">
          {TABS.map((tb, i) => (
            <button key={tb.id} className={`step ${tab === tb.id ? 'active' : ''} ${done[tb.id] ? 'ok' : ''}`} onClick={() => go(`b/${p.id}/${tb.id}`)}>
              <span className="n">{done[tb.id] && tab !== tb.id ? <Icon name="check" size={13} /> : i + 1}</span>
              {tb.label}
            </button>
          ))}
        </div>
        <ErrorBoundary resetKey={tab}>
        {tab === 'book' && <BookTab />}
        {tab === 'references' && <RefsTab />}
        {tab === 'pages' && <PagesTab />}
        {tab === 'cover' && <CoverTab />}
        {tab === 'listing' && <ListingTab />}
        {tab === 'review' && <ReviewTab />}
        {tab === 'export' && <ExportTab />}
        </ErrorBoundary>
      </div>
      <JobsDrawer jobs={jobs} onChange={reloadJobs} />
    </ProjectContext.Provider>
  );
}

function DuplicateButton() {
  const { p } = useProject();
  const { reloadProjects } = useApp();
  const { run } = useAction();
  return (
    <button
      className="btn sm ghost"
      title={t('New book with the same style, format and references (no pages), ideal for series')}
      onClick={() => {
        const theme = prompt(t('Theme of the new book in the series:'), p.book.theme);
        if (theme == null) return;
        const name = prompt(t('Name of the new project:'), `${p.name} 2`);
        if (!name) return;
        run(() => api.duplicate(p.id, name, theme)).then((np) => {
          if (!np) return;
          reloadProjects();
          go(`b/${np.id}/book`);
        });
      }}
    >
      <Icon name="copy" /> {t('duplicate')}
    </button>
  );
}

function DeleteButton({ id, name }: { id: string; name: string }) {
  const { reloadProjects } = useApp();
  return (
    <button
      className="btn sm ghost danger"
      onClick={async () => {
        if (!confirm(t('Delete the project "{name}" and all its files? This cannot be undone.', { name }))) return;
        await api.deleteProject(id);
        reloadProjects();
        go('');
      }}
    >
      <Icon name="trash" />
    </button>
  );
}

function JobsDrawer({ jobs, onChange }: { jobs: Job[]; onChange: () => void }) {
  const recent = jobs.filter((j) => j.status === 'running' || j.status === 'queued' || (j.finishedAt && Date.now() - Date.parse(j.finishedAt) < 5 * 60_000));
  const active = recent.filter((j) => j.status === 'running' || j.status === 'queued').length;
  const [open, setOpen] = useState(active > 0);
  useEffect(() => {
    if (active > 0) setOpen(true);
  }, [active]);
  if (!recent.length) return null;
  return (
    <div className={`jobs-drawer ${open ? '' : 'min'}`}>
      <div className="jobs-head" onClick={() => setOpen(!open)}>
        <span className={`dot ${active ? 'pulse' : ''}`} style={{ color: active ? 'var(--violet)' : 'var(--leaf)' }} />
        {active ? (active === 1 ? t('1 task running') : t('{n} tasks running', { n: active })) : t('Tasks finished')}
        <span className="spacer" />
        <Icon name={open ? 'down' : 'up'} size={16} />
      </div>
      {open && (
        <div className="jobs-list">
          {recent.map((j) => (
            <JobCard key={j.id} job={j} onChange={onChange} />
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Book tab
function BookTab() {
  const { p, patch, summary } = useProject();
  const { meta } = useApp();
  const b = p.book;
  const setBook = (book: any) => patch({ book });
  return (
    <div className="grid2" style={{ gridTemplateColumns: '1.4fr 1fr', alignItems: 'start' }}>
      <div className="stack">
        <div className="card stack">
          <div>
            <h3>{t('About the book')}</h3>
            <div className="sub">{t('Book content is in English (sold on amazon.com).')}</div>
          </div>
          <TextField label={t('Theme')} value={b.theme} onSave={(v) => setBook({ theme: v })} placeholder={eg('cute baby animals in a magical forest')} />
          <div className="grid2">
            <TextField label={t('Title (goes on the cover and title page)')} value={b.title} onSave={(v) => setBook({ title: v })} hint={t('No age/audience: that goes on the cover badge and in the subtitle.')} />
            <TextField label={t('Author / brand')} value={b.author} onSave={(v) => setBook({ author: v })} placeholder={eg('Sunny Crayon Press')} hint={t('Can be a pen name or imprint.')} />
          </div>
          <TextField label={t('Subtitle')} value={b.subtitle} onSave={(v) => setBook({ subtitle: v })} placeholder={eg('50 Cute and Easy Designs for Kids Ages 4-8')} />
          <div className="grid2">
            <div className="field">
              <label>{t('Audience')}</label>
              <select className="select" value={b.audience} onChange={(e) => setBook({ audience: e.target.value })}>
                <option value="toddlers">{t('Toddlers (2–5)')}</option>
                <option value="kids">{t('Kids (4–8)')}</option>
                <option value="teens">{t('Tweens/teens')}</option>
                <option value="adults">{t('Adults')}</option>
              </select>
            </div>
            <div className="field">
              <label>{t('Age range (cover badge)')}</label>
              <input className="input" key={b.ageRange} defaultValue={b.ageRange} placeholder={t('e.g. 4-8 (empty = no badge)')} onBlur={(e) => e.target.value.trim() !== b.ageRange && setBook({ ageRange: e.target.value.trim() })} />
            </div>
          </div>
          <div className="grid2">
            <div className="field">
              <label>{t('Number of drawings (target)')}</label>
              <input className="input" type="number" min={1} max={200} defaultValue={b.targetPages} onBlur={(e) => setBook({ targetPages: Number(e.target.value) })} />
            </div>
            <div className="field">
              <label>{t('Year (copyright)')}</label>
              <input className="input" type="number" defaultValue={b.year} onBlur={(e) => setBook({ year: Number(e.target.value) })} />
            </div>
          </div>
        </div>

        <div className="card">
          <h3>{t('Line style')}</h3>
          <div className="sub">{t('Base of the prompt for every page. Fine-tuning comes from the references.')}</div>
          <div className="presets">
            {meta?.styles.map((s) => (
              <button key={s.id} className={`preset ${b.style === s.id ? 'on' : ''}`} onClick={() => setBook({ style: s.id })}>
                <b>{s.label}</b>
                <span>{s.audience}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="card stack">
          <div>
            <h3>{t('Extra interior pages')}</h3>
            <div className="sub">{t('Each drawing goes on a right-hand page with a blank back (the standard, so markers do not bleed through).')}</div>
          </div>
          <div className="grid2">
            {(
              [
                ['titlePage', t('Title page')],
                ['copyrightPage', t('Copyright page (with AI notice)')],
                ['belongsTo', '"This book belongs to"'],
                ['testColors', t('"Test your colors" page')],
                ['thankYou', t('Final "Thank you" page (asks for a review)')],
                ['captions', t('Drawing name under each page')],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="check">
                <input type="checkbox" checked={!!b.extras[k]} onChange={(e) => setBook({ extras: { [k]: e.target.checked } })} />
                {label}
              </label>
            ))}
          </div>
          <TextField label={t('Subtle text on the back of the pages (optional)')} value={b.extras.backText} onSave={(v) => setBook({ extras: { backText: v } })} placeholder={eg('Tip: place a sheet of paper behind this page before coloring.')} />
        </div>
      </div>

      <div className="stack">
        <div className="card stack">
          <div>
            <h3>{t('KDP format')}</h3>
            <div className="sub">{t('Paperback, black ink, white paper.')}</div>
          </div>
          <div className="field">
            <label>{t('Trim size')}</label>
            <select className="select" value={b.trim} onChange={(e) => setBook({ trim: e.target.value })}>
              {meta?.trims.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.label}
                  {tr.note ? ` — ${tr.note}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid2">
            <div className="field">
              <label>{t('Paper')}</label>
              <select className="select" value={b.paper} onChange={(e) => setBook({ paper: e.target.value })}>
                <option value="white">{t('White (recommended)')}</option>
                <option value="cream">{t('Cream')}</option>
              </select>
            </div>
            <div className="field">
              <label>{t('Safety margin')}</label>
              <select className="select" value={b.safeMargin} onChange={(e) => setBook({ safeMargin: Number(e.target.value) })}>
                {[0.375, 0.5, 0.625, 0.75].map((m) => (
                  <option key={m} value={m}>
                    {m}"
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="check">
            <input type="checkbox" checked={b.bleed} onChange={(e) => setBook({ bleed: e.target.checked })} />
            <span>
              {t('With bleed')}
              <div className="hint">
                {t('Only if the drawing touches the edge. For coloring books, usually')} <b>{t('no')}</b> {t('bleed.')}
              </div>
            </span>
          </label>
          <label className="check">
            <input type="checkbox" checked={b.lineThreshold} onChange={(e) => setBook({ lineThreshold: e.target.checked })} />
            <span>
              {t('Convert to pure black and white')}
              <div className="hint">{t('Removes the grays and shading the AI sometimes adds. Applies to the next images.')}</div>
            </span>
          </label>
        </div>
        {summary && <SummaryCard s={summary} />}
      </div>
    </div>
  );
}

/** Intellectual property warning (trademark/character terms found). */
export function IpBanner({ filter }: { filter?: (where: string) => boolean }) {
  const { summary } = useProject();
  const hits = (summary?.ip ?? []).filter((h) => !filter || filter(h.where));
  if (!hits.length) return null;
  const errors = hits.filter((h) => h.level === 'error');
  return (
    <div className="card" style={{ borderColor: errors.length ? 'var(--pink)' : 'var(--sun)', marginBottom: 14, padding: 14 }}>
      <b style={{ color: errors.length ? 'var(--pink)' : 'var(--sun)' }}>
        ⚠ {errors.length ? t('Possible copyright/trademark infringement') : t('Terms KDP does not accept in metadata')}
      </b>
      <ul className="hint" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
        {hits.map((h, i) => (
          <li key={i}>
            “{h.term}” {t('in')} <b>{h.where}</b> ({h.kind})
          </li>
        ))}
      </ul>
      <div className="hint" style={{ marginTop: 6 }}>
        {t('Replace it with something original/generic. See')} <a href="#/docs/08-rules-rights-and-ai">{t('Rules, copyright and AI')}</a>.
      </div>
    </div>
  );
}

export function SummaryCard({ s }: { s: Summary }) {
  const { p, patch } = useProject();
  const sg = s.suggested;
  return (
    <div className="card">
      <h3>{t('Book numbers')}</h3>
      <div className="sub">{t('Updates as the pages are finished.')}</div>
      <div className="stats">
        <div className="stat"><div className="k">{t('PDF pages')}</div><div className="v">{s.pageCount}</div></div>
        <div className="stat"><div className="k">{t('Drawings')}</div><div className="v">{s.drawings}</div></div>
        <div className="stat"><div className="k">{t('Spine')}</div><div className="v">{inch(s.spineIn)}</div></div>
        <div className="stat"><div className="k">{t('Cover (PDF)')}</div><div className="v" style={{ fontSize: 15 }}>{inch(s.cover.w)} × {inch(s.cover.h, 2)}</div></div>
        <div className="stat"><div className="k">{t('Printing')}</div><div className="v">{usd(s.royalty.cost)}</div></div>
        <div className="stat"><div className="k">{t('Min. price')}</div><div className="v">{usd(s.royalty.minPrice)}</div></div>
        <div className="stat"><div className="k">Royalty {Math.round((s.royalty.rate ?? 0.6) * 100)}% @ {usd(p.listing.price || 0)}</div><div className={`v ${s.royalty.amazon > 0 ? 'good' : 'bad'}`}>{usd(s.royalty.amazon)}</div></div>
        <div className="stat"><div className="k">{t('Inside margin')}</div><div className="v">{inch(s.gutterIn)}</div></div>
      </div>
      {s.earnings && <EarningsBlock e={p.listing.price ? s.earnings.current : s.earnings.suggested} isSuggested={!p.listing.price} />}
      {sg && (
        <div className="price-suggest">
          <div>
            <div className="k">{t('Suggested price (amazon.com)')}</div>
            <div className="v">{usd(sg.price)}</div>
            <div className="hint">
              {t('Range {low} – {high} · royalty {royalty}/sale ({pct}%)', { low: usd(sg.low), high: usd(sg.high), royalty: usd(sg.royalty), pct: Math.round(sg.rate * 100) })}
              <br />
              {sg.basis === 'cost'
                ? t('Driven by the printing cost (guarantees ~$1 royalty).')
                : t('Market range for {drawings} drawings ({pages} pp.).', { drawings: sg.drawings, pages: sg.pages })}
              {sg.price < sg.threshold.price && (
                <>
                  <br />
                  <span style={{ color: 'var(--teal)' }}>
                    {t('At {price}+ KDP pays 60%: {royalty}/sale. Worth it with more drawings (up to ~50 the printing cost does not change).', { price: usd(sg.threshold.price), royalty: usd(sg.threshold.royalty) })}
                  </span>
                </>
              )}
            </div>
          </div>
          {p.listing.price !== sg.price && (
            <button className="btn xs" onClick={() => patch({ listing: { price: sg.price } })} title={t('Use this price in the listing')}>
              {t('use')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const brl = (n: number) => n.toLocaleString(locale(), { style: 'currency', currency: 'BRL' });
const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Per-sale waterfall: from the Amazon price down to what lands in the bank account, in BRL. */
function EarningsBlock({ e, isSuggested }: { e: Earnings; isSuggested: boolean }) {
  const [sales, setSales] = useState(() => Number(localStorage.getItem('cf.salesPerMonth')) || 30);
  const Row = ({ k, v, cls, sub }: { k: string; v: string; cls?: string; sub?: string }) => (
    <div className={`earn-row ${cls ?? ''}`}>
      <span>
        {k}
        {sub && <small>{sub}</small>}
      </span>
      <b>{v}</b>
    </div>
  );
  const neg = (n: number) => `− ${usd(n)}`;
  return (
    <div className="earn">
      <div className="k">{isSuggested ? t('How much you earn per sale (at the suggested price)') : t('How much you earn per sale')}</div>
      <Row k={t('Sale price (amazon.com)')} v={usd(e.price)} />
      <Row k={t("Amazon's share ({pct})", { pct: pct(1 - e.rate) })} v={neg(e.amazonFee)} cls="minus" sub={e.rate < 0.6 ? t('below $9.99 KDP pays 50%') : undefined} />
      <Row k={t('Printing cost')} v={neg(e.printCost)} cls="minus" />
      <Row k={t('Gross profit (royalty)')} v={usd(e.gross)} cls={`total ${e.gross > 0 ? 'good' : 'bad'}`} />
      <Row k={t('US tax withholding ({pct})', { pct: pct(e.finance.usWithholding) })} v={neg(e.withholding)} cls="minus" sub={t('Brazil has no tax treaty with the US')} />
      <Row k={t('Net profit')} v={usd(e.netUsd)} cls="total" />
      <Row
        k={t('Exchange rate {rate}', { rate: e.fx.rate.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })}
        v={`− ${brl(e.fxLoss)}`}
        cls="minus"
        sub={`${e.fx.source === 'auto' ? t("today's rate") : t('manual rate (Settings)')} · ${t('{pct} lost in conversion (estimate)', { pct: pct(e.finance.fxSpread) })}`}
      />
      {e.finance.brIncomeTax > 0 && (
        <Row
          k={t('Brazilian income tax · carnê-leão ({pct})', { pct: pct(e.finance.brIncomeTax) })}
          v={e.brTax > 0 ? `− ${brl(e.brTax)}` : brl(0)}
          cls="minus"
          sub={t(e.brTax > 0 ? '{due} due − {credit} already paid in the US (tax credit)' : '{due} due − {credit} already paid in the US (tax credit) = nothing to pay', { due: brl(e.brTaxDue), credit: brl(e.brCredit) })}
        />
      )}
      <Row k={t('Lands in your account')} v={brl(e.brl)} cls={`final ${e.brl > 0 ? 'good' : 'bad'}`} />
      <div className="earn-proj">
        <span>
          {t('With')}{' '}
          <input
            className="input"
            type="number"
            min={0}
            value={sales}
            onChange={(ev) => {
              const v = Math.max(0, Number(ev.target.value) || 0);
              setSales(v);
              localStorage.setItem('cf.salesPerMonth', String(v));
            }}
          />{' '}
          {t('sales/month')}
        </span>
        <b>{t('{amount}/month', { amount: brl(e.brl * sales) })}</b>
      </div>
      <div className="hint">
        {e.finance.brIncomeTax > 0
          ? t('Even with no income tax due, declare the royalty in the carnê-leão with the tax credit.')
          : t('Brazilian income tax (carnê-leão) not calculated; what is paid in the US can be credited.')}{' '}
        {t('Adjust in')} <a href="#/config">{t('Settings')}</a> · <a href="#/docs/03-kdp-account-and-taxes">{t('taxes')}</a>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ References tab
function RefTile({ r, attached }: { r: Reference; attached: boolean }) {
  const { p, set } = useProject();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="ref">
      <a href={fileUrl(p.id, `refs/${r.file}`)} target="_blank" rel="noreferrer">
        <img src={fileUrl(p.id, `refs/${r.file}`, 360)} alt={r.original} />
      </a>
      {r.generated && <span className="chip ai-tag">{t('AI · Codex')}</span>}
      <div className="pbody">
        <input className="input" style={{ fontSize: 12, padding: '5px 8px' }} placeholder={t('note (what to look for)')} defaultValue={r.note} onBlur={(e) => e.target.value !== r.note && api.patchRef(p.id, r.id, e.target.value).then(set)} />
        {confirming ? (
          <div className="row between" style={{ marginTop: 6 }}>
            <span className="hint" style={{ color: 'var(--pink)' }}>{t('Delete this reference?')}</span>
            <div className="row" style={{ gap: 4 }}>
              <button className="btn xs danger" onClick={() => api.deleteRef(p.id, r.id).then(set)}>
                {t('Delete')}
              </button>
              <button className="btn xs ghost" onClick={() => setConfirming(false)}>
                {t('No')}
              </button>
            </div>
          </div>
        ) : (
          <div className="row between" style={{ marginTop: 6 }}>
            <span className="chip outline">{attached ? t('attached') : t('analysis only')}</span>
            <button className="btn xs ghost danger" title={t('Delete reference')} onClick={() => setConfirming(true)}>
              <Icon name="trash" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function RefsTab() {
  const { p, set, patch, startJob, jobs } = useProject();
  const { meta } = useApp();
  const { run, busy } = useAction();
  const [genCount, setGenCount] = useState(3);
  const analyzing = jobs.some((j) => j.kind === 'analyze-refs' && (j.status === 'running' || j.status === 'queued'));
  const last = jobs.find((j) => j.kind === 'analyze-refs' && j.status === 'done')?.result as any;
  const genJobs = jobs.filter((j) => j.kind === 'generate-refs' && (j.status === 'running' || j.status === 'queued'));
  // how many are still being drawn (placeholders in the grid)
  const pending = genJobs.reduce((n, j) => n + Math.max(0, Number(j.params?.count ?? 0) - j.log.filter((l) => /[✔✖] refer/i.test(l)).length), 0);
  const codexOk = !!meta?.codex?.ok;
  return (
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ alignItems: 'flex-start', gap: 16 }}>
          <div>
            <h3>{t('Reference images')}</h3>
            <div className="sub">
              {t(
                'Upload examples of the style you want (your own sketches, your own character) or generate them with Codex. Claude analyzes the style, and the references are also attached (up to 3) to every generation as a style guide. Do not use third-party characters.',
              )}
            </div>
          </div>
          <div className="row" style={{ gap: 6, flexShrink: 0 }}>
            <select className="select" style={{ width: 'auto', padding: '6px 8px' }} value={genCount} onChange={(e) => setGenCount(Number(e.target.value))} title={t('How many images to generate')}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? t('1 image') : t('{n} images', { n })}
                </option>
              ))}
            </select>
            <button
              className="btn magic"
              disabled={!codexOk || !(p.book.theme || p.book.title)}
              title={!codexOk ? t('Codex not connected (see Settings)') : t("Generates style references from the book's theme, style and audience")}
              onClick={() => startJob('generate-refs', { count: genCount }, genCount === 1 ? t('Codex generating 1 reference…') : t('Codex generating {n} references…', { n: genCount }))}
            >
              <Icon name="sparkle" /> {t('Generate with Codex')}
            </button>
          </div>
        </div>
        <DropZone onFiles={(fs) => run(() => api.uploadRefs(p.id, fs).then(set), fs.length === 1 ? t('1 reference added') : t('{n} references added', { n: fs.length }))}>
          <Icon name="upload" size={26} />
          <div style={{ marginTop: 6 }}>{busy ? t('Uploading…') : t('Drag images here or click to choose')}</div>
        </DropZone>
        {(p.references.length > 0 || pending > 0) && (
          <div className="refs" style={{ marginTop: 14 }}>
            {p.references.map((r, i) => (
              <RefTile key={r.id} r={r} attached={i < 3} />
            ))}
            {Array.from({ length: pending }, (_, i) => (
              <div key={`pending-${i}`} className="ref pending">
                <div>
                  <span className="dot pulse" style={{ color: 'var(--violet)' }} /> {t('Codex drawing…')}
                  <div className="hint">{t('~45 s per image')}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card stack">
        <div className="row between">
          <div>
            <h3>{t('Style notes')}</h3>
            <div className="sub" style={{ margin: 0 }}>{t('Used in every image prompt. Edit freely (in English).')}</div>
          </div>
          <button className="btn magic" disabled={!p.references.length || analyzing} onClick={() => startJob('analyze-refs', {}, t('Claude analyzing the references…'))}>
            <Icon name="sparkle" /> {analyzing ? t('Analyzing…') : t('Analyze style with Claude')}
          </button>
        </div>
        <TextField multiline rows={4} value={p.book.styleNotes} onSave={(v) => patch({ book: { styleNotes: v } })} placeholder={eg('thick uniform outlines, chibi proportions with big heads, simple rounded shapes, sparse background with clouds and grass')} />
        {last && (
          <div className="stack" style={{ gap: 8 }}>
            {last.suggestedPreset && last.suggestedPreset !== p.book.style && (
              <div className="row">
                <span className="hint">{t('Suggested style:')} <b>{last.suggestedPreset}</b></span>
                <button className="btn xs" onClick={() => patch({ book: { style: last.suggestedPreset } })}>{t('use')}</button>
              </div>
            )}
            {last.subjects?.length > 0 && <div className="hint">{t('Subjects seen:')} {last.subjects.join(', ')}</div>}
            {last.warnings?.length > 0 && <div className="perr">⚠ {last.warnings.join(' · ')}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
