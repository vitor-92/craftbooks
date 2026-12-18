import { useEffect, useState } from 'react';
import { api, type AppConfig } from '../api';
import { go, useApp } from '../appState';
import { Icon, useAction } from '../components/ui';
import { LANGS, applyLang, getLang, locale, t, type Lang } from '../i18n';

export function ConfigView() {
  const { meta, reloadJobs, reloadMeta } = useApp();
  const [cfg, setCfg] = useState<AppConfig | null>(null);
  const { busy, run } = useAction();
  const langAction = useAction();
  useEffect(() => void api.config().then(setCfg), []);
  if (!cfg) return null;
  const set = (patch: Partial<AppConfig>) => setCfg({ ...cfg, ...patch });
  const pc = cfg.printCost;
  const fin = { usWithholding: 0.3, fxSpread: 0.02, brIncomeTax: 0, usdBrlFallback: 5.5, ...(cfg.finance ?? {}) };
  const setFin = (f: Partial<typeof fin>) => set({ finance: { ...fin, ...f } });
  const models = (meta?.capabilities?.models as { id: string; name?: string }[] | undefined) ?? [];
  // the language is saved on its own right away (the page reloads to apply it)
  const changeLang = (lang: Lang) =>
    langAction.run(async () => {
      await api.saveConfig({ language: lang });
      applyLang(lang);
    });

  return (
    <div className="main-inner" style={{ maxWidth: 980 }}>
      <div className="ph">
        <div>
          <h1>{t('Settings')}</h1>
          <div className="sub">{t('Saved in data/config.json.')}</div>
        </div>
        <div className="spacer" />
        <button className="btn primary" disabled={busy} onClick={() => run(() => api.saveConfig(cfg).then(setCfg).then(reloadMeta), t('Settings saved'))}>
          <Icon name="check" /> {t('Save')}
        </button>
      </div>
      <div className="crayon-line" />

      <div className="stack">
        <div className="card">
          <h3>{t('Language')}</h3>
          <div className="sub">{t('Language of the app, the guide and the job logs. Book content is always in English (amazon.com).')}</div>
          <div className="field" style={{ maxWidth: 320, marginBottom: 0 }}>
            <select className="select" value={getLang()} disabled={langAction.busy} onChange={(e) => changeLang(e.target.value as Lang)}>
              {LANGS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="card">
          <h3>{t('Image generator')}</h3>
          <div className="sub">{t('Who draws the pages and the cover.')}</div>
          <div className="presets" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginBottom: 14 }}>
            <button className={`preset ${cfg.imageProvider === 'codex' ? 'on' : ''}`} onClick={() => set({ imageProvider: 'codex' })}>
              <b>{t('Codex (recommended)')}</b>
              <span>{t('GPT Image through your ChatGPT subscription, no extra credits. Respects the plan usage limits.')}</span>
            </button>
            <button className={`preset ${cfg.imageProvider === 'everygen' ? 'on' : ''}`} onClick={() => set({ imageProvider: 'everygen' })}>
              <b>EveryGen AI</b>
              <span>{t('Many models via MCP (Claude), charges credits per image. Needs OAuth in Claude Code.')}</span>
            </button>
          </div>
          {cfg.imageProvider === 'codex' && (
            <div className="grid3">
              <Field label={t('Path to codex.exe')} value={cfg.codexPath} onChange={(v) => set({ codexPath: v })} hint={meta?.codex?.exe ? `auto → ${meta.codex.exe.replace(/^.*WindowsApps\\/, '…\\')}` : t('"auto" = detect the Codex app')} />
              <Field label={t('Codex model (optional)')} value={cfg.codexModel} onChange={(v) => set({ codexModel: v })} hint={t('empty = Codex default')} />
              <NumField label={t('Pages in parallel')} value={cfg.codexParallel} onChange={(v) => set({ codexParallel: v })} hint={t('2–4; faster, but uses up the plan limit sooner')} />
            </div>
          )}
          {meta?.codex && (
            <div className="hint" style={{ marginTop: 10, color: meta.codex.ok ? 'var(--leaf)' : 'var(--pink)' }}>
              ● {meta.codex.message}
            </div>
          )}
          {!!meta?.codex?.accounts?.length && (
            <div className="hint" style={{ marginTop: 8 }}>
              {t('Accounts used in order (when one hits the limit, the next one takes over; new Orca accounts are added automatically):')}
              <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                {meta.codex.accounts.map((a, i) => (
                  <li key={i}>
                    {a.label} {a.plan ? `(${a.plan})` : ''}{' '}
                    {a.limitedUntil ? (
                      <span style={{ color: 'var(--pink)' }}>· {t('limited until {time}', { time: new Date(a.limitedUntil).toLocaleString(locale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) })}</span>
                    ) : (
                      <span style={{ color: 'var(--leaf)' }}>· {t('available')}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="card">
          <h3>Claude Code (local)</h3>
          <div className="sub">
            {t('The app calls')} <span className="mono">claude</span> {t('in headless mode. Found:')} <span className="mono">{meta?.claude.cmd}</span>
          </div>
          <div className="grid3">
            <Field label={t('Executable path')} value={cfg.claudePath} onChange={(v) => set({ claudePath: v })} hint={t('"claude" = detect automatically')} />
            <Field label={t('Model for text (planning, listing)')} value={cfg.claudeModel} onChange={(v) => set({ claudeModel: v })} hint={t('sonnet · opus · haiku · or full id')} />
            <Field label={t('Model that drives EveryGen')} value={cfg.claudeAgentModel} onChange={(v) => set({ claudeAgentModel: v })} hint={t('sonnet is fast and good enough')} />
          </div>
        </div>

        <div className="card" style={cfg.imageProvider === 'everygen' ? undefined : { opacity: 0.55 }}>
          <h3>EveryGen AI (MCP){cfg.imageProvider === 'everygen' ? '' : ` — ${t('inactive')}`}</h3>
          <div className="sub">
            {t('MCP server')} <span className="mono">{cfg.everygenServer}</span> → https://everygen-ai.com/api/mcp. {t('OAuth authentication is done in Claude Code')} (<span className="mono">/mcp</span>).
          </div>
          <div className="grid3">
            <Field label={t('MCP server name')} value={cfg.everygenServer} onChange={(v) => set({ everygenServer: v })} />
            <div className="field">
              <label>{t('Preferred image model')}</label>
              <input className="input" list="models" value={cfg.imageModel} placeholder={t('(Claude chooses)')} onChange={(e) => set({ imageModel: e.target.value })} />
              <datalist id="models">
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </datalist>
              <div className="hint">{models.length ? t('{n} models detected', { n: models.length }) : t('Click “Check account” to list the models.')}</div>
            </div>
            <NumField label={t('Max credits per image')} value={cfg.maxCreditsPerImage} onChange={(v) => set({ maxCreditsPerImage: v })} hint={meta?.capabilities?.creditsPerImage ? t('current quote: {n}/image', { n: meta.capabilities.creditsPerImage }) : undefined} />
            <NumField label={t('Pages per batch (per Claude session)')} value={cfg.batchSize} onChange={(v) => set({ batchSize: v })} hint={t('bigger batches = less overhead')} />
            <NumField label={t('Batches in parallel')} value={cfg.concurrency} onChange={(v) => set({ concurrency: v })} />
            <NumField label={t('Timeout per job (min)')} value={cfg.timeoutMinutes} onChange={(v) => set({ timeoutMinutes: v })} />
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn sm" onClick={() => api.refreshAccount().then(reloadJobs).then(() => go('queue'))}>
              <Icon name="refresh" /> {t('Check account and models')}
            </button>
            {meta?.account?.checkedAt && <span className="hint">{t('Last check: {when}', { when: new Date(meta.account.checkedAt).toLocaleString(locale()) })}</span>}
          </div>
        </div>

        <div className="card">
          <h3>{t('Taxes and exchange (what reaches your account)')}</h3>
          <div className="sub">{t('Used in “Book numbers”. The dollar rate is fetched automatically; the manual one only applies when offline.')}</div>
          <div className="grid2">
            <NumField label={t('US withholding (%)')} step={1} value={Math.round(fin.usWithholding * 100)} onChange={(v) => setFin({ usWithholding: v / 100 })} hint={t('30% for residents of Brazil (no tax treaty).')} />
            <NumField label={t('Exchange loss (%)')} step={0.5} value={Math.round(fin.fxSpread * 1000) / 10} onChange={(v) => setFin({ fxSpread: v / 100 })} hint={t('USD→BRL conversion spread. Estimate.')} />
            <NumField label={t('Brazilian income tax to deduct (%)')} step={0.5} value={Math.round(fin.brIncomeTax * 1000) / 10} onChange={(v) => setFin({ brIncomeTax: v / 100 })} hint={t('Carnê-leão (up to 27.5%). Tax withheld in the US is credited; 0 = do not calculate.')} />
            <NumField label={t('Manual rate (R$ per US$)')} step={0.01} value={fin.usdBrlFallback} onChange={(v) => setFin({ usdBrlFallback: v })} hint={t('Used if the automatic rate fails.')} />
          </div>
        </div>

        <div className="card">
          <h3>{t('KDP printing costs (amazon.com, black and white)')}</h3>
          <div className="sub">{t('Used in the royalty calculator. Check the official KDP calculator if Amazon changes the table.')}</div>
          <div className="grid2">
            {(['regular', 'large'] as const).map((k) => (
              <div key={k} className="stack" style={{ gap: 8 }}>
                <b style={{ fontSize: 13 }}>{k === 'regular' ? t('Regular trim (up to 6.12" × 9")') : t('Large trim (8.5×11, 8.5×8.5, 8×10…)')}</b>
                <div className="grid2">
                  <NumField label={t('Up to N pages')} value={pc[k].lowMaxPages} onChange={(v) => set({ printCost: { ...pc, [k]: { ...pc[k], lowMaxPages: v } } })} />
                  <NumField label={t('Flat cost (US$)')} step={0.01} value={pc[k].lowFlat} onChange={(v) => set({ printCost: { ...pc, [k]: { ...pc[k], lowFlat: v } } })} />
                  <NumField label={t('Above that: fixed (US$)')} step={0.01} value={pc[k].fixed} onChange={(v) => set({ printCost: { ...pc, [k]: { ...pc[k], fixed: v } } })} />
                  <NumField label={t('+ per page (US$)')} step={0.001} value={pc[k].perPage} onChange={(v) => set({ printCost: { ...pc, [k]: { ...pc[k], perPage: v } } })} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <div className="field">
      <label>{label}</label>
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} />
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}
function NumField({ label, value, onChange, hint, step }: { label: string; value: number; onChange: (v: number) => void; hint?: string; step?: number }) {
  return (
    <div className="field">
      <label>{label}</label>
      <input className="input" type="number" step={step ?? 1} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}
