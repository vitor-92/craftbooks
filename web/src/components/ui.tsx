import { Component, createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { getLang, t } from '../i18n';

// ------------------------------------------------------------------ icons (stroke, 24px)
const paths: Record<string, ReactNode> = {
  crayon: <><path d="M14.5 3.5l6 6L9 21H3v-6z" /><path d="M12 6l6 6" /><path d="M3 15l6 6" /></>,
  puzzle: <path d="M10 3h4v3a2 2 0 104 0V3h3v7h-3a2 2 0 100 4h3v7h-7v-3a2 2 0 10-4 0v3H3v-7h3a2 2 0 100-4H3V3z" />,
  notebook: <><rect x="5" y="3" width="15" height="18" rx="2" /><path d="M9 3v18M3 7h4M3 12h4M3 17h4" /></>,
  book: <><path d="M4 4.5A2.5 2.5 0 016.5 2H20v17H6.5A2.5 2.5 0 004 21.5z" /><path d="M4 19.5A2.5 2.5 0 016.5 17H20" /></>,
  queue: <><path d="M4 6h16M4 12h16M4 18h10" /><circle cx="19" cy="18" r="2" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  sparkle: <><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></>,
  upload: <><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><path d="M17 8l-5-5-5 5M12 3v12" /></>,
  download: <><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><path d="M7 10l5 5 5-5M12 15V3" /></>,
  trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /></>,
  check: <path d="M20 6L9 17l-5-5" />,
  x: <path d="M18 6L6 18M6 6l12 12" />,
  refresh: <><path d="M23 4v6h-6M1 20v-6h6" /><path d="M3.5 9a9 9 0 0114.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0020.5 15" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" /></>,
  folder: <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />,
  copy: <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" /></>,
  up: <path d="M18 15l-6-6-6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  file: <><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><path d="M14 2v6h6" /></>,
  tag: <><path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L2 12V2h10l8.6 8.6a2 2 0 010 2.8z" /><circle cx="7" cy="7" r="1.5" /></>,
  palette: <><circle cx="13.5" cy="6.5" r="1" /><circle cx="17.5" cy="10.5" r="1" /><circle cx="8.5" cy="7.5" r="1" /><circle cx="6.5" cy="12.5" r="1" /><path d="M12 2a10 10 0 000 20c1 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7h2A5.6 5.6 0 0022 11c0-5-4.5-9-10-9z" /></>,
  eye: <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" /><circle cx="12" cy="12" r="3" /></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
};

export function Icon({ name, size }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {paths[name] ?? null}
    </svg>
  );
}

// ------------------------------------------------------------------ toasts
type Toast = { id: number; text: string; kind?: 'error' | 'info' };
const ToastCtx = createContext<(text: string, kind?: 'error' | 'info') => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: 'error' | 'info' = 'info') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** Runs an async action, showing errors in a toast. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
      setBusy(true);
      try {
        const r = await fn();
        if (ok) toast(ok);
        return r;
      } catch (e: any) {
        toast(e.message ?? String(e), 'error');
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { busy, run };
}

// ------------------------------------------------------------------ modal
export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={wide ? { width: 'min(900px, 100%)' } : undefined}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn ghost icon" onClick={onClose} aria-label={t('Close')}>
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ inputs that save on blur
export function TextField(props: {
  label?: string;
  value: string;
  onSave: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  max?: number;
  hint?: ReactNode;
  copy?: boolean;
}) {
  const [v, setV] = useState(props.value ?? '');
  const toast = useToast();
  useEffect(() => setV(props.value ?? ''), [props.value]);
  const commit = () => v !== (props.value ?? '') && props.onSave(v);
  const common = {
    value: v,
    placeholder: props.placeholder,
    onChange: (e: any) => setV(e.target.value),
    onBlur: commit,
  };
  return (
    <div className="field">
      {(props.label || props.max || props.copy) && (
        <label>
          <span>{props.label}</span>
          <span className="row" style={{ gap: 6 }}>
            {props.max ? <span className={`count ${v.length > props.max ? 'over' : ''}`}>{v.length}/{props.max}</span> : null}
            {props.copy && (
              <button
                type="button"
                className="btn xs ghost"
                onClick={() => {
                  navigator.clipboard.writeText(v);
                  toast(t('Copied'));
                }}
              >
                <Icon name="copy" /> {t('copy')}
              </button>
            )}
          </span>
        </label>
      )}
      {props.multiline ? <textarea className="textarea" rows={props.rows ?? 3} {...common} /> : <input className="input" {...common} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />}
      {props.hint && <div className="hint">{props.hint}</div>}
    </div>
  );
}

export function FilePick({ accept, multiple, onFiles, children, className }: { accept?: string; multiple?: boolean; onFiles: (f: File[]) => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className ?? 'btn sm'} onClick={() => ref.current?.click()}>
        {children}
      </button>
      <input
        ref={ref}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          const fs = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (fs.length) onFiles(fs);
        }}
      />
    </>
  );
}

export function DropZone({ onFiles, children }: { onFiles: (f: File[]) => void; children: ReactNode }) {
  const [over, setOver] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div
      className={`drop ${over ? 'over' : ''}`}
      onClick={() => ref.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const fs = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
        if (fs.length) onFiles(fs);
      }}
    >
      {children}
      <input
        ref={ref}
        type="file"
        hidden
        multiple
        accept="image/*"
        onChange={(e) => {
          const fs = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (fs.length) onFiles(fs);
        }}
      />
    </div>
  );
}

export const STATUS_LABEL: Record<string, string> = {
  draft: t('draft'),
  queued: t('queued'),
  generating: t('generating'),
  running: t('running'),
  done: t('ready'),
  approved: t('approved'),
  error: t('error'),
  cancelled: t('cancelled'),
};

export function StatusChip({ status }: { status: string }) {
  return <span className={`chip ${status} ${status === 'generating' || status === 'running' ? 'pulse' : ''}`}>{STATUS_LABEL[status] ?? status}</span>;
}

// US dollars: written "US$ 9.99" in Portuguese, "$9.99" in English
export const usd = (n: number) => (getLang() === 'pt' ? `US$ ${n.toFixed(2)}` : `$${n.toFixed(2)}`);
export const inch = (n: number, d = 3) => `${n.toFixed(d)}"`;

/** If part of the screen crashes, show the error there instead of blanking the whole app. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card" style={{ borderColor: 'var(--pink)' }}>
        <h3 style={{ color: 'var(--pink)' }}>{t('Something broke on this screen')}</h3>
        <div className="mono hint" style={{ margin: '8px 0 12px' }}>{this.state.error.message}</div>
        <div className="row">
          <button className="btn sm" onClick={() => this.setState({ error: null })}>{t('Try again')}</button>
          <button className="btn sm ghost" onClick={() => location.reload()}>{t('Reload the page')}</button>
        </div>
      </div>
    );
  }
}
