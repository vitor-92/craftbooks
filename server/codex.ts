// Ponte com o Codex (OpenAI) local — gera imagens com a ferramenta embutida `image_gen`
// usando a assinatura do ChatGPT já logada no Codex (sem API key, sem créditos extras).
//
// Como funciona: `codex exec --json` roda um turno não interativo; o Codex chama `image_gen` e
// salva o PNG em  $CODEX_HOME/generated_images/<thread_id>/exec-*.png. Lemos o thread_id do
// evento "thread.started" e pegamos o PNG mais novo dessa pasta.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getConfig } from './store.js';

const CODEX_HOME = process.env.CODEX_HOME ?? path.join(os.homedir(), '.codex');
let cached: string | null = null;

/** Acha o codex.exe completo (o do app Codex da Microsoft Store tem o host da ferramenta de imagem). */
export async function resolveCodex(): Promise<string> {
  const cfg = getConfig();
  if (cfg.codexPath && cfg.codexPath !== 'auto') return cfg.codexPath;
  if (cached && fs.existsSync(cached)) return cached;
  if (process.platform === 'win32') {
    const loc = await new Promise<string>((resolve) =>
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', '(Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1).InstallLocation'],
        { windowsHide: true, timeout: 20_000 },
        (_e, out) => resolve(String(out ?? '').trim()),
      ),
    );
    const exe = loc && path.join(loc, 'app', 'resources', 'codex.exe');
    if (exe && fs.existsSync(exe)) return (cached = exe);
  }
  for (const d of (process.env.PATH ?? '').split(path.delimiter)) {
    for (const name of process.platform === 'win32' ? ['codex.exe', 'codex.cmd'] : ['codex']) {
      const f = path.join(d, name);
      if (fs.existsSync(f)) return (cached = f);
    }
  }
  throw new Error('Codex não encontrado. Instale o app Codex (OpenAI) e faça login, ou informe o caminho do codex.exe em Config.');
}

export async function codexStatus(): Promise<{ ok: boolean; exe?: string; message: string }> {
  try {
    const exe = await resolveCodex();
    const out = await new Promise<string>((resolve) =>
      execFile(exe, ['login', 'status'], { windowsHide: true, timeout: 30_000, shell: exe.endsWith('.cmd') }, (_e, so, se) => resolve(`${so}${se}`.trim())),
    );
    const ok = /logged in/i.test(out);
    return { ok, exe, message: out.split('\n')[0] || 'sem resposta' };
  } catch (e: any) {
    return { ok: false, message: e.message };
  }
}

export interface CodexImageOptions {
  prompt: string;
  /** Imagens de referência anexadas ao prompt (-i). */
  images?: string[];
  /** Texto que explica as imagens anexadas (padrão: só referência de estilo). */
  imagesNote?: string;
  cwd: string;
  timeoutMs?: number;
  onLog?: (s: string) => void;
  signal?: AbortSignal;
}

export interface CodexImageResult {
  file: string; // PNG gerado (em $CODEX_HOME/generated_images/…)
  threadId: string;
  message: string;
}

export async function runCodexImage(opts: CodexImageOptions): Promise<CodexImageResult> {
  const cfg = getConfig();
  const exe = await resolveCodex();
  const args = ['exec', '--json', '--skip-git-repo-check', '--ephemeral', '-s', 'read-only', '-c', 'approval_policy="never"', '-C', opts.cwd];
  if (cfg.codexModel) args.push('-m', cfg.codexModel);
  for (const img of opts.images ?? []) args.push('-i', img);
  args.push('-'); // prompt via stdin

  const note = opts.imagesNote ?? 'The attached image(s) are STYLE REFERENCES ONLY (line weight, level of detail, proportions). Do not copy their subject or characters.';
  const instruction = `${opts.images?.length ? `${note}\n\n` : ''}Call your built-in image_gen tool exactly ONCE to create this image. Do not run shell commands, do not read or write files, do not ask questions.

IMAGE PROMPT:
${opts.prompt}

When the image is generated, reply with only: DONE`;

  return new Promise((resolve, reject) => {
    const started = Date.now();
    const child = spawn(exe, args, { cwd: opts.cwd, windowsHide: true, shell: exe.endsWith('.cmd') });
    let threadId = '';
    let lastMsg = '';
    let buf = '';
    let stderr = '';
    const timer = setTimeout(() => {
      opts.onLog?.('⏱ tempo esgotado, encerrando Codex');
      child.kill();
    }, opts.timeoutMs ?? 6 * 60_000);
    opts.signal?.addEventListener('abort', () => child.kill());

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      buf += chunk;
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        try {
          const ev = JSON.parse(line);
          if (ev.type === 'thread.started') threadId = ev.thread_id;
          const it = ev.item;
          if (ev.type === 'item.completed' && it?.type === 'agent_message') {
            lastMsg = String(it.text ?? '');
            opts.onLog?.(`💬 ${lastMsg.replace(/\s+/g, ' ').slice(0, 200)}`);
          }
          if (ev.type === 'item.started' && it?.type === 'command_execution') opts.onLog?.(`🔧 ${String(it.command).slice(0, 120)}`);
          if (ev.type === 'item.completed' && it?.type === 'error') opts.onLog?.(`⚠ ${String(it.message).slice(0, 200)}`);
          if (ev.type === 'turn.failed' || ev.type === 'error') opts.onLog?.(`✖ ${JSON.stringify(ev).slice(0, 300)}`);
        } catch {
          /* linha não-JSON */
        }
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (c: string) => (stderr += c));
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Não consegui executar o Codex (${exe}): ${err.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (opts.signal?.aborted) return reject(new Error('cancelado'));
      const file = threadId ? newestPng(path.join(CODEX_HOME, 'generated_images', threadId), started) : null;
      if (file) return resolve({ file, threadId, message: lastMsg });
      const hint = /not logged in|login/i.test(stderr) ? ' Faça login no app Codex.' : /rate limit|usage limit|quota/i.test(stderr + lastMsg) ? ' Limite de uso da assinatura atingido; tente mais tarde.' : '';
      reject(new Error(`Codex não gerou imagem (código ${code}). ${lastMsg ? `Resposta: ${lastMsg.slice(0, 200)}.` : ''}${hint} ${stderr.split('\n').filter((l) => /error/i.test(l)).slice(-2).join(' ').slice(0, 300)}`.trim()));
    });
    child.stdin.end(instruction, 'utf8');
  });
}

function newestPng(dir: string, since: number): string | null {
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
    .map((f) => ({ f: path.join(dir, f), t: fs.statSync(path.join(dir, f)).mtimeMs }))
    .filter((x) => x.t >= since - 5000)
    .sort((a, b) => b.t - a.t);
  return files[0]?.f ?? null;
}
