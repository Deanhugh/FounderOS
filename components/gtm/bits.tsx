'use client';

import type { ReactNode } from 'react';

export function money(n: number, digits = 3): string {
  return `$${n.toFixed(digits)}`;
}

export function SampleBanner({ text }: { text: string }) {
  return (
    <div
      role="status"
      className="mb-4 rounded-lg-t border border-os-warn/40 bg-os-surface2 px-3 py-2 text-[13px] font-medium text-os-warn"
    >
      {text}
    </div>
  );
}

export function SpendHoldNote({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-[12.5px] text-os-muted">{children}</p>;
}

export function RunSelect({
  runs,
  value,
  onChange,
}: {
  runs: { id: string; label: string; ranAt: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  if (runs.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-[12px] text-os-muted">
      Run
      <select
        className="rounded-md-t border border-os-border bg-os-surface px-2 py-1 text-[12.5px] text-os-text outline-none"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {runs.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label} · {r.ranAt.slice(0, 10)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function SpendPair({ jev, treg }: { jev: number; treg?: number }) {
  return (
    <div className="mb-3 grid grid-cols-2 gap-2">
      <div className="rounded-lg-t border border-os-border bg-os-surface px-3 py-2">
        <div className="text-[10px] uppercase tracking-[0.08em] text-os-dim">Jev spend</div>
        <div className="mt-1 font-mono text-[18px] text-os-accent">{money(jev, 5)}</div>
      </div>
      <div className="rounded-lg-t border border-os-border bg-os-surface px-3 py-2">
        <div className="text-[10px] uppercase tracking-[0.08em] text-os-dim">Treg spend</div>
        <div className="mt-1 font-mono text-[18px] text-os-text">{treg == null ? '—' : money(treg, 3)}</div>
      </div>
    </div>
  );
}

export function BarRow({
  label,
  hint,
  value,
  max,
  tone = 'accent',
}: {
  label: string;
  hint?: string;
  value: number;
  max: number;
  tone?: 'accent' | 'warn' | 'dim';
}) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const fill = tone === 'warn' ? 'bg-os-warn' : tone === 'dim' ? 'bg-os-dim' : 'bg-os-accent';
  return (
    <div className="mb-2 rounded-lg-t border border-os-border bg-os-surface px-3 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-os-muted">{label}</div>
          {hint && <div className="text-[11px] text-os-dim">{hint}</div>}
        </div>
        <div className="font-mono text-[20px] text-os-text">{value}</div>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-os-surface3">
        <div className={`h-full ${fill}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function PipelineList({
  steps,
}: {
  steps: { id: string; provider: string; label: string; detail: string; usd: number; calls?: number }[];
}) {
  return (
    <ol className="space-y-2">
      {steps.map((s) => (
        <li key={s.id} className="rounded-lg-t border border-os-hairline bg-os-surface px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-[0.08em] text-os-dim">{s.provider}</span>
            <span className="font-mono text-[11px] text-os-muted">{money(s.usd, 4)}</span>
          </div>
          <div className="text-[12.5px] text-os-text">{s.label}</div>
          {s.detail && <div className="text-[11.5px] text-os-dim">{s.detail}</div>}
        </li>
      ))}
    </ol>
  );
}

export function Pill({
  active,
  children,
  onClick,
}: {
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-2 py-0.5 text-[11px] ${
        active ? 'border-os-accent bg-os-accent/10 text-os-accent' : 'border-os-border bg-os-surface text-os-muted hover:text-os-text'
      }`}
    >
      {children}
    </button>
  );
}

export function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: 'ok' | 'warn' | 'muted' | 'accent' }) {
  const cls =
    tone === 'ok'
      ? 'border-os-ok/40 text-os-ok'
      : tone === 'warn'
        ? 'border-os-warn/40 text-os-warn'
        : tone === 'accent'
          ? 'border-os-accent/40 text-os-accent'
          : 'border-os-border text-os-muted';
  return <span className={`inline-flex rounded-full border px-1.5 py-0.5 text-[10.5px] ${cls}`}>{children}</span>;
}

export function ProbBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="mb-1.5">
      <div className="flex justify-between text-[11px] text-os-muted">
        <span>{label}</span>
        <span className="font-mono">{value.toFixed(2)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-os-surface3">
        <div className="h-full bg-os-accent" style={{ width: `${Math.min(100, value * 100)}%` }} />
      </div>
    </div>
  );
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}
