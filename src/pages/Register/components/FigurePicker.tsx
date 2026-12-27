import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Button } from '../../../components/Button';
import { figureArt, figureNameKey } from '../../../lib/children';

const COLUMNS = 4;

interface Props {
  ids: string[];
  value: string;
  /** The child's nickname, for the title; may be empty. */
  name: string;
  onSave: (id: string) => void;
  onClose: () => void;
  /** A saved child's figure is being saved (KIDS 3.2): the sheet waits and stays open. */
  busy?: boolean;
}

/** The figure grid a child form opens (03d, 14). Nothing changes until שמירה. */
export default function FigurePicker({ ids, value, name, onSave, onClose, busy = false }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  const [selected, setSelected] = useState(() => (ids.includes(value) ? value : (ids[0] ?? value)));
  const initialIndex = useRef(ids.indexOf(selected));

  useEffect(() => {
    options.current[initialIndex.current]?.focus();
  }, []);

  const select = (index: number) => {
    const next = (index + ids.length) % ids.length;
    setSelected(ids[next]);
    options.current[next]?.focus();
  };

  const onOptionKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const rtl = event.currentTarget.closest('[dir]')?.getAttribute('dir') === 'rtl';
    const steps: Record<string, number> = {
      ArrowRight: rtl ? -1 : 1,
      ArrowLeft: rtl ? 1 : -1,
      ArrowDown: COLUMNS,
      ArrowUp: -COLUMNS,
    };
    if (event.key in steps) {
      event.preventDefault();
      select(index + steps[event.key]);
    }
  };

  // Escape closes; Tab stays inside the dialog.
  const onDialogKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      if (!busy) onClose();
      return;
    }
    if (event.key !== 'Tab' || !dialog.current) return;
    const tabbable = [...dialog.current.querySelectorAll<HTMLElement>('button:not([disabled])')].filter(
      (element) => element.tabIndex >= 0,
    );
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

  return (
    <div
      data-testid="figure-backdrop"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 px-4 pb-4 sm:items-center"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-tzipur-surface p-5 shadow-xl"
        onKeyDown={onDialogKey}
      >
        <h2 id={titleId} className="text-center text-lg font-bold text-tzipur-brown">
          {name ? t('register.figurePicker.titleFor', { name }) : t('register.figurePicker.title')}
        </h2>
        <div role="radiogroup" aria-labelledby={titleId} className="grid grid-cols-4 gap-3">
          {ids.map((id, index) => {
            const checked = id === selected;
            return (
              <button
                key={id}
                ref={(element) => {
                  options.current[index] = element;
                }}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={t(figureNameKey(id))}
                tabIndex={checked ? 0 : -1}
                className={`flex aspect-square min-h-12 items-center justify-center rounded-2xl border-2 text-3xl ${
                  checked ? 'border-tzipur-sky bg-tzipur-sky/10' : 'border-tzipur-border bg-tzipur-cream'
                }`}
                onClick={() => setSelected(id)}
                onKeyDown={(event) => onOptionKey(event, index)}
              >
                <span aria-hidden="true">{figureArt(id)}</span>
              </button>
            );
          })}
        </div>
        <Button type="button" fullWidth disabled={busy} aria-busy={busy || undefined} onClick={() => onSave(selected)}>
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
          {t('register.figurePicker.save')}
        </Button>
      </div>
    </div>
  );
}
