import type { ReactNode } from 'react';

export type Tone = 'good' | 'warn' | 'bad' | 'plain';

/** A level bar like a fuel gauge: how much is there, with an optional mark such as the reorder point. */
export function LevelBar({ percent, tone, mark, label }: { percent: number; tone: Tone; mark?: number; label: string }) {
  return (
    <span
      className={`level tone-${tone}`}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      aria-label={label}
    >
      <span className="level-fill" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
      {mark !== undefined && <span className="level-mark" style={{ left: `${mark}%` }} />}
    </span>
  );
}

export interface Column {
  key: string;
  label: string;
  value: number;
  text: string;
  strong?: boolean;
}
/** One series over time. Every column names its value on hover, and the latest one always shows it. */
export function ColumnChart({ columns, label }: { columns: Column[]; label: string }) {
  const max = Math.max(1, ...columns.map((c) => c.value));
  return (
    <ul className="columns" aria-label={label}>
      {columns.map((c) => (
        <li key={c.key} className={c.strong ? 'strong' : undefined} tabIndex={0} aria-label={`${c.label}: ${c.text}`}>
          <span className="column-plot">
            <span className="column-bar" style={{ height: `${Math.max(1, (c.value / max) * 100)}%` }}>
              <b>{c.text}</b>
            </span>
          </span>
          <span className="column-label">{c.label}</span>
        </li>
      ))}
    </ul>
  );
}
export function RankBars({ rows, label }: { rows: { key: string; name: ReactNode; value: number }[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="ranks" aria-label={label}>
      {rows.map((r) => (
        <li key={r.key}>
          <span>{r.name}</span>
          <b>{r.value}</b>
          <span className="rank-bar" style={{ width: `${(r.value / max) * 100}%` }} aria-hidden="true" />
        </li>
      ))}
    </ul>
  );
}
