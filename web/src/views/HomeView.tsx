import { api } from '../api';
import { go, useApp } from '../appState';
import { Icon } from '../components/ui';
import { t } from '../i18n';

const FLOW = [
  { c: 'var(--sun)', t: t('Theme & style'), d: t('Set the audience, KDP trim size and line style.') },
  { c: 'var(--accent)', t: t('References'), d: t('Upload reference images; Claude extracts the style.') },
  { c: 'var(--pink)', t: t('Pages'), d: t('Claude plans the scenes; Codex (GPT Image) draws each one.') },
  { c: 'var(--violet)', t: t('Cover'), d: t('Color artwork + calculated spine and back cover.') },
  { c: 'var(--teal)', t: t('Listing'), d: t('Title, description, 7 keywords, categories, price.') },
  { c: 'var(--leaf)', t: t('KDP PDFs'), d: t('Interior and cover ready to upload to KDP.') },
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
          {t('Create coloring books ready to sell on Amazon: Codex (your ChatGPT subscription) draws, Claude (running on your PC) plans and writes, and the app builds the PDFs to KDP specifications.')
            .split(/(Codex|Claude|KDP)/)
            .map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}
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
            <Icon name="plus" /> {t('Create book')}
          </button>
          <button className="btn" onClick={() => go('docs/00-start-here')}>
            <Icon name="book" /> {t('Step-by-step guide')}
          </button>
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <h3>{t('Connections')}</h3>
          <div className="sub">{t('Everything runs on your subscriptions, through the apps installed on this PC.')}</div>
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
                  {t('Images (Codex):')} {meta?.codex?.message ?? '…'}
                  {!meta?.codex?.ok && <> — {t('open the Codex app and sign in with your ChatGPT account.')}</>}
                </div>
              </li>
            ) : (
            <li className={acc?.credits != null ? 'ok' : 'warn'}>
              <span className="dot" />
              <div>
                EveryGen:{' '}
                {acc?.credits != null ? (
                  <>
                    {t('signed in')} · <b>{acc.credits}</b> {t('credits')} {acc.plan ? `· ${t('plan {plan}', { plan: acc.plan })}` : ''}
                  </>
                ) : accJob?.status === 'error' ? (
                  <>{accJob.error}</>
                ) : (
                  t('not checked yet')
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
              <Icon name="refresh" /> {codex ? t('Check Codex') : accJob?.status === 'running' ? t('checking…') : t('Check EveryGen')}
            </button>
            <button className="btn sm ghost" onClick={() => go('docs/01-install-and-connections')}>
              {t('How to connect')}
            </button>
          </div>
        </div>
        <div className="card">
          <h3>{t('Quick tips')}</h3>
          <ul className="md" style={{ fontSize: 13, paddingLeft: 18, margin: 0 }}>
            <li>{t('Start with 1–2 pages to validate the style before generating the whole book.')}</li>
            <li>{t('Coloring books usually have 30–50 drawings and are printed on one side only.')}</li>
            <li>{t('Avoid third-party characters/brands — KDP blocks them and may close the account.')}</li>
            <li>{t('On KDP, declare that the images were AI-generated (required question).')}</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
