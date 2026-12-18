// Bridge to the local Claude Code (CLI `claude`, headless mode `-p`).
// Claude uses your local subscription/login and your user's MCP servers,
// including `everygen` (OAuth done once via `/mcp` in Claude Code).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { getConfig } from './store.js';
import { t } from './i18n.js';

export interface ClaudeRunOptions {
  prompt: string;
  cwd: string;
  model?: string;
  /** Tools allowed without asking for permission (e.g. ["Read", "mcp__everygen"]). */
  allowedTools?: string[];
  /** true = load the user's MCP servers (EveryGen). false = no MCP (faster for text). */
  useMcp?: boolean;
  /** Name of a required MCP server: abort early if it is not connected. */
  requireMcp?: string;
  /** Extra directories Claude may read. */
  addDirs?: string[];
  timeoutMs?: number;
  onLog?: (line: string) => void;
  signal?: AbortSignal;
}

export interface ClaudeRunResult {
  text: string;
  costUsd?: number;
  isError: boolean;
  durationMs?: number;
}

let cachedExe: { cmd: string; shell: boolean } | null = null;

/** Resolves the real executable (avoids `shell: true` with the .cmd shim on Windows). */
export function resolveClaude(): { cmd: string; shell: boolean } {
  const configured = getConfig().claudePath || 'claude';
  if (configured !== 'claude') return { cmd: configured, shell: /\.(cmd|bat)$/i.test(configured) };
  if (cachedExe) return cachedExe;
  const dirs = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32' ? ['.exe', ''] : [''];
  for (const d of dirs) {
    for (const ext of exts) {
      const f = path.join(d, 'claude' + ext);
      if (ext === '' && process.platform === 'win32') continue;
      if (fs.existsSync(f)) return (cachedExe = { cmd: f, shell: false });
    }
    if (process.platform === 'win32') {
      const npmExe = path.join(d, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe');
      if (fs.existsSync(path.join(d, 'claude.cmd')) && fs.existsSync(npmExe)) return (cachedExe = { cmd: npmExe, shell: false });
    }
  }
  return (cachedExe = { cmd: 'claude', shell: process.platform === 'win32' });
}

export function runClaude(opts: ClaudeRunOptions): Promise<ClaudeRunResult> {
  const cfg = getConfig();
  const { cmd, shell } = resolveClaude();
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--model', opts.model ?? cfg.claudeModel];
  if (opts.allowedTools?.length) args.push('--allowedTools', opts.allowedTools.join(','));
  if (!opts.useMcp) args.push('--strict-mcp-config');
  for (const d of opts.addDirs ?? []) args.push('--add-dir', d);

  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      shell,
      windowsHide: true,
      env: {
        ...process.env,
        // claude.ai connectors (HeyGen, Docs…) are not needed here and slow down startup
        ENABLE_CLAUDEAI_MCP_SERVERS: 'false',
        MCP_TIMEOUT: '60000',
      },
    });
    let buf = '';
    let stderr = '';
    let final: ClaudeRunResult | null = null;
    let fatal: Error | null = null;
    const texts: string[] = [];
    const timer = setTimeout(() => {
      opts.onLog?.(t('⏱ timed out, stopping Claude'));
      child.kill();
    }, opts.timeoutMs ?? cfg.timeoutMinutes * 60_000);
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
          handleEvent(JSON.parse(line));
        } catch {
          /* non-JSON line */
        }
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (c: string) => (stderr += c));

    function handleEvent(ev: any) {
      if (ev.type === 'assistant') {
        for (const block of ev.message?.content ?? []) {
          if (block.type === 'tool_use') opts.onLog?.(`🔧 ${shortTool(block.name)} ${summarizeInput(block.input)}`);
          if (block.type === 'text' && block.text?.trim()) {
            texts.push(block.text);
            opts.onLog?.(`💬 ${oneLine(block.text, 220)}`);
          }
        }
      } else if (ev.type === 'user') {
        for (const block of ev.message?.content ?? []) {
          if (block.type === 'tool_result' && block.is_error) opts.onLog?.(t('⚠ tool error: {msg}', { msg: oneLine(stringify(block.content), 200) }));
        }
      } else if (ev.type === 'system' && ev.subtype === 'init') {
        const servers: { name: string; status: string }[] = ev.mcp_servers ?? [];
        const mcp = servers.map((s) => `${s.name}:${s.status}`).join(', ');
        opts.onLog?.(t('▶ Claude started ({model})', { model: ev.model ?? '' }) + (mcp ? ` — MCP ${mcp}` : ''));
        if (opts.requireMcp) {
          const srv = servers.find((s) => s.name === opts.requireMcp);
          if (!srv || srv.status !== 'connected') {
            fatal = new Error(
              !srv
                ? t('The MCP server "{name}" is not configured in Claude Code. Run: claude mcp add --scope user --transport http {name} https://everygen-ai.com/api/mcp', { name: opts.requireMcp })
                : srv.status === 'needs-auth'
                  ? t('EveryGen needs a login: open a terminal, run "claude", type /mcp, choose "{name}" and click Authenticate.', { name: opts.requireMcp })
                  : t('MCP "{name}" has status "{status}". Check it with "claude mcp list".', { name: opts.requireMcp, status: srv.status }),
            );
            child.kill();
          }
        }
      } else if (ev.type === 'result') {
        final = {
          text: typeof ev.result === 'string' ? ev.result : texts.join('\n'),
          costUsd: ev.total_cost_usd,
          isError: !!ev.is_error,
          durationMs: ev.duration_ms,
        };
      }
    }

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(t('Could not run Claude Code ({cmd}): {msg}. Install it with "npm i -g @anthropic-ai/claude-code" or set the path in Settings.', { cmd, msg: err.message })));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (fatal) return reject(fatal);
      if (final) return resolve(final);
      reject(new Error(`${t('Claude finished without a result (exit code {code}).', { code: String(code) })} ${oneLine(stderr, 400)}`));
    });
    child.stdin.end(opts.prompt, 'utf8');
  });
}

/** Extracts the last JSON object from the reply (```json block or balanced braces). */
export function extractJson<T = any>(text: string): T {
  const fences = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1]);
  for (const f of fences.reverse()) {
    try {
      return JSON.parse(f);
    } catch {
      /* try the next one */
    }
  }
  // scan from the end looking for a balanced object
  for (let end = text.lastIndexOf('}'); end >= 0; end = text.lastIndexOf('}', end - 1)) {
    let depth = 0;
    for (let s = end; s >= 0; s--) {
      if (text[s] === '}') depth++;
      else if (text[s] === '{') depth--;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(s, end + 1));
        } catch {
          break;
        }
      }
    }
  }
  throw new Error(t('Claude reply has no valid JSON: {text}', { text: oneLine(text, 300) }));
}

const shortTool = (n: string) => n.replace(/^mcp__[^_]+(?:_[^_]+)*?__/, '');
const oneLine = (s: string, n: number) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const stringify = (c: unknown) => (typeof c === 'string' ? c : JSON.stringify(c));
function summarizeInput(input: any): string {
  if (!input) return '';
  const s = JSON.stringify(input);
  return oneLine(s, 160);
}
