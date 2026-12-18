import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { AppCtx, go, useApp, useRoute } from './appState';
import { api, type Job, type Meta, type ProjectSummaryItem } from './api';
import { ErrorBoundary, Icon, Modal, useAction } from './components/ui';
import { LANGS, applyLang, getLang, t, type Lang } from './i18n';
import { ProjectView } from './views/ProjectView';
import { HomeView } from './views/HomeView';
import { DocsView } from './views/DocsView';
import { QueueView } from './views/QueueView';
import { ConfigView } from './views/ConfigView';

export function App() {
  const route = useRoute();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [projects, setProjects] = useState<ProjectSummaryItem[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [filter, setFilter] = useState('');
  const [creating, setCreating] = useState(false);

  const reloadMeta = useCallback(
    () =>
      void api
        .meta()
        .then((m) => {
          // the server config is the source of truth for the language (job logs use it too)
          if (!applyLang(m.language)) setMeta(m);
        })
        .catch(() => {}),
    [],
  );
  const reloadProjects = useCallback(() => void api.projects().then(setProjects).catch(() => {}), []);
  const reloadJobs = useCallback(() => void api.jobs().then(setJobs).catch(() => {}), []);

  useEffect(() => {
    reloadMeta();
    reloadProjects();
    reloadJobs();
  }, [reloadMeta, reloadProjects, reloadJobs]);

  const active = jobs.filter((j) => j.status === 'running' || j.status === 'queued');
  // polling: fast while jobs are active, slow otherwise
  useEffect(() => {
    const timer = setInterval(reloadJobs, active.length ? 2000 : 10000);
    return () => clearInterval(timer);
  }, [active.length, reloadJobs]);
  // when a job finishes, reload the list and meta (credits)
  const doneSig = jobs.filter((j) => j.status !== 'running' && j.status !== 'queued').length;
  useEffect(() => {
    reloadProjects();
    reloadMeta();
  }, [doneSig, reloadProjects, reloadMeta]);

  const section = route[0] ?? '';
  const projectId = section === 'b' ? route[1] : undefined;
  const showList = section === '' || section === 'b';

  const state = useMemo(() => ({ meta, reloadMeta, projects, reloadProjects, jobs, reloadJobs }), [meta, reloadMeta, projects, reloadProjects, jobs, reloadJobs]);

  const filtered = projects.filter((p) => !filter || `${p.name} ${p.title} ${p.theme}`.toLowerCase().includes(filter.toLowerCase()));
  const [groupBy, setGroupBy] = useState<GroupMode>(() => readLocal('cf.groupBy', 'both') as GroupMode);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(JSON.parse(readLocal('cf.collapsed', '[]'))));
  const setGroup = (m: GroupMode) => {
    setGroupBy(m);
    writeLocal('cf.groupBy', m);
  };
  const toggleGroup = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      writeLocal('cf.collapsed', JSON.stringify([...next]));
      return next;
    });
  const styleLabel = (id: string) => meta?.styles.find((s) => s.id === id)?.label ?? id ?? '—';
  const groups = buildGroups(filtered, groupBy, styleLabel, collapsed, !!filter);
  const credits = meta?.account?.credits;
  const codex = meta?.provider === 'codex';

  return (
    <AppCtx.Provider value={state}>
      <div className={`app ${showList ? '' : 'no-list'}`}>
        <nav className="rail">
          <div className="logo" title="ColorForge">CF</div>
          <RailBtn icon="crayon" label={t('Coloring')} active={showList} onClick={() => go('')} />
          <RailBtn icon="puzzle" label={t('Activities')} soon />
          <RailBtn icon="notebook" label={t('Journals')} soon />
          <div className="rail-sep" />
          <RailBtn icon="book" label={t('KDP Guide')} active={section === 'docs'} onClick={() => go('docs')} />
          <RailBtn icon="queue" label={t('Queue')} active={section === 'queue'} badge={active.length} onClick={() => go('queue')} />
          <div className="rail-spacer" />
          <LangToggle />
          <RailBtn icon="gear" label={t('Config')} active={section === 'config'} onClick={() => go('config')} />
          {codex ? (
            <button className="credits" title={t('Images via Codex — {msg}. Click to check.', { msg: meta?.codex?.message ?? '' })} onClick={() => api.refreshAccount().then(reloadMeta)}>
              <b style={{ color: meta?.codex?.ok ? 'var(--leaf)' : 'var(--pink)', fontSize: 12 }}>● Codex</b>
              {meta?.codex?.ok ? t('connected') : t('signed out')}
            </button>
          ) : (
            <button className="credits" title={t('EveryGen credits — click to refresh')} onClick={() => api.refreshAccount().then(reloadJobs)}>
              <b>{credits ?? '—'}</b>
              {t('credits')}
            </button>
          )}
        </nav>

        {showList && (
          <aside className="list">
            <div className="list-head">
              <div className="section-label" style={{ padding: 0 }}>
                {t('Coloring books')}
              </div>
              <button className="btn sm" onClick={() => setCreating(true)}>
                <Icon name="plus" /> {t('new')}
              </button>
            </div>
            <div style={{ padding: '4px 16px 8px' }}>
              <input className="input" placeholder={t('filter (title or theme)')} value={filter} onChange={(e) => setFilter(e.target.value)} />
            </div>
            <div className="list-scroll">
              <label className="list-groupby">
                {t('Group by')}
                <select value={groupBy} onChange={(e) => setGroup(e.target.value as GroupMode)}>
                  {GROUP_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="section-label">{t('My projects · {n}', { n: projects.length })}</div>
              {groups.map((g) => (
                <div key={g.key}>
                  {g.label && (
                    <button className={`group-head ${g.level === 2 ? 'sub' : ''}`} onClick={() => toggleGroup(g.key)}>
                      <span className="caret">{collapsed.has(g.key) ? '▸' : '▾'}</span>
                      {g.label}
                      <span className="group-count">{g.count}</span>
                    </button>
                  )}
                  {!g.hidden &&
                    g.items.map((p) => (
                      <div key={p.id} className={`proj ${p.id === projectId ? 'active' : ''}`} onClick={() => go(`b/${p.id}`)}>
                        <div className="proj-thumb">{p.cover ? <img src={p.cover} alt="" /> : <Icon name="image" size={18} />}</div>
                        <div style={{ minWidth: 0 }}>
                          <div className="proj-name">{p.name}</div>
                          <div className="proj-sub">{p.theme || p.title}</div>
                        </div>
                        <div className="proj-meta">
                          <span className={`chip ${p.exported ? 'approved' : p.done ? 'done' : 'draft'}`}>{p.exported ? 'pdf' : `${p.done}/${p.pages}`}</span>
                          <div className="progress-mini">
                            <div style={{ width: `${p.pages ? (p.done / p.pages) * 100 : 0}%` }} />
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              ))}
              {!projects.length && (
                <div className="empty" style={{ margin: 6 }}>
                  {t('No books yet.')}
                  <br />
                  {t('Click “+ new”.')}
                </div>
              )}
            </div>
          </aside>
        )}

        <main className="main">
          <ErrorBoundary resetKey={route.join('/')}>
          {section === 'b' && projectId ? (
            <ProjectView key={projectId} id={projectId} tab={LEGACY_TABS[route[2] ?? ''] ?? route[2] ?? 'book'} />
          ) : section === 'docs' ? (
            <DocsView slug={route[1]} />
          ) : section === 'queue' ? (
            <QueueView />
          ) : section === 'config' ? (
            <ConfigView />
          ) : (
            <HomeView onCreate={() => setCreating(true)} />
          )}
          </ErrorBoundary>
        </main>
      </div>
      {creating && (
        <NewProjectModal
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            reloadProjects();
            go(`b/${id}/book`);
          }}
        />
      )}
    </AppCtx.Provider>
  );
}

// Tab routes used to be Portuguese; old bookmarks/links keep working.
const LEGACY_TABS: Record<string, string> = { livro: 'book', referencias: 'references', paginas: 'pages', capa: 'cover', anuncio: 'listing', revisao: 'review', exportar: 'export' };

type GroupMode = 'both' | 'audience' | 'style' | 'none';
const GROUP_MODES: { id: GroupMode; label: string }[] = [
  { id: 'both', label: t('audience + style') },
  { id: 'audience', label: t('audience') },
  { id: 'style', label: t('style') },
  { id: 'none', label: t('no grouping') },
];
const AUDIENCES: { id: string; label: string }[] = [
  { id: 'toddlers', label: t('Toddlers (2–5)') },
  { id: 'kids', label: t('Kids (4–8)') },
  { id: 'teens', label: t('Tweens/teens') },
  { id: 'adults', label: t('Adults') },
];
const audienceLabel = (id: string) => AUDIENCES.find((a) => a.id === id)?.label ?? t('No audience');
const audienceOrder = (id: string) => {
  const i = AUDIENCES.findIndex((a) => a.id === id);
  return i < 0 ? 99 : i;
};

function readLocal(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* no storage: the choice just isn't remembered */
  }
}

interface ListGroup {
  key: string;
  label: string;
  level: 1 | 2;
  count: number;
  hidden: boolean;
  items: ProjectSummaryItem[];
}

/** Builds the grouped side list. While a filter is typed nothing is collapsed (so results aren't hidden). */
function buildGroups(items: ProjectSummaryItem[], mode: GroupMode, styleLabel: (id: string) => string, collapsed: Set<string>, filtering: boolean): ListGroup[] {
  if (mode === 'none') return [{ key: 'all', label: '', level: 1, count: items.length, hidden: false, items }];
  const isClosed = (k: string) => !filtering && collapsed.has(k);
  const by = <T,>(list: ProjectSummaryItem[], key: (p: ProjectSummaryItem) => string) => {
    const m = new Map<string, ProjectSummaryItem[]>();
    for (const p of list) m.set(key(p), [...(m.get(key(p)) ?? []), p]);
    return [...m.entries()];
  };
  const sortStyles = (a: [string, unknown], b: [string, unknown]) => styleLabel(a[0]).localeCompare(styleLabel(b[0]));
  if (mode === 'style')
    return by(items, (p) => p.style)
      .sort(sortStyles)
      .map(([st, list]) => ({ key: `s:${st}`, label: styleLabel(st), level: 1, count: list.length, hidden: isClosed(`s:${st}`), items: list }));
  const out: ListGroup[] = [];
  for (const [aud, list] of by(items, (p) => p.audience).sort((a, b) => audienceOrder(a[0]) - audienceOrder(b[0]))) {
    const ak = `a:${aud}`;
    const closed = isClosed(ak);
    if (mode === 'audience') {
      out.push({ key: ak, label: audienceLabel(aud), level: 1, count: list.length, hidden: closed, items: list });
      continue;
    }
    out.push({ key: ak, label: audienceLabel(aud), level: 1, count: list.length, hidden: true, items: [] });
    if (closed) continue;
    for (const [st, sub] of by(list, (p) => p.style).sort(sortStyles)) {
      const sk = `${ak}|s:${st}`;
      out.push({ key: sk, label: styleLabel(st), level: 2, count: sub.length, hidden: isClosed(sk), items: sub });
    }
  }
  return out;
}

function RailBtn({ icon, label, active, soon, badge, onClick }: { icon: string; label: string; active?: boolean; soon?: boolean; badge?: number; onClick?: () => void }) {
  return (
    <button className={`rail-btn ${active ? 'active' : ''} ${soon ? 'soon' : ''}`} onClick={soon ? undefined : onClick} title={soon ? t('{label} — coming soon', { label }) : label}>
      <Icon name={icon} />
      {label}
      {!!badge && <span className="badge">{badge}</span>}
    </button>
  );
}

/** Compact "EN | PT" switch at the bottom of the rail: saves the language in the server config, then reloads. */
function LangToggle() {
  const { busy, run } = useAction();
  const cur = getLang();
  const pick = (lang: Lang) => {
    if (lang === cur || busy) return;
    void run(async () => {
      await api.saveConfig({ language: lang });
      applyLang(lang);
    });
  };
  return (
    <div role="group" aria-label={t('Language')} style={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 10.5, marginBottom: 2 }}>
      {LANGS.map((l, i) => {
        const on = l.id === cur;
        return (
          <Fragment key={l.id}>
            {i > 0 && <span style={{ color: 'var(--border)' }}>|</span>}
            <button
              type="button"
              title={l.label}
              aria-pressed={on}
              disabled={busy}
              onClick={() => pick(l.id)}
              style={{ border: 0, background: 'none', padding: '2px 4px', fontSize: 'inherit', fontWeight: on ? 800 : 500, color: on ? 'var(--accent)' : 'var(--muted)', cursor: on ? 'default' : 'pointer' }}
            >
              {l.id.toUpperCase()}
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}

function NewProjectModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { meta } = useApp();
  const [name, setName] = useState('');
  const [theme, setTheme] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [audience, setAudience] = useState('kids');
  const [style, setStyle] = useState('kids-cartoon');
  const [trim, setTrim] = useState('8.5x11');
  const [pages, setPages] = useState(30);
  const { busy, run } = useAction();
  const sug = useAction();
  const [why, setWhy] = useState('');
  const [avoid, setAvoid] = useState<string[]>([]);
  const suggest = () =>
    sug.run(async () => {
      // whatever is typed in the theme becomes guidance ("something with cats", "Halloween"…)
      const hint = theme && !avoid.includes(theme) ? theme : undefined;
      const s = await api.suggestBook({ audience, style, trim, pages, hint, avoid });
      setTheme(s.theme);
      setName(s.name);
      setSubtitle(s.subtitle);
      setWhy(s.why);
      setAvoid((a) => [...a, s.theme, s.name]);
    });
  const create = () =>
    run(async () => {
      const p = await api.createProject({ name: name || theme || t('New book'), theme });
      await api.patchProject(p.id, { book: { title: name || theme, subtitle, theme, audience, style, trim, targetPages: pages } });
      onCreated(p.id);
    });
  return (
    <Modal
      title={t('New coloring book')}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button className="btn primary" disabled={busy || !(name || theme)} onClick={create}>
            {t('Create book')}
          </button>
        </>
      }
    >
      <div className="field">
        <label>
          <span>{t('Book theme')}</span>
          <button
            type="button"
            className="btn xs magic"
            disabled={sug.busy}
            onClick={suggest}
            title={t('Claude suggests a fresh niche (different from your books) that is safe regarding copyright and trademarks. Whatever is typed in the theme becomes guidance.')}
          >
            <Icon name="sparkle" /> {sug.busy ? t('thinking…') : avoid.length ? t('another idea') : t('suggest')}
          </button>
        </label>
        <input className="input" autoFocus placeholder={t('e.g. cute dinosaurs having fun, ocean animals, cozy cafés…')} value={theme} onChange={(e) => setTheme(e.target.value)} />
        {why ? (
          <div className="hint" style={{ color: 'var(--teal)' }}>💡 {why}</div>
        ) : (
          <div className="hint">{t('You can write in any language; Claude turns it into English prompts. Or click “suggest” (the typed text becomes guidance).')}</div>
        )}
      </div>
      <div className="field">
        <label>{t('Project name / working title')}</label>
        <input className="input" placeholder={t('e.g. Dinosaur Coloring Book')} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="hint">{t('No age in the title: the age range goes on the cover badge and in the subtitle.')}</div>
      </div>
      <div className="field">
        <label>{t('Subtitle')}</label>
        <input className="input" placeholder={t('e.g. 50 Cute and Easy Designs for Kids Ages 4-8')} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
      </div>
      <div className="grid2">
        <div className="field">
          <label>{t('Audience')}</label>
          <select className="select" value={audience} onChange={(e) => setAudience(e.target.value)}>
            {AUDIENCES.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{t('Trim size')}</label>
          <select className="select" value={trim} onChange={(e) => setTrim(e.target.value)}>
            {meta?.trims.map((tr) => (
              <option key={tr.id} value={tr.id}>
                {tr.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid2">
        <div className="field">
          <label>{t('Style')}</label>
          <select className="select" value={style} onChange={(e) => setStyle(e.target.value)}>
            {meta?.styles.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{t('No. of drawings')}</label>
          <input className="input" type="number" min={1} max={150} value={pages} onChange={(e) => setPages(Number(e.target.value))} />
        </div>
      </div>
    </Modal>
  );
}
