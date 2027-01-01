import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Series } from '../../../api/metrics';

/**
 * Hand-rolled SVG charts for the internal operator dashboard (no charting
 * dependency). Design follows the dataviz method: magnitude uses a single
 * sequential hue; the generation funnel and safety guardrails use reserved
 * status colors, each paired with a text label (identity never color-alone);
 * values wear text inks, not the mark color. Every color is a theme token, so
 * the charts follow dark mode with the rest of the app (index.css). The bars
 * follow the page's direction; a line chart runs left to right in every
 * language, as time does on a chart.
 */

// CSS variables, so a color changes with the theme (index.css).
export const SEQ = 'var(--color-chart-seq)'; // sequential magnitude hue (one hue)
export const STATUS: Record<string, string> = {
  good: 'var(--color-chart-good)',
  critical: 'var(--color-chart-critical)',
  warning: 'var(--color-chart-warning)',
  neutral: 'var(--color-chart-neutral)',
};

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-tzipur-border bg-tzipur-surface p-4 shadow-sm">
      {title && <h3 className="mb-3 text-sm font-semibold text-tzipur-muted">{title}</h3>}
      {children}
    </div>
  );
}

export function StatTile({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <div className="rounded-xl border border-tzipur-border bg-tzipur-surface p-4 shadow-sm">
      <div className="text-2xl font-bold text-tzipur-brown tabular-nums">{value}</div>
      <div className="mt-1 text-xs font-medium text-tzipur-muted">{label}</div>
      {hint && <div className="mt-0.5 text-[11px] text-tzipur-muted">{hint}</div>}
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
          <div className="w-32 shrink-0 truncate text-xs text-tzipur-muted" title={item.label}>{item.label}</div>
          <div className="h-5 flex-1 rounded bg-tzipur-border/60">
            <div
              className="h-5 rounded"
              style={{ width: `${(item.value / max) * 100}%`, backgroundColor: item.color || SEQ, minWidth: item.value > 0 ? 4 : 0 }}
              title={`${item.label}: ${item.value}`}
            />
          </div>
          <div className="w-10 shrink-0 text-end text-xs font-semibold text-tzipur-brown tabular-nums">{item.value}</div>
        </div>
      ))}
    </div>
  );
}

export function LineChart({ data, label }: { data: Series[]; label: string }) {
  const { t } = useTranslation();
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
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={t('metrics.overTime', { label })} direction="ltr" className="block">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} strokeWidth={1} className="stroke-tzipur-border" />
          <text x={padL - 6} y={y(t) + 3} textAnchor="end" fontSize={10} className="fill-tzipur-muted">{t}</text>
        </g>
      ))}
      {n > 1 && <polyline points={points} fill="none" style={{ stroke: SEQ }} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
      {data.map((d, i) => (
        <circle key={d.period} cx={x(i)} cy={y(d.count)} r={4} style={{ fill: SEQ }} strokeWidth={1.5} className="stroke-tzipur-surface">
          <title>{`${d.period}: ${d.count}`}</title>
        </circle>
      ))}
      {/* First and last period labels only, to avoid crowding. */}
      <text x={padL} y={H - 8} textAnchor="start" fontSize={10} className="fill-tzipur-muted">{data[0].period}</text>
      {n > 1 && <text x={W - padR} y={H - 8} textAnchor="end" fontSize={10} className="fill-tzipur-muted">{data[n - 1].period}</text>}
    </svg>
  );
}

export function Empty() {
  const { t } = useTranslation();
  return <div className="py-4 text-sm italic text-tzipur-muted">{t('metrics.empty')}</div>;
}
