import { useEffect, useState } from 'react';
import { api, type AppConfig } from '../api';
import { go, useApp } from '../appState';
import { Icon, useAction } from '../components/ui';

export function ConfigView() {
  const { meta, reloadJobs, reloadMeta } = useApp();
  const [cfg, setCfg] = useState<AppConfig | null>(null);
  const { busy, run } = useAction();
  useEffect(() => void api.config().then(setCfg), []);
  if (!cfg) return null;
  const set = (patch: Partial<AppConfig>) => setCfg({ ...cfg, ...patch });
  const pc = cfg.printCost;
  const fin = { usWithholding: 0.3, fxSpread: 0.02, brIncomeTax: 0, usdBrlFallback: 5.5, ...(cfg.finance ?? {}) };
  const setFin = (f: Partial<typeof fin>) => set({ finance: { ...fin, ...f } });
  const models = (meta?.capabilities?.models as { id: string; name?: string }[] | undefined) ?? [];

  return (
    <div className="main-inner" style={{ maxWidth: 980 }}>
      <div className="ph">
        <div>
          <h1>Configurações</h1>
          <div className="sub">Salvas em data/config.json.</div>
        </div>
        <div className="spacer" />
        <button className="btn primary" disabled={busy} onClick={() => run(() => api.saveConfig(cfg).then(setCfg).then(reloadMeta), 'Configurações salvas')}>
          <Icon name="check" /> Salvar
        </button>
      </div>
      <div className="crayon-line" />

      <div className="stack">
        <div className="card">
          <h3>Gerador de imagens</h3>
          <div className="sub">Quem desenha as páginas e a capa.</div>
          <div className="presets" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginBottom: 14 }}>
            <button className={`preset ${cfg.imageProvider === 'codex' ? 'on' : ''}`} onClick={() => set({ imageProvider: 'codex' })}>
              <b>Codex (recomendado)</b>
              <span>GPT Image pela sua assinatura ChatGPT, sem créditos extras. Respeita os limites de uso do plano.</span>
            </button>
            <button className={`preset ${cfg.imageProvider === 'everygen' ? 'on' : ''}`} onClick={() => set({ imageProvider: 'everygen' })}>
              <b>EveryGen AI</b>
              <span>Vários modelos via MCP (Claude), cobra créditos por imagem. Precisa de OAuth no Claude Code.</span>
            </button>
          </div>
          {cfg.imageProvider === 'codex' && (
            <div className="grid3">
              <Field label="Caminho do codex.exe" value={cfg.codexPath} onChange={(v) => set({ codexPath: v })} hint={meta?.codex?.exe ? `auto → ${meta.codex.exe.replace(/^.*WindowsApps\\/, '…\\')}` : '"auto" = detecta o app Codex'} />
              <Field label="Modelo do Codex (opcional)" value={cfg.codexModel} onChange={(v) => set({ codexModel: v })} hint="vazio = padrão do Codex" />
              <NumField label="Páginas em paralelo" value={cfg.codexParallel} onChange={(v) => set({ codexParallel: v })} hint="2–4; mais rápido, mas consome o limite do plano mais depressa" />
            </div>
          )}
          {meta?.codex && (
            <div className="hint" style={{ marginTop: 10, color: meta.codex.ok ? 'var(--leaf)' : 'var(--pink)' }}>
              ● {meta.codex.message}
            </div>
          )}
        </div>

        <div className="card">
          <h3>Claude Code (local)</h3>
          <div className="sub">
            O app chama o <span className="mono">claude</span> em modo headless. Encontrado: <span className="mono">{meta?.claude.cmd}</span>
          </div>
          <div className="grid3">
            <Field label="Caminho do executável" value={cfg.claudePath} onChange={(v) => set({ claudePath: v })} hint='"claude" = detectar automaticamente' />
            <Field label="Modelo p/ textos (planejamento, anúncio)" value={cfg.claudeModel} onChange={(v) => set({ claudeModel: v })} hint="sonnet · opus · haiku · ou id completo" />
            <Field label="Modelo que comanda a EveryGen" value={cfg.claudeAgentModel} onChange={(v) => set({ claudeAgentModel: v })} hint="sonnet é rápido e suficiente" />
          </div>
        </div>

        <div className="card" style={cfg.imageProvider === 'everygen' ? undefined : { opacity: 0.55 }}>
          <h3>EveryGen AI (MCP){cfg.imageProvider === 'everygen' ? '' : ' — inativo'}</h3>
          <div className="sub">
            Servidor MCP <span className="mono">{cfg.everygenServer}</span> → https://everygen-ai.com/api/mcp. Autenticação OAuth feita no Claude Code (<span className="mono">/mcp</span>).
          </div>
          <div className="grid3">
            <Field label="Nome do servidor MCP" value={cfg.everygenServer} onChange={(v) => set({ everygenServer: v })} />
            <div className="field">
              <label>Modelo de imagem preferido</label>
              <input className="input" list="models" value={cfg.imageModel} placeholder="(Claude escolhe)" onChange={(e) => set({ imageModel: e.target.value })} />
              <datalist id="models">
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </datalist>
              <div className="hint">{models.length ? `${models.length} modelos detectados` : 'Clique em “Verificar conta” para listar os modelos.'}</div>
            </div>
            <NumField label="Máx. créditos por imagem" value={cfg.maxCreditsPerImage} onChange={(v) => set({ maxCreditsPerImage: v })} hint={meta?.capabilities?.creditsPerImage ? `orçamento atual: ${meta.capabilities.creditsPerImage}/imagem` : undefined} />
            <NumField label="Páginas por lote (por sessão do Claude)" value={cfg.batchSize} onChange={(v) => set({ batchSize: v })} hint="lotes maiores = menos overhead" />
            <NumField label="Lotes em paralelo" value={cfg.concurrency} onChange={(v) => set({ concurrency: v })} />
            <NumField label="Timeout por tarefa (min)" value={cfg.timeoutMinutes} onChange={(v) => set({ timeoutMinutes: v })} />
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn sm" onClick={() => api.refreshAccount().then(reloadJobs).then(() => go('queue'))}>
              <Icon name="refresh" /> Verificar conta e modelos
            </button>
            {meta?.account?.checkedAt && <span className="hint">Última verificação: {new Date(meta.account.checkedAt).toLocaleString('pt-BR')}</span>}
          </div>
        </div>

        <div className="card">
          <h3>Impostos e câmbio (quanto chega na conta)</h3>
          <div className="sub">Usados em “Números do livro”. A cotação do dólar é buscada sozinha; a manual só vale sem internet.</div>
          <div className="grid2">
            <NumField label="Retenção dos EUA (%)" step={1} value={Math.round(fin.usWithholding * 100)} onChange={(v) => setFin({ usWithholding: v / 100 })} hint="30% para residentes no Brasil (sem tratado)." />
            <NumField label="Perda no câmbio (%)" step={0.5} value={Math.round(fin.fxSpread * 1000) / 10} onChange={(v) => setFin({ fxSpread: v / 100 })} hint="Spread da conversão USD→BRL. Estimativa." />
            <NumField label="IR no Brasil a descontar (%)" step={0.5} value={Math.round(fin.brIncomeTax * 1000) / 10} onChange={(v) => setFin({ brIncomeTax: v / 100 })} hint="Carnê-leão (até 27,5%). O imposto retido nos EUA é compensado; 0 = não calcular." />
            <NumField label="Cotação manual (R$ por US$)" step={0.01} value={fin.usdBrlFallback} onChange={(v) => setFin({ usdBrlFallback: v })} hint="Usada se a cotação automática falhar." />
          </div>
        </div>

        <div className="card">
          <h3>Custos de impressão KDP (amazon.com, preto e branco)</h3>
          <div className="sub">Usados na calculadora de royalties. Confira na calculadora oficial do KDP se a Amazon mudar a tabela.</div>
          <div className="grid2">
            {(['regular', 'large'] as const).map((k) => (
              <div key={k} className="stack" style={{ gap: 8 }}>
                <b style={{ fontSize: 13 }}>{k === 'regular' ? 'Formato regular (até 6.12" × 9")' : 'Formato grande (8.5×11, 8.5×8.5, 8×10…)'}</b>
                <div className="grid2">
                  <NumField label="Até N páginas" value={pc[k].lowMaxPages} onChange={(v) => set({ printCost: { ...pc, [k]: { ...pc[k], lowMaxPages: v } } })} />
                  <NumField label="Custo fixo (US$)" step={0.01} value={pc[k].lowFlat} onChange={(v) => set({ printCost: { ...pc, [k]: { ...pc[k], lowFlat: v } } })} />
                  <NumField label="Acima: fixo (US$)" step={0.01} value={pc[k].fixed} onChange={(v) => set({ printCost: { ...pc, [k]: { ...pc[k], fixed: v } } })} />
                  <NumField label="+ por página (US$)" step={0.001} value={pc[k].perPage} onChange={(v) => set({ printCost: { ...pc, [k]: { ...pc[k], perPage: v } } })} />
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
