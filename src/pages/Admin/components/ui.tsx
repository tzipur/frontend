import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

// The admin pages' small parts, after the mockup's .segd, .bdg, .dbtn, .tbl and .panel (37-41).

export const headingClass = 'text-lg font-bold text-tzipur-brown';
export const panelClass = 'rounded-xl border border-tzipur-border bg-tzipur-surface px-3 py-2.5';
export const panelTitleClass = 'mb-2 text-[12.5px] font-bold text-tzipur-brown';
export const tableWrapClass = 'overflow-x-auto rounded-xl border border-tzipur-border bg-tzipur-surface';
export const tableClass = 'w-full min-w-[720px] border-collapse text-[12px] tabular-nums';
export const thClass = 'bg-tzipur-sand px-2.5 py-[7px] text-start text-[11px] font-bold text-tzipur-muted';
export const tdClass = 'border-t border-tzipur-border px-2.5 py-2 text-start align-middle';

export interface Option<T extends string> {
  value: T;
  label: string;
}

/** A segmented radio group (.segd): real radios, so the keys and screen readers work as for any radio group. */
export function Segmented<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  disabled = false,
}: {
  name: string;
  legend: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="flex overflow-hidden rounded-[10px] border border-tzipur-border bg-tzipur-surface" disabled={disabled}>
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={`cursor-pointer px-[11px] py-[5px] text-[12px] font-bold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-tzipur-sky-dark has-[:disabled]:cursor-not-allowed ${
            option.value === value ? 'bg-tzipur-sky text-white' : 'text-tzipur-brown hover:bg-tzipur-sand'
          }`}
        >
          <input
            type="radio"
            className="sr-only"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

export type Tone = 'ok' | 'bad' | 'warn' | 'info';

const TONES: Record<Tone, string> = {
  ok: 'bg-tzipur-ok/14 text-tzipur-ok',
  bad: 'bg-tzipur-error-bg text-tzipur-error',
  warn: 'bg-tzipur-warn/15 text-tzipur-warn',
  info: 'bg-tzipur-sky/14 text-tzipur-sky-dark',
};

/** A status pill (.bdg). */
export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-bold ${TONES[tone]}`}>
      {children}
    </span>
  );
}

type ActionVariant = 'primary' | 'secondary' | 'danger' | 'dangerOutline';

const VARIANTS: Record<ActionVariant, string> = {
  primary: 'bg-tzipur-sky text-white hover:bg-tzipur-sky-dark',
  secondary: 'border border-tzipur-sky text-tzipur-sky hover:bg-tzipur-sky/10',
  danger: 'bg-tzipur-error text-white hover:bg-tzipur-error/85',
  dangerOutline: 'border border-tzipur-error text-tzipur-error hover:bg-tzipur-error-bg',
};

/**
 * A button that calls an API (.dbtn): while busy it shows a spinner and
 * ignores more clicks until the call returns (ADM 3.5).
 */
export function ActionButton({
  variant = 'primary',
  busy = false,
  icon,
  children,
  disabled,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ActionVariant; busy?: boolean; icon?: ReactNode }) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled}
      aria-busy={busy || undefined}
      onClick={busy ? undefined : onClick}
      className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[10px] px-3 text-[12.5px] font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]}`}
    >
      {busy ? <Loader2 aria-hidden="true" className="h-[15px] w-[15px] animate-spin" /> : icon}
      {children}
    </button>
  );
}

/** The footer of a list: the count and the page, with previous and next. */
export function Pager({
  label,
  summary,
  page,
  pages,
  onPage,
  previousLabel,
  nextLabel,
  disabled = false,
}: {
  label: string;
  summary: string;
  page: number;
  pages: number;
  onPage: (page: number) => void;
  previousLabel: string;
  nextLabel: string;
  disabled?: boolean;
}) {
  return (
    <nav aria-label={label} className="flex items-center gap-2 text-[12px] text-tzipur-muted">
      <p className="m-0" aria-live="polite">
        {summary}
      </p>
      <span className="flex-1" />
      <ActionButton variant="secondary" disabled={disabled || page <= 1} onClick={() => onPage(page - 1)}>
        {previousLabel}
      </ActionButton>
      <ActionButton variant="secondary" disabled={disabled || page >= pages} onClick={() => onPage(page + 1)}>
        {nextLabel}
      </ActionButton>
    </nav>
  );
}
