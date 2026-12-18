// Bridge to the local Codex (OpenAI): generates images with the built-in `image_gen` tool
// using the ChatGPT subscription already logged in to Codex (no API key, no extra credits).
//
// How it works: `codex exec --json` runs one non-interactive turn; Codex calls `image_gen` and
// saves the PNG to $CODEX_HOME/generated_images/<thread_id>/exec-*.png. We read the thread_id from
// the "thread.started" event and pick the newest PNG in that folder.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getConfig } from './store.js';
import { currentLang, t } from './i18n.js';

const CODEX_HOME = process.env.CODEX_HOME ?? path.join(os.homedir(), '.codex');
let cached: string | null = null;

// ---------------------------------------------------------------- multiple accounts
// Each Codex account is a CODEX_HOME folder with its own auth.json. The main one is ~/.codex; Orca keeps
// extra accounts in %APPDATA%/orca/codex-accounts/<id>/home. When an account hits its usage limit, it is
// marked "exhausted" until the time Codex reports, and the next images go to the following account.
export interface CodexAccount {
  home: string;
  id: string; // ChatGPT account_id (so the same account is not listed twice)
  label: string; // masked e-mail, only for logs/dashboard
  plan?: string;
}
const limitedUntil = new Map<string, number>(); // home → timestamp when it works again

function readAccount(home: string): CodexAccount | null {
  try {
    const a = JSON.parse(fs.readFileSync(path.join(home, 'auth.json'), 'utf8'));
    const tok = a.tokens ?? {};
    let claims: any = {};
    try {
      claims = JSON.parse(Buffer.from(String(tok.id_token ?? '').split('.')[1] ?? '', 'base64url').toString('utf8'));
    } catch {
      /* no id_token */
    }
    const email = String(claims.email ?? '');
    const label = email ? email.replace(/^(.{2}).*@/, '$1***@') : path.basename(path.dirname(home));
    return { home, id: String(tok.account_id ?? claims.sub ?? home), label, plan: claims['https://api.openai.com/auth']?.chatgpt_plan_type };
  } catch {
    return null;
  }
}

/** Available accounts, in order of use: the main one first, then Orca's. */
export function codexAccounts(): CodexAccount[] {
  const homes = [CODEX_HOME];
  const orca = path.join(process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'), 'orca', 'codex-accounts');
  if (fs.existsSync(orca)) {
    for (const d of fs.readdirSync(orca).sort()) {
      const h = path.join(orca, d, 'home');
      if (fs.existsSync(path.join(h, 'auth.json'))) homes.push(h);
    }
  }
  const seen = new Set<string>();
  const out: CodexAccount[] = [];
  for (const h of homes) {
    const acc = readAccount(h);
    if (!acc || seen.has(acc.id)) continue;
    seen.add(acc.id);
    out.push(acc);
  }
  return out;
}

export function accountLimit(home: string): number | undefined {
  const until = limitedUntil.get(home);
  if (until && until <= Date.now()) limitedUntil.delete(home);
  return limitedUntil.get(home);
}

/** "try again at Dec 17th, 2026 12:51 AM" → timestamp (local time). No date found: 1 h. */
function parseRetryAt(msg: string): number {
  const m = /try again at ([A-Z][a-z]{2,8} \d{1,2})(?:st|nd|rd|th)?,? (\d{4})?,? ?(\d{1,2}:\d{2}(?: ?[AP]M)?)/i.exec(msg);
  if (m) {
    const ts = Date.parse(`${m[1]}, ${m[2] ?? new Date().getFullYear()} ${m[3]}`);
    if (!Number.isNaN(ts) && ts > Date.now()) return ts + 60_000;
  }
  return Date.now() + 60 * 60_000;
}

const fmtTime = (ts: number) =>
  new Date(ts).toLocaleString(currentLang() === 'pt' ? 'pt-BR' : 'en-US', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const isLimitError = (s: string) => /usage limit|rate limit|quota|hit your limit/i.test(s);

/** Finds the full codex.exe (the one from the Microsoft Store Codex app ships the image tool host). */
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
  throw new Error(t('Codex not found. Install the Codex app (OpenAI) and log in, or set the path to codex.exe in Settings.'));
}

export interface CodexAccountStatus { label: string; plan?: string; limitedUntil?: number }

export async function codexStatus(): Promise<{ ok: boolean; exe?: string; message: string; accounts: CodexAccountStatus[] }> {
  const accounts = codexAccounts().map((a) => ({ label: a.label, plan: a.plan, limitedUntil: accountLimit(a.home) }));
  try {
    const exe = await resolveCodex();
    const out = await new Promise<string>((resolve) =>
      execFile(exe, ['login', 'status'], { windowsHide: true, timeout: 30_000, shell: exe.endsWith('.cmd') }, (_e, so, se) => resolve(`${so}${se}`.trim())),
    );
    const ok = /logged in/i.test(out) || accounts.length > 0;
    const first = out.split('\n')[0] || t('no response');
    return { ok, exe, message: accounts.length > 1 ? `${first} · ${t('{n} accounts', { n: accounts.length })}` : first, accounts };
  } catch (e: any) {
    return { ok: false, message: e.message, accounts };
  }
}

export interface CodexImageOptions {
  prompt: string;
  /** Reference images attached to the prompt (-i). */
  images?: string[];
  /** Text explaining the attached images (default: style reference only). */
  imagesNote?: string;
  cwd: string;
  timeoutMs?: number;
  onLog?: (s: string) => void;
  signal?: AbortSignal;
}

export interface CodexImageResult {
  file: string; // generated PNG (in $CODEX_HOME/generated_images/…)
  threadId: string;
  message: string;
}

/** Generates the image on the first available account; if it hits the usage limit, tries the next one. */
export async function runCodexImage(opts: CodexImageOptions): Promise<CodexImageResult> {
  const accounts = codexAccounts();
  if (!accounts.length) accounts.push({ home: CODEX_HOME, id: 'default', label: t('main') });
  let lastErr: Error | null = null;
  for (const acc of accounts) {
    if (accountLimit(acc.home)) continue;
    try {
      return await runCodexOnce(opts, acc);
    } catch (e: any) {
      lastErr = e;
      if (!e.limited) throw e;
      limitedUntil.set(acc.home, e.retryAt);
      const next = accounts.find((a) => !accountLimit(a.home));
      opts.onLog?.(
        t('⛔ account {account} hit its limit (back at {time})', { account: acc.label, time: fmtTime(e.retryAt) }) +
          (next ? ` → ${t('using {account}', { account: next.label })}` : ''),
      );
    }
  }
  const back = Math.min(...accounts.map((a) => accountLimit(a.home) ?? Infinity));
  if (Number.isFinite(back))
    throw new Error(t('All Codex accounts ({n}) hit their usage limit. The first one is back at {time}.', { n: accounts.length, time: fmtTime(back) }));
  throw lastErr ?? new Error(t('Codex did not generate an image.'));
}

async function runCodexOnce(opts: CodexImageOptions, acc: CodexAccount): Promise<CodexImageResult> {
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
    const env = { ...process.env, CODEX_HOME: acc.home };
    const child = spawn(exe, args, { cwd: opts.cwd, env, windowsHide: true, shell: exe.endsWith('.cmd') });
    let threadId = '';
    let lastMsg = '';
    let errMsg = '';
    let buf = '';
    let stderr = '';
    const timer = setTimeout(() => {
      opts.onLog?.(t('⏱ timed out, stopping Codex'));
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
          if (ev.type === 'turn.failed' || ev.type === 'error') {
            errMsg = String(ev.message ?? ev.error?.message ?? errMsg);
            if (!isLimitError(errMsg)) opts.onLog?.(`✖ ${JSON.stringify(ev).slice(0, 300)}`);
          }
        } catch {
          /* non-JSON line */
        }
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (c: string) => (stderr += c));
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(t('Could not run Codex ({exe}): {msg}', { exe, msg: err.message })));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (opts.signal?.aborted) return reject(new Error(t('cancelled')));
      const file = threadId
        ? newestPng(path.join(acc.home, 'generated_images', threadId), started) ?? newestPng(path.join(CODEX_HOME, 'generated_images', threadId), started)
        : null;
      if (file) return resolve({ file, threadId, message: lastMsg });
      if (isLimitError(errMsg) || isLimitError(stderr)) {
        const err: any = new Error(t('Account {account}: usage limit reached.', { account: acc.label }));
        err.limited = true;
        err.retryAt = parseRetryAt(errMsg || stderr);
        return reject(err);
      }
      const hint = /not logged in|login/i.test(stderr)
        ? ` ${t('Log in to the Codex app.')}`
        : /rate limit|usage limit|quota/i.test(stderr + lastMsg)
          ? ` ${t('Subscription usage limit reached; try again later.')}`
          : '';
      const reply = lastMsg ? `${t('Reply: {text}.', { text: lastMsg.slice(0, 200) })}` : '';
      const errLines = stderr.split('\n').filter((l) => /error/i.test(l)).slice(-2).join(' ').slice(0, 300);
      reject(new Error(`${t('Codex did not generate an image (exit code {code}).', { code: String(code) })} ${reply}${hint} ${errLines}`.trim()));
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
