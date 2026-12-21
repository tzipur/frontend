import type { ReactNode } from 'react';
import type { Series } from '../../../api/metrics';

/**
 * Hand-rolled SVG charts for the internal operator dashboard (no charting
 * dependency). Design follows the dataviz method: magnitude uses a single
 * sequential hue; the generation funnel and safety guardrails use reserved
 * status colors, each paired with a text label (identity never color-alone);
 * values wear text inks, not the mark color. LTR, light surface only.
 */

export const INK = '#1f2937';
export const MUTED = '#6b7280';
export const SEQ = '#2f6fb0'; // sequential magnitude hue (one hue)
export const STATUS: Record<string, string> = {
  good: '#2e7d4f',
  critical: '#c2362f',
  warning: '#b7791f',
  neutral: '#64748b',
};

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="text-lg font-bold text-slate-800 mb-4 pb-2 border-b border-slate-200">{title}</h2>
      {children}
    </section>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      {title && <h3 className="text-sm font-semibold text-slate-600 mb-3">{title}</h3>}
      {children}
    </div>
  );
}

export function StatTile({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="text-2xl font-bold text-slate-800 tabular-nums">{value}</div>
      <div className="text-xs font-medium text-slate-500 mt-1">{label}</div>
      {hint && <div className="text-[11px] text-slate-400 mt-0.5">{hint}</div>}
    </div>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">{children}</div>;
}

export interface BarItem { label: string; value: number; color?: string; }

export function BarList({ items }: { items: BarItem[] }) {
  if (!items.length) return <Empty />;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="flex flex-col gap-2.5">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-3">
          <div className="w-32 shrink-0 text-xs text-slate-600 truncate" title={item.label}>{item.label}</div>
          <div className="flex-1 h-5 bg-slate-100 rounded">
            <div
              className="h-5 rounded"
              style={{ width: `${(item.value / max) * 100}%`, backgroundColor: item.color || SEQ, minWidth: item.value > 0 ? 4 : 0 }}
              title={`${item.label}: ${item.value}`}
            />
          </div>
          <div className="w-10 shrink-0 text-xs font-semibold text-slate-700 tabular-nums text-right">{item.value}</div>
        </div>
      ))}
    </div>
  );
}

export function LineChart({ data, label = 'count' }: { data: Series[]; label?: string }) {
  if (!data.length) return <Empty />;

  const W = 640;
  const H = 200;
  const padL = 36;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const max = Math.max(1, ...data.map((d) => d.count));
  const n = data.length;
  const x = (i: number) => padL + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => padT + plotH - (v / max) * plotH;

  const points = data.map((d, i) => `${x(i)},${y(d.count)}`).join(' ');

  // A few recessive gridlines at 0, half, max.
  const ticks = [0, Math.round(max / 2), max];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${label} over time`} className="block">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="#e5e7eb" strokeWidth={1} />
          <text x={padL - 6} y={y(t) + 3} textAnchor="end" fontSize={10} fill={MUTED}>{t}</text>
        </g>
      ))}
      {n > 1 && <polyline points={points} fill="none" stroke={SEQ} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
      {data.map((d, i) => (
        <circle key={d.period} cx={x(i)} cy={y(d.count)} r={4} fill={SEQ} stroke="#fff" strokeWidth={1.5}>
          <title>{`${d.period}: ${d.count}`}</title>
        </circle>
      ))}
      {/* First and last period labels only, to avoid crowding. */}
      <text x={padL} y={H - 8} textAnchor="start" fontSize={10} fill={MUTED}>{data[0].period}</text>
      {n > 1 && <text x={W - padR} y={H - 8} textAnchor="end" fontSize={10} fill={MUTED}>{data[n - 1].period}</text>}
    </svg>
  );
}

export function Empty() {
  return <div className="text-sm text-slate-400 italic py-4">No data in this window.</div>;
}
