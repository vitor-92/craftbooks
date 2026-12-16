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

const TABS = [
  { id: 'livro', label: 'Livro' },
  { id: 'referencias', label: 'Referências' },
  { id: 'paginas', label: 'Páginas' },
  { id: 'capa', label: 'Capa' },
  { id: 'anuncio', label: 'Anúncio' },
  { id: 'revisao', label: 'Revisão' },
  { id: 'exportar', label: 'Exportar' },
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
  // recarrega o projeto quando algum job do projeto muda de status ou avança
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
    livro: !!(p.book.theme && p.book.author),
    referencias: !!p.book.styleNotes || p.references.length > 0,
    paginas: p.pages.length > 0 && p.pages.every((x) => x.status === 'approved'),
    capa: !!p.cover.image,
    anuncio: !!p.listing.description,
    revisao: reviewProgress(p, summary).done,
    exportar: p.exports.some((e) => e.kind === 'interior') && p.exports.some((e) => e.kind === 'cover'),
  } as Record<string, boolean>;

  const ready = p.pages.filter((x) => x.image).length;
  return (
    <ProjectContext.Provider value={{ p, set, patch, summary, jobs, startJob, reload }}>
      <div className="main-inner">
        <div className="ph">
          <div style={{ minWidth: 0 }}>
            <h1>{p.book.title || p.name}</h1>
            <div className="sub">
              {p.book.theme || 'sem tema'} · {p.book.trim}" · {ready}/{p.pages.length} páginas prontas
              {summary ? ` · ${summary.pageCount} pág. no PDF` : ''}
            </div>
          </div>
          <div className="spacer" />
          <DuplicateButton />
          <button className="btn sm ghost" onClick={() => api.openFolder(p.id)} title="Abrir pasta do projeto">
            <Icon name="folder" /> pasta
          </button>
          <DeleteButton id={p.id} name={p.name} />
        </div>
        <div className="steps">
          {TABS.map((t, i) => (
            <button key={t.id} className={`step ${tab === t.id ? 'active' : ''} ${done[t.id] ? 'ok' : ''}`} onClick={() => go(`b/${p.id}/${t.id}`)}>
              <span className="n">{done[t.id] && tab !== t.id ? <Icon name="check" size={13} /> : i + 1}</span>
              {t.label}
            </button>
          ))}
        </div>
        <ErrorBoundary resetKey={tab}>
        {tab === 'livro' && <BookTab />}
        {tab === 'referencias' && <RefsTab />}
        {tab === 'paginas' && <PagesTab />}
        {tab === 'capa' && <CoverTab />}
        {tab === 'anuncio' && <ListingTab />}
        {tab === 'revisao' && <ReviewTab />}
        {tab === 'exportar' && <ExportTab />}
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
      title="Novo livro com o mesmo estilo, formato e referências (sem páginas) — ideal para séries"
      onClick={() => {
        const theme = prompt('Tema do novo livro da série:', p.book.theme);
        if (theme == null) return;
        const name = prompt('Nome do novo projeto:', `${p.name} 2`);
        if (!name) return;
        run(() => api.duplicate(p.id, name, theme)).then((np) => {
          if (!np) return;
          reloadProjects();
          go(`b/${np.id}/livro`);
        });
      }}
    >
      <Icon name="copy" /> duplicar
    </button>
  );
}

function DeleteButton({ id, name }: { id: string; name: string }) {
  const { reloadProjects } = useApp();
  return (
    <button
      className="btn sm ghost danger"
      onClick={async () => {
        if (!confirm(`Excluir o projeto "${name}" e todos os arquivos dele? Não dá para desfazer.`)) return;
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
        {active ? `${active} tarefa(s) em andamento` : 'Tarefas concluídas'}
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

// ------------------------------------------------------------------ aba Livro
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
            <h3>Sobre o livro</h3>
            <div className="sub">Conteúdo do livro em inglês (venda na amazon.com).</div>
          </div>
          <TextField label="Tema" value={b.theme} onSave={(v) => setBook({ theme: v })} placeholder="ex.: cute baby animals in a magical forest" />
          <div className="grid2">
            <TextField label="Título (vai na capa e folha de rosto)" value={b.title} onSave={(v) => setBook({ title: v })} hint="Sem idade/público: isso vai no selo da capa e no subtítulo." />
            <TextField label="Autor / marca" value={b.author} onSave={(v) => setBook({ author: v })} placeholder="ex.: Sunny Crayon Press" hint="Pode ser um pseudônimo/marca editorial." />
          </div>
          <TextField label="Subtítulo" value={b.subtitle} onSave={(v) => setBook({ subtitle: v })} placeholder="ex.: 50 Cute and Easy Designs for Kids Ages 4-8" />
          <div className="grid2">
            <div className="field">
              <label>Público</label>
              <select className="select" value={b.audience} onChange={(e) => setBook({ audience: e.target.value })}>
                <option value="toddlers">Crianças pequenas (2–5)</option>
                <option value="kids">Crianças (4–8)</option>
                <option value="teens">Pré-adolescentes/teens</option>
                <option value="adults">Adultos</option>
              </select>
            </div>
            <div className="field">
              <label>Faixa etária (selo da capa)</label>
              <input className="input" key={b.ageRange} defaultValue={b.ageRange} placeholder="ex.: 4-8 (vazio = sem selo)" onBlur={(e) => e.target.value.trim() !== b.ageRange && setBook({ ageRange: e.target.value.trim() })} />
            </div>
          </div>
          <div className="grid2">
            <div className="field">
              <label>Nº de desenhos (meta)</label>
              <input className="input" type="number" min={1} max={200} defaultValue={b.targetPages} onBlur={(e) => setBook({ targetPages: Number(e.target.value) })} />
            </div>
            <div className="field">
              <label>Ano (copyright)</label>
              <input className="input" type="number" defaultValue={b.year} onBlur={(e) => setBook({ year: Number(e.target.value) })} />
            </div>
          </div>
        </div>

        <div className="card">
          <h3>Estilo do traço</h3>
          <div className="sub">Base do prompt de todas as páginas. Ajuste fino vem das referências.</div>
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
            <h3>Páginas extras do miolo</h3>
            <div className="sub">Cada desenho fica numa página da direita, com o verso em branco (padrão para não manchar).</div>
          </div>
          <div className="grid2">
            {(
              [
                ['titlePage', 'Folha de rosto (título)'],
                ['copyrightPage', 'Página de copyright (com aviso de IA)'],
                ['belongsTo', '"This book belongs to"'],
                ['testColors', 'Página "Test your colors"'],
                ['thankYou', 'Página final "Thank you" (pede review)'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="check">
                <input type="checkbox" checked={!!b.extras[k]} onChange={(e) => setBook({ extras: { [k]: e.target.checked } })} />
                {label}
              </label>
            ))}
          </div>
          <TextField label="Texto discreto no verso das páginas (opcional)" value={b.extras.backText} onSave={(v) => setBook({ extras: { backText: v } })} placeholder="ex.: Tip: place a sheet of paper behind this page before coloring." />
        </div>
      </div>

      <div className="stack">
        <div className="card stack">
          <div>
            <h3>Formato KDP</h3>
            <div className="sub">Paperback, tinta preta, papel branco.</div>
          </div>
          <div className="field">
            <label>Tamanho (trim)</label>
            <select className="select" value={b.trim} onChange={(e) => setBook({ trim: e.target.value })}>
              {meta?.trims.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                  {t.note ? ` — ${t.note}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid2">
            <div className="field">
              <label>Papel</label>
              <select className="select" value={b.paper} onChange={(e) => setBook({ paper: e.target.value })}>
                <option value="white">Branco (recomendado)</option>
                <option value="cream">Creme</option>
              </select>
            </div>
            <div className="field">
              <label>Margem de segurança</label>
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
              Com sangria (bleed)
              <div className="hint">Só se o desenho encosta na borda. Para colorir, normalmente <b>sem</b> sangria.</div>
            </span>
          </label>
          <label className="check">
            <input type="checkbox" checked={b.lineThreshold} onChange={(e) => setBook({ lineThreshold: e.target.checked })} />
            <span>
              Converter para preto e branco puro
              <div className="hint">Remove cinzas e sombras que a IA às vezes coloca. Vale para as próximas imagens.</div>
            </span>
          </label>
        </div>
        {summary && <SummaryCard s={summary} />}
      </div>
    </div>
  );
}

/** Aviso de propriedade intelectual (termos de marca/personagem encontrados). */
export function IpBanner({ filter }: { filter?: (where: string) => boolean }) {
  const { summary } = useProject();
  const hits = (summary?.ip ?? []).filter((h) => !filter || filter(h.where));
  if (!hits.length) return null;
  const errors = hits.filter((h) => h.level === 'error');
  return (
    <div className="card" style={{ borderColor: errors.length ? 'var(--pink)' : 'var(--sun)', marginBottom: 14, padding: 14 }}>
      <b style={{ color: errors.length ? 'var(--pink)' : 'var(--sun)' }}>
        ⚠ {errors.length ? 'Possível violação de direitos autorais/marca' : 'Termos que o KDP não aceita nos metadados'}
      </b>
      <ul className="hint" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
        {hits.map((h, i) => (
          <li key={i}>
            “{h.term}” em <b>{h.where}</b> ({h.kind})
          </li>
        ))}
      </ul>
      <div className="hint" style={{ marginTop: 6 }}>
        Troque por algo original/genérico. Veja <a href="#/docs/08-regras-direitos-e-ia">Regras, direitos autorais e IA</a>.
      </div>
    </div>
  );
}

export function SummaryCard({ s }: { s: Summary }) {
  const { p, patch } = useProject();
  const sg = s.suggested;
  return (
    <div className="card">
      <h3>Números do livro</h3>
      <div className="sub">Atualiza conforme as páginas ficam prontas.</div>
      <div className="stats">
        <div className="stat"><div className="k">Páginas PDF</div><div className="v">{s.pageCount}</div></div>
        <div className="stat"><div className="k">Desenhos</div><div className="v">{s.drawings}</div></div>
        <div className="stat"><div className="k">Lombada</div><div className="v">{inch(s.spineIn)}</div></div>
        <div className="stat"><div className="k">Capa (PDF)</div><div className="v" style={{ fontSize: 15 }}>{inch(s.cover.w)} × {inch(s.cover.h, 2)}</div></div>
        <div className="stat"><div className="k">Impressão</div><div className="v">{usd(s.royalty.cost)}</div></div>
        <div className="stat"><div className="k">Preço mín.</div><div className="v">{usd(s.royalty.minPrice)}</div></div>
        <div className="stat"><div className="k">Royalty {Math.round((s.royalty.rate ?? 0.6) * 100)}% @ {usd(p.listing.price || 0)}</div><div className={`v ${s.royalty.amazon > 0 ? 'good' : 'bad'}`}>{usd(s.royalty.amazon)}</div></div>
        <div className="stat"><div className="k">Margem interna</div><div className="v">{inch(s.gutterIn)}</div></div>
      </div>
      {s.earnings && <EarningsBlock e={p.listing.price ? s.earnings.current : s.earnings.suggested} isSuggested={!p.listing.price} />}
      {sg && (
        <div className="price-suggest">
          <div>
            <div className="k">Preço sugerido (amazon.com)</div>
            <div className="v">{usd(sg.price)}</div>
            <div className="hint">
              Faixa {usd(sg.low)} – {usd(sg.high)} · royalty {usd(sg.royalty)}/venda ({Math.round(sg.rate * 100)}%)
              <br />
              {sg.basis === 'custo' ? 'Puxado pelo custo de impressão (garante ~US$ 1 de royalty).' : `Faixa de mercado para ${sg.drawings} desenhos (${sg.pages} pág.).`}
              {sg.price < sg.threshold.price && (
                <>
                  <br />
                  <span style={{ color: 'var(--teal)' }}>
                    Em {usd(sg.threshold.price)}+ o KDP paga 60%: {usd(sg.threshold.royalty)}/venda. Vale com mais desenhos (até ~50 o custo de impressão não muda).
                  </span>
                </>
              )}
            </div>
          </div>
          {p.listing.price !== sg.price && (
            <button className="btn xs" onClick={() => patch({ listing: { price: sg.price } })} title="Usa esse preço no anúncio">
              usar
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Cascata por venda: do preço na Amazon até o que cai na conta, em reais. */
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
      <div className="k">Quanto você ganha por venda{isSuggested ? ' (no preço sugerido)' : ''}</div>
      <Row k="Preço de venda (amazon.com)" v={usd(e.price)} />
      <Row k={`Parte da Amazon (${pct(1 - e.rate)})`} v={neg(e.amazonFee)} cls="minus" sub={e.rate < 0.6 ? 'abaixo de US$ 9,99 o KDP paga 50%' : undefined} />
      <Row k="Custo de impressão" v={neg(e.printCost)} cls="minus" />
      <Row k="Lucro bruto (royalty)" v={usd(e.gross)} cls={`total ${e.gross > 0 ? 'good' : 'bad'}`} />
      <Row k={`Retenção de imposto dos EUA (${pct(e.finance.usWithholding)})`} v={neg(e.withholding)} cls="minus" sub="Brasil não tem tratado com os EUA" />
      <Row k="Lucro líquido" v={usd(e.netUsd)} cls="total" />
      <Row
        k={`Câmbio ${e.fx.rate.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
        v={`− ${brl(e.fxLoss)}`}
        cls="minus"
        sub={`${e.fx.source === 'auto' ? 'cotação do dia' : 'cotação manual (Config)'} · ${pct(e.finance.fxSpread)} de perda na conversão (estimativa)`}
      />
      {e.finance.brIncomeTax > 0 && (
        <Row
          k={`IR no Brasil · carnê-leão (${pct(e.finance.brIncomeTax)})`}
          v={e.brTax > 0 ? `− ${brl(e.brTax)}` : brl(0)}
          cls="minus"
          sub={`${brl(e.brTaxDue)} devido − ${brl(e.brCredit)} já pago nos EUA (compensação)${e.brTax > 0 ? '' : ' = nada a pagar'}`}
        />
      )}
      <Row k="Cai na sua conta" v={brl(e.brl)} cls={`final ${e.brl > 0 ? 'good' : 'bad'}`} />
      <div className="earn-proj">
        <span>
          Com{' '}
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
          vendas/mês
        </span>
        <b>{brl(e.brl * sales)}/mês</b>
      </div>
      <div className="hint">
        {e.finance.brIncomeTax > 0
          ? 'Mesmo sem IR a pagar, declare o royalty no carnê-leão com a compensação. '
          : 'IR no Brasil (carnê-leão) não calculado; o pago nos EUA pode ser compensado. '}
        Ajuste em <a href="#/config">Config</a> · <a href="#/docs/03-conta-kdp-e-impostos">impostos</a>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ aba Referências
function RefTile({ r, attached }: { r: Reference; attached: boolean }) {
  const { p, set } = useProject();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="ref">
      <a href={fileUrl(p.id, `refs/${r.file}`)} target="_blank" rel="noreferrer">
        <img src={fileUrl(p.id, `refs/${r.file}`, 360)} alt={r.original} />
      </a>
      {r.generated && <span className="chip ai-tag">IA · Codex</span>}
      <div className="pbody">
        <input className="input" style={{ fontSize: 12, padding: '5px 8px' }} placeholder="nota (o que observar)" defaultValue={r.note} onBlur={(e) => e.target.value !== r.note && api.patchRef(p.id, r.id, e.target.value).then(set)} />
        {confirming ? (
          <div className="row between" style={{ marginTop: 6 }}>
            <span className="hint" style={{ color: 'var(--pink)' }}>Apagar esta referência?</span>
            <div className="row" style={{ gap: 4 }}>
              <button className="btn xs danger" onClick={() => api.deleteRef(p.id, r.id).then(set)}>
                Apagar
              </button>
              <button className="btn xs ghost" onClick={() => setConfirming(false)}>
                Não
              </button>
            </div>
          </div>
        ) : (
          <div className="row between" style={{ marginTop: 6 }}>
            <span className="chip outline">{attached ? 'anexada' : 'só análise'}</span>
            <button className="btn xs ghost danger" title="Apagar referência" onClick={() => setConfirming(true)}>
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
  // quantas ainda estão sendo desenhadas (placeholders na grade)
  const pending = genJobs.reduce((n, j) => n + Math.max(0, Number(j.params?.count ?? 0) - j.log.filter((l) => /[✔✖] referência/.test(l)).length), 0);
  const codexOk = !!meta?.codex?.ok;
  return (
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ alignItems: 'flex-start', gap: 16 }}>
          <div>
            <h3>Imagens de referência</h3>
            <div className="sub">
              Envie exemplos do estilo que você quer (rascunhos seus, personagem próprio) ou gere com o Codex. O Claude analisa o estilo e as referências também são anexadas
              (até 3) a cada geração como guia de estilo. Não use personagens de terceiros.
            </div>
          </div>
          <div className="row" style={{ gap: 6, flexShrink: 0 }}>
            <select className="select" style={{ width: 'auto', padding: '6px 8px' }} value={genCount} onChange={(e) => setGenCount(Number(e.target.value))} title="Quantas imagens gerar">
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'imagem' : 'imagens'}
                </option>
              ))}
            </select>
            <button
              className="btn magic"
              disabled={!codexOk || !(p.book.theme || p.book.title)}
              title={!codexOk ? 'Codex não conectado (veja Config)' : 'Gera referências de estilo a partir do tema, estilo e público do livro'}
              onClick={() => startJob('generate-refs', { count: genCount }, `Codex gerando ${genCount} referência(s)…`)}
            >
              <Icon name="sparkle" /> Gerar com Codex
            </button>
          </div>
        </div>
        <DropZone onFiles={(fs) => run(() => api.uploadRefs(p.id, fs).then(set), `${fs.length} referência(s) adicionada(s)`)}>
          <Icon name="upload" size={26} />
          <div style={{ marginTop: 6 }}>{busy ? 'Enviando…' : 'Arraste imagens aqui ou clique para escolher'}</div>
        </DropZone>
        {(p.references.length > 0 || pending > 0) && (
          <div className="refs" style={{ marginTop: 14 }}>
            {p.references.map((r, i) => (
              <RefTile key={r.id} r={r} attached={i < 3} />
            ))}
            {Array.from({ length: pending }, (_, i) => (
              <div key={`pending-${i}`} className="ref pending">
                <div>
                  <span className="dot pulse" style={{ color: 'var(--violet)' }} /> Codex desenhando…
                  <div className="hint">~45 s por imagem</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card stack">
        <div className="row between">
          <div>
            <h3>Notas de estilo</h3>
            <div className="sub" style={{ margin: 0 }}>Entram em todos os prompts de imagem. Edite à vontade (em inglês).</div>
          </div>
          <button className="btn magic" disabled={!p.references.length || analyzing} onClick={() => startJob('analyze-refs', {}, 'Claude analisando as referências…')}>
            <Icon name="sparkle" /> {analyzing ? 'Analisando…' : 'Analisar estilo com Claude'}
          </button>
        </div>
        <TextField multiline rows={4} value={p.book.styleNotes} onSave={(v) => patch({ book: { styleNotes: v } })} placeholder="ex.: thick uniform outlines, chibi proportions with big heads, simple rounded shapes, sparse background with clouds and grass" />
        {last && (
          <div className="stack" style={{ gap: 8 }}>
            {last.suggestedPreset && last.suggestedPreset !== p.book.style && (
              <div className="row">
                <span className="hint">Estilo sugerido: <b>{last.suggestedPreset}</b></span>
                <button className="btn xs" onClick={() => patch({ book: { style: last.suggestedPreset } })}>usar</button>
              </div>
            )}
            {last.subjects?.length > 0 && <div className="hint">Assuntos vistos: {last.subjects.join(', ')}</div>}
            {last.warnings?.length > 0 && <div className="perr">⚠ {last.warnings.join(' · ')}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
