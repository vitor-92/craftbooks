import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppCtx, go, useApp, useRoute } from './appState';
import { api, type Job, type Meta, type ProjectSummaryItem } from './api';
import { ErrorBoundary, Icon, Modal, useAction } from './components/ui';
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

  const reloadMeta = useCallback(() => void api.meta().then(setMeta).catch(() => {}), []);
  const reloadProjects = useCallback(() => void api.projects().then(setProjects).catch(() => {}), []);
  const reloadJobs = useCallback(() => void api.jobs().then(setJobs).catch(() => {}), []);

  useEffect(() => {
    reloadMeta();
    reloadProjects();
    reloadJobs();
  }, [reloadMeta, reloadProjects, reloadJobs]);

  const active = jobs.filter((j) => j.status === 'running' || j.status === 'queued');
  // polling: rápido com tarefas ativas, lento sem
  useEffect(() => {
    const t = setInterval(reloadJobs, active.length ? 2000 : 10000);
    return () => clearInterval(t);
  }, [active.length, reloadJobs]);
  // quando um job termina, recarrega lista/meta (créditos)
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
  const credits = meta?.account?.credits;
  const codex = meta?.provider === 'codex';

  return (
    <AppCtx.Provider value={state}>
      <div className={`app ${showList ? '' : 'no-list'}`}>
        <nav className="rail">
          <div className="logo" title="ColorForge">CF</div>
          <RailBtn icon="crayon" label="Colorir" active={showList} onClick={() => go('')} />
          <RailBtn icon="puzzle" label="Atividades" soon />
          <RailBtn icon="notebook" label="Diários" soon />
          <div className="rail-sep" />
          <RailBtn icon="book" label="Guia KDP" active={section === 'docs'} onClick={() => go('docs')} />
          <RailBtn icon="queue" label="Fila" active={section === 'queue'} badge={active.length} onClick={() => go('queue')} />
          <div className="rail-spacer" />
          <RailBtn icon="gear" label="Config" active={section === 'config'} onClick={() => go('config')} />
          {codex ? (
            <button className="credits" title={`Imagens pelo Codex — ${meta?.codex?.message ?? ''}. Clique para verificar.`} onClick={() => api.refreshAccount().then(reloadMeta)}>
              <b style={{ color: meta?.codex?.ok ? 'var(--leaf)' : 'var(--pink)', fontSize: 12 }}>● Codex</b>
              {meta?.codex?.ok ? 'conectado' : 'sem login'}
            </button>
          ) : (
            <button className="credits" title="Créditos EveryGen — clique para atualizar" onClick={() => api.refreshAccount().then(reloadJobs)}>
              <b>{credits ?? '—'}</b>créditos
            </button>
          )}
        </nav>

        {showList && (
          <aside className="list">
            <div className="list-head">
              <div className="section-label" style={{ padding: 0 }}>
                Livros de colorir
              </div>
              <button className="btn sm" onClick={() => setCreating(true)}>
                <Icon name="plus" /> novo
              </button>
            </div>
            <div style={{ padding: '4px 16px 8px' }}>
              <input className="input" placeholder="filtrar (título ou tema)" value={filter} onChange={(e) => setFilter(e.target.value)} />
            </div>
            <div className="list-scroll">
              <div className="section-label">Meus projetos · {projects.length}</div>
              {filtered.map((p) => (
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
              {!projects.length && <div className="empty" style={{ margin: 6 }}>Nenhum livro ainda.<br />Clique em “+ novo”.</div>}
            </div>
          </aside>
        )}

        <main className="main">
          <ErrorBoundary resetKey={route.join('/')}>
          {section === 'b' && projectId ? (
            <ProjectView key={projectId} id={projectId} tab={route[2] ?? 'livro'} />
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
            go(`b/${id}/livro`);
          }}
        />
      )}
    </AppCtx.Provider>
  );
}

function RailBtn({ icon, label, active, soon, badge, onClick }: { icon: string; label: string; active?: boolean; soon?: boolean; badge?: number; onClick?: () => void }) {
  return (
    <button className={`rail-btn ${active ? 'active' : ''} ${soon ? 'soon' : ''}`} onClick={soon ? undefined : onClick} title={soon ? `${label} — em breve` : label}>
      <Icon name={icon} />
      {label}
      {!!badge && <span className="badge">{badge}</span>}
    </button>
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
      // o que estiver digitado no tema vira direcionamento ("algo com gatos", "Halloween"…)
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
      const p = await api.createProject({ name: name || theme || 'Novo livro', theme });
      await api.patchProject(p.id, { book: { title: name || theme, subtitle, theme, audience, style, trim, targetPages: pages } });
      onCreated(p.id);
    });
  return (
    <Modal
      title="Novo livro de colorir"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={busy || !(name || theme)} onClick={create}>
            Criar livro
          </button>
        </>
      }
    >
      <div className="field">
        <label>
          <span>Tema do livro</span>
          <button type="button" className="btn xs magic" disabled={sug.busy} onClick={suggest} title="O Claude sugere um nicho novo (diferente dos seus livros) e seguro quanto a direitos autorais/marcas. O que estiver escrito no tema vira direcionamento.">
            <Icon name="sparkle" /> {sug.busy ? 'pensando…' : avoid.length ? 'outra ideia' : 'sugerir'}
          </button>
        </label>
        <input className="input" autoFocus placeholder="ex.: cute dinosaurs having fun, ocean animals, cozy cafés…" value={theme} onChange={(e) => setTheme(e.target.value)} />
        {why ? (
          <div className="hint" style={{ color: 'var(--teal)' }}>💡 {why}</div>
        ) : (
          <div className="hint">Pode escrever em português; o Claude transforma em prompts em inglês. Ou clique em “sugerir” (o texto digitado vira direcionamento).</div>
        )}
      </div>
      <div className="field">
        <label>Nome do projeto / título provisório</label>
        <input className="input" placeholder="ex.: Dinosaur Coloring Book" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="hint">Sem idade no título: a faixa etária vai no selo da capa e no subtítulo.</div>
      </div>
      <div className="field">
        <label>Subtítulo</label>
        <input className="input" placeholder="ex.: 50 Cute and Easy Designs for Kids Ages 4-8" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
      </div>
      <div className="grid2">
        <div className="field">
          <label>Público</label>
          <select className="select" value={audience} onChange={(e) => setAudience(e.target.value)}>
            <option value="toddlers">Crianças pequenas (2–5)</option>
            <option value="kids">Crianças (4–8)</option>
            <option value="teens">Pré-adolescentes/teens</option>
            <option value="adults">Adultos</option>
          </select>
        </div>
        <div className="field">
          <label>Formato (trim)</label>
          <select className="select" value={trim} onChange={(e) => setTrim(e.target.value)}>
            {meta?.trims.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid2">
        <div className="field">
          <label>Estilo</label>
          <select className="select" value={style} onChange={(e) => setStyle(e.target.value)}>
            {meta?.styles.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Nº de desenhos</label>
          <input className="input" type="number" min={1} max={150} value={pages} onChange={(e) => setPages(Number(e.target.value))} />
        </div>
      </div>
    </Modal>
  );
}
