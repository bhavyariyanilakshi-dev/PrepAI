// Shared UI building blocks that follow PrepAI's existing glassmorphism design language.
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Loader2, AlertTriangle, Inbox } from 'lucide-react';
import { api } from '../lib/api';

export const glass = 'rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10';
export const btnPrimary = 'inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 transition-all shadow-lg shadow-purple-500/20 disabled:opacity-50 disabled:cursor-not-allowed font-medium';
export const btnGhost = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 transition-all disabled:opacity-50 disabled:cursor-not-allowed';
export const input = 'w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 focus:border-purple-500 focus:outline-none transition-colors placeholder:text-gray-500';
export const selectCls = `${input} cursor-pointer`; // option colours: see `select option` in styles/theme.css

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`${glass} p-6 ${className}`}>{children}</div>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl md:text-4xl font-bold mb-2">{title}</h1>
        {subtitle && <p className="text-gray-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Loading({ label = 'Loading…', full = false }: { label?: string; full?: boolean }) {
  return (
    <div role="status" className={`flex items-center justify-center gap-3 text-gray-300 ${full ? 'min-h-screen' : 'py-16'}`}>
      <Loader2 className="w-6 h-6 animate-spin text-purple-400" /> <span>{label}</span>
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
      <div className="flex-1">{error}</div>
      {onRetry && <button onClick={onRetry} className="text-sm underline hover:text-white">Retry</button>}
    </div>
  );
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="text-center py-10 px-4">
      <Inbox className="w-10 h-10 mx-auto mb-3 text-gray-500" />
      <div className="font-medium mb-1">{title}</div>
      {text && <p className="text-sm text-gray-400 mb-4 max-w-md mx-auto">{text}</p>}
      {action}
    </div>
  );
}

export const classColor = (c?: string | null) => ({
  Excellent: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
  'Very Good': 'text-green-300 bg-green-500/15 border-green-500/30',
  Good: 'text-blue-300 bg-blue-500/15 border-blue-500/30',
  Average: 'text-yellow-300 bg-yellow-500/15 border-yellow-500/30',
  'Needs Improvement': 'text-orange-300 bg-orange-500/15 border-orange-500/30',
  'Requires More Practice': 'text-red-300 bg-red-500/15 border-red-500/30',
} as Record<string, string>)[c || ''] || 'text-gray-300 bg-white/5 border-white/10';

export function Badge({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-xs ${className}`}>{children}</span>;
}

export function ClassBadge({ value }: { value?: string | null }) {
  return <Badge className={classColor(value)}>{value || 'Insufficient data'}</Badge>;
}

export function Pct({ value, digits = 1 }: { value: number | null | undefined; digits?: number }) {
  if (value === null || value === undefined) return <span className="text-gray-500">—</span>;
  return <>{Number(value).toFixed(digits).replace(/\.0+$/, '')}%</>;
}

export function Bar({ value, className = '' }: { value: number | null | undefined; className?: string }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className={`h-2 rounded-full bg-white/10 overflow-hidden ${className}`} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-gradient-to-r from-purple-500 to-blue-500 transition-all" style={{ width: `${v}%` }} />
    </div>
  );
}

export function Change({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return null;
  const up = value > 0, same = value === 0;
  return <span className={`text-xs px-2 py-0.5 rounded-lg ${same ? 'bg-white/10 text-gray-300' : up ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300'}`}>{up ? '▲' : same ? '■' : '▼'} {Math.abs(value).toFixed(1).replace(/\.0$/, '')} pts</span>;
}

export const chartTooltip = { backgroundColor: 'var(--chart-tooltip-bg)', border: '1px solid var(--chart-tooltip-border)', borderRadius: '12px', color: 'var(--chart-tooltip-fg)' };

export function fmtDate(s?: string | null, time = false) {
  if (!s) return '—';
  const d = new Date(s.includes('T') || s.endsWith('Z') ? s : `${s.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString('en-IN', time ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', year: 'numeric' });
}
export function fmtDuration(sec?: number | null) {
  if (sec === null || sec === undefined) return '—';
  const m = Math.floor(sec / 60), s = Math.round(sec % 60);
  return m ? `${m}m ${s}s` : `${s}s`;
}

/** Small data-loading hook: { data, error, loading, reload, setData } */
export function useApi<T = any>(path: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(!!path);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) { setLoading(false); return; }
    let alive = true;
    setLoading(true); setError(null);
    api<T>(path).then((d) => alive && setData(d)).catch((e) => alive && setError(e.message)).finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, tick, ...deps]);
  return { data, error, loading, reload: () => setTick((t) => t + 1), setData };
}

export function Toast({ message, onClose, kind = 'success' }: { message: string | null; onClose: () => void; kind?: 'success' | 'error' }) {
  useEffect(() => { if (message) { const t = setTimeout(onClose, 4500); return () => clearTimeout(t); } }, [message, onClose]);
  if (!message) return null;
  return (
    <div role="status" className={`fixed bottom-6 right-6 z-[100] max-w-sm px-4 py-3 rounded-xl shadow-2xl border backdrop-blur-xl ${kind === 'success' ? 'bg-emerald-600/90 border-emerald-400/40' : 'bg-red-600/90 border-red-400/40'}`}>
      {message}
    </div>
  );
}

export function BadgeToasts({ badges }: { badges?: { key: string; icon: string; name: string }[] }) {
  const [list, setList] = useState(badges || []);
  useEffect(() => { if (badges?.length) setList(badges); }, [badges]);
  useEffect(() => { if (list.length) { const t = setTimeout(() => setList([]), 5000); return () => clearTimeout(t); } }, [list]);
  if (!list.length) return null;
  return (
    <div className="fixed top-20 right-6 z-[100] space-y-2">
      {list.map((b) => (
        <div key={b.key} className="px-4 py-3 rounded-xl bg-gradient-to-r from-yellow-500/90 to-orange-500/90 shadow-2xl text-white font-medium">{b.icon} Badge unlocked: {b.name}</div>
      ))}
    </div>
  );
}

export function TabBar<T extends string>({ tabs, value, onChange }: { tabs: { key: NoInfer<T>; label: string }[]; value: T; onChange: (k: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2 mb-6" role="tablist">
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}
          className={`px-4 py-2 rounded-xl text-sm transition-all ${value === t.key ? 'bg-gradient-to-r from-purple-600 to-blue-600' : 'bg-white/5 hover:bg-white/10 border border-white/10'}`}>{t.label}</button>
      ))}
    </div>
  );
}

export function LinkCard({ to, children, className = '' }: { to: string; children: ReactNode; className?: string }) {
  return <Link to={to} className={`block ${glass} p-4 hover:bg-white/10 transition-all ${className}`}>{children}</Link>;
}

/** Minimal, safe Markdown renderer (no HTML injection): headings, lists, code blocks, inline code, bold, quotes. */
export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let i = 0, key = 0;
  const inline = (s: string): ReactNode[] => {
    const out: ReactNode[] = [];
    const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;
    let last = 0, m: RegExpExecArray | null;
    while ((m = re.exec(s))) {
      if (m.index > last) out.push(s.slice(last, m.index));
      const t = m[0];
      if (t.startsWith('`')) out.push(<code key={out.length} className="px-1.5 py-0.5 rounded bg-black/40 text-purple-200 text-[0.9em]">{t.slice(1, -1)}</code>);
      else if (t.startsWith('**')) out.push(<strong key={out.length}>{t.slice(2, -2)}</strong>);
      else out.push(<em key={out.length}>{t.slice(1, -1)}</em>);
      last = m.index + t.length;
    }
    if (last < s.length) out.push(s.slice(last));
    return out;
  };
  while (i < lines.length) {
    const l = lines[i];
    if (l.startsWith('```')) {
      const code: string[] = []; i++;
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]);
      i++;
      blocks.push(<pre key={key++} className="my-2 p-3 rounded-xl bg-black/40 border border-white/10 overflow-x-auto text-sm"><code>{code.join('\n')}</code></pre>);
      continue;
    }
    if (/^\s*([-*•]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*•]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*•]|\d+\.)\s+/, ''));
      const L = ordered ? 'ol' : 'ul';
      blocks.push(<L key={key++} className={`my-2 pl-5 space-y-1 ${ordered ? 'list-decimal' : 'list-disc'}`}>{items.map((x, j) => <li key={j}>{inline(x)}</li>)}</L>);
      continue;
    }
    if (/^#{1,4}\s/.test(l)) { blocks.push(<div key={key++} className="font-semibold text-lg mt-3 mb-1">{inline(l.replace(/^#+\s/, ''))}</div>); i++; continue; }
    if (l.startsWith('>')) {
      const q: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) q.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push(<blockquote key={key++} className="my-2 pl-3 border-l-2 border-purple-500/60 text-gray-300 whitespace-pre-wrap">{inline(q.join('\n'))}</blockquote>);
      continue;
    }
    if (!l.trim()) { i++; continue; }
    blocks.push(<p key={key++} className="my-1.5 leading-relaxed">{inline(l)}</p>);
    i++;
  }
  return <div>{blocks}</div>;
}
