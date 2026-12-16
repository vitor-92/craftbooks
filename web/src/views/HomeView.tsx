import { api } from '../api';
import { go, useApp } from '../appState';
import { Icon } from '../components/ui';

const FLOW = [
  { c: 'var(--sun)', t: 'Tema & estilo', d: 'Defina público, formato KDP e estilo do traço.' },
  { c: 'var(--accent)', t: 'Referências', d: 'Envie imagens de referência; o Claude extrai o estilo.' },
  { c: 'var(--pink)', t: 'Páginas', d: 'O Claude planeja as cenas; o Codex (GPT Image) desenha cada uma.' },
  { c: 'var(--violet)', t: 'Capa', d: 'Arte colorida + lombada e contracapa calculadas.' },
  { c: 'var(--teal)', t: 'Anúncio', d: 'Título, descrição, 7 palavras-chave, categorias, preço.' },
  { c: 'var(--leaf)', t: 'PDFs KDP', d: 'Miolo e capa prontos para enviar ao KDP.' },
];

export function HomeView({ onCreate }: { onCreate: () => void }) {
  const { meta, jobs, reloadJobs, reloadMeta } = useApp();
  const codex = meta?.provider === 'codex';
  const acc = meta?.account;
  const accJob = jobs.find((j) => j.kind === 'account');
  return (
    <div className="main-inner">
      <div className="hero">
        <h1>ColorForge</h1>
        <p>
          Crie livros de colorir prontos para vender na Amazon: o <b>Codex</b> (sua assinatura ChatGPT) desenha, o <b>Claude</b> (rodando no seu PC)
          planeja e escreve, e o app monta os PDFs nas especificações do <b>KDP</b>.
        </p>
        <div className="flow">
          {FLOW.map((f, i) => (
            <div key={f.t}>
              <i style={{ color: f.c }}>{i + 1}</i>
              <b>{f.t}</b>
              <span>{f.d}</span>
            </div>
          ))}
        </div>
        <div className="row" style={{ marginTop: 22 }}>
          <button className="btn primary" onClick={onCreate}>
            <Icon name="plus" /> Criar livro
          </button>
          <button className="btn" onClick={() => go('docs/00-comece-aqui')}>
            <Icon name="book" /> Guia passo a passo
          </button>
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <h3>Conexões</h3>
          <div className="sub">Tudo roda pelas suas assinaturas, nos apps instalados neste PC.</div>
          <ul className="issues">
            <li className={meta?.claude ? 'ok' : 'error'}>
              <span className="dot" />
              <div>
                Claude Code: <span className="mono">{meta?.claude.cmd ?? '…'}</span>
              </div>
            </li>
            {codex ? (
              <li className={meta?.codex?.ok ? 'ok' : 'error'}>
                <span className="dot" />
                <div>
                  Imagens (Codex): {meta?.codex?.message ?? '…'}
                  {!meta?.codex?.ok && <> — abra o app Codex e faça login com sua conta ChatGPT.</>}
                </div>
              </li>
            ) : (
            <li className={acc?.credits != null ? 'ok' : 'warn'}>
              <span className="dot" />
              <div>
                EveryGen:{' '}
                {acc?.credits != null ? (
                  <>
                    conectada · <b>{acc.credits}</b> créditos {acc.plan ? `· plano ${acc.plan}` : ''}
                  </>
                ) : accJob?.status === 'error' ? (
                  <>{accJob.error}</>
                ) : (
                  'ainda não verificada'
                )}
              </div>
            </li>
            )}
          </ul>
          <div className="row" style={{ marginTop: 12 }}>
            <button
              className="btn sm"
              disabled={!codex && (accJob?.status === 'running' || accJob?.status === 'queued')}
              onClick={() => api.refreshAccount().then(codex ? reloadMeta : reloadJobs)}
            >
              <Icon name="refresh" /> {codex ? 'Verificar Codex' : accJob?.status === 'running' ? 'verificando…' : 'Verificar EveryGen'}
            </button>
            <button className="btn sm ghost" onClick={() => go('docs/01-instalacao-e-conexoes')}>
              Como conectar
            </button>
          </div>
        </div>
        <div className="card">
          <h3>Dicas rápidas</h3>
          <ul className="md" style={{ fontSize: 13, paddingLeft: 18, margin: 0 }}>
            <li>Comece com 1–2 páginas para validar o estilo antes de gerar o livro inteiro.</li>
            <li>Livros de colorir costumam ter 30–50 desenhos e são impressos só de um lado.</li>
            <li>Evite personagens/marcas de terceiros — o KDP bloqueia e pode encerrar a conta.</li>
            <li>No KDP, declare que as imagens foram geradas por IA (pergunta obrigatória).</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
