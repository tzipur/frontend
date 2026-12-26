import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, Check } from 'lucide-react';
import { Button } from './Button';
import { figureArt } from '../lib/children';
import { GENERAL_SHELF, type ShelfChild } from '../lib/shelves';

/** What Tab moves through: the radio group once (its checked radio, else its first), then the links and buttons. */
function focusables(root: HTMLElement): HTMLElement[] {
  const radios = [...root.querySelectorAll<HTMLInputElement>('input[type="radio"]:not([disabled])')];
  const radio = radios.find((element) => element.checked) ?? radios[0];
  const others = [...root.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')];
  return radio ? [radio, ...others] : others;
}

interface Props {
  /** save: a ready story gets its first shelf (LIB 4.2). move: a saved story changes shelves (4.3). */
  mode: 'save' | 'move';
  storyTitle?: string | null;
  /** The family's active children: one shelf each, then the general shelf. */
  shelves: ShelfChild[];
  /** In move mode, the story's shelf now: a child id, or null for the general shelf. Disabled, marked המדף הנוכחי. */
  current?: string | null;
  busy?: boolean;
  /** The chosen shelf: a child id, or null for the general shelf. */
  onPick: (createdFor: string | null) => void;
  onClose: () => void;
}

/**
 * The shelf picker (22, LIB 3.7): a bottom sheet listing every active child's
 * shelf, then the general one. Focus stays inside it and goes back to whatever
 * opened it.
 */
export default function ShelfPicker({ mode, storyTitle, shelves, current, busy = false, onPick, onClose }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const currentKey = current === undefined ? undefined : (current ?? GENERAL_SHELF);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    if (sheet.current) focusables(sheet.current)[0]?.focus();
    return () => opener?.focus?.();
  }, []);

  // Escape closes; Tab stays inside the sheet.
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !sheet.current) return;
    const tabbable = focusables(sheet.current);
    const first = tabbable[0];
    const last = tabbable[tabbable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  // With no children the general shelf is the only one, and a moved story is on it already (3.7).
  const onlyGeneral = shelves.length === 0 && mode === 'move';
  const options = [
    ...shelves.map((child) => ({
      key: child.child_user_id,
      label: t('library.shelf.childTitle', { name: child.child_nickname ?? '' }),
      icon: <span className="text-base">{figureArt(child.avatar_id)}</span>,
    })),
    { key: GENERAL_SHELF, label: t('library.shelf.generalTitle'), icon: <BookOpen className="h-4 w-4 text-tzipur-sky" /> },
  ];

  return (
    <div
      data-testid="shelf-picker-backdrop"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex w-full max-w-md flex-col gap-3 rounded-t-3xl bg-tzipur-surface px-5 pb-6 pt-3 shadow-xl"
        onKeyDown={onKey}
      >
        <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-tzipur-border" />
        <div className="flex flex-col text-start">
          <h2 id={titleId} className="text-[1.05rem] font-bold text-tzipur-brown">
            {t(mode === 'save' ? 'library.picker.saveTitle' : 'library.picker.moveTitle')}
          </h2>
          {storyTitle && <p className="text-sm text-tzipur-muted">{storyTitle}</p>}
        </div>

        {onlyGeneral ? (
          <Link to="/profile" className="flex min-h-12 items-center font-bold text-tzipur-sky underline">
            {t('library.addChild')}
          </Link>
        ) : (
          <>
            <fieldset className="flex flex-col gap-2" aria-labelledby={titleId} disabled={busy}>
              {options.map((option) => {
                const isCurrent = option.key === currentKey;
                const isChosen = option.key === chosen;
                return (
                  <label
                    key={option.key}
                    className={`flex min-h-12 items-center gap-3 rounded-2xl border px-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-tzipur-sky ${
                      isChosen ? 'border-tzipur-sky bg-tzipur-sky/10' : 'border-tzipur-border'
                    } ${isCurrent ? 'opacity-50' : 'cursor-pointer'}`}
                  >
                    <input
                      type="radio"
                      name={titleId}
                      value={option.key}
                      className="sr-only"
                      checked={isChosen}
                      disabled={isCurrent}
                      onChange={() => setChosen(option.key)}
                    />
                    <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-tzipur-sand">
                      {option.icon}
                    </span>
                    <span className="flex-1 text-start text-tzipur-brown">{option.label}</span>
                    {isCurrent && <span className="text-xs text-tzipur-muted">{t('library.picker.current')}</span>}
                    {isChosen && <Check aria-hidden="true" className="h-5 w-5 text-tzipur-sky" />}
                  </label>
                );
              })}
            </fieldset>
            <Button
              type="button"
              fullWidth
              disabled={chosen === null || busy}
              onClick={() => chosen !== null && onPick(chosen === GENERAL_SHELF ? null : chosen)}
            >
              {t(mode === 'save' ? 'library.picker.save' : 'library.picker.move')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
