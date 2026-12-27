import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** The rounded list the account screens use (08): rows with a line between them. */
export function ListCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <ul className={`divide-y divide-tzipur-border overflow-hidden rounded-2xl border border-tzipur-border bg-tzipur-surface ${className}`}>
      {children}
    </ul>
  );
}

interface RowProps {
  icon: ReactNode;
  label: string;
  /** A link to another screen, with the chevron; without it the row is a button. */
  to?: string;
  onClick?: () => void;
  /** Between the label and the chevron, such as the children's figures. */
  extra?: ReactNode;
  danger?: boolean;
}

const rowClass = 'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start';

/** One row of a ListCard. */
export function ListRow({ icon, label, to, onClick, extra, danger = false }: RowProps) {
  const { i18n } = useTranslation();
  const Chevron = i18n.dir() === 'rtl' ? ChevronLeft : ChevronRight;
  const tone = danger ? 'text-tzipur-error' : 'text-tzipur-brown';
  const content = (
    <>
      <span aria-hidden="true" className={danger ? 'text-tzipur-error' : 'text-tzipur-sky'}>{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {extra}
      {to && !danger && <Chevron aria-hidden="true" className="h-5 w-5 shrink-0 text-tzipur-muted" />}
    </>
  );
  return (
    <li>
      {to ? (
        <Link to={to} className={`${rowClass} ${tone}`}>{content}</Link>
      ) : (
        <button type="button" onClick={onClick} className={`${rowClass} ${tone}`}>{content}</button>
      )}
    </li>
  );
}
