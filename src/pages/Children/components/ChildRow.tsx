import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import type { FamilyChild } from '../../../api/registration';
import { figureArt } from '../../../lib/children';
import { ageText, rowDetails } from '../lib/childText';

interface Props {
  child: FamilyChild;
  /** The form is open below; the row then only closes it. */
  expanded: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

/** One saved child on 14: figure, nickname and "בת 6 · ציור, דינוזאורים". Tapping it opens the form. */
export default function ChildRow({ child, expanded, disabled, onToggle }: Props) {
  const { t } = useTranslation();
  const name = child.child_nickname;
  return (
    <button
      id={`child-row-${child.child_user_id}`}
      type="button"
      aria-expanded={expanded}
      aria-label={t('children.rowName', { name, age: ageText(t, child) })}
      disabled={disabled}
      onClick={onToggle}
      className="flex min-h-[72px] w-full items-center gap-3 rounded-3xl border border-tzipur-border bg-tzipur-surface p-3 text-start disabled:opacity-60"
    >
      <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-tzipur-sand text-3xl">
        {figureArt(child.avatar_id)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-bold text-tzipur-brown">{name}</span>
        <span className="truncate text-sm text-tzipur-muted">{rowDetails(t, child)}</span>
      </span>
      <ChevronDown
        aria-hidden="true"
        className={`h-5 w-5 shrink-0 text-tzipur-muted transition-transform ${expanded ? 'rotate-180' : ''}`}
      />
    </button>
  );
}
