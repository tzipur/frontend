import { useId, useRef, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { LegalSection } from '../../lib/legal';
import TermsContent from './TermsContent';

interface Props {
  section: LegalSection;
  onClose: () => void;
}

/** Terms and privacy in a sheet, so the screen under it keeps its state (REG 3.1.1). */
export default function TermsSheet({ section, onClose }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const dialog = useRef<HTMLDivElement>(null);

  // Escape closes; Tab stays inside the sheet.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !dialog.current) return;
    const tabbable = [...dialog.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')];
    const first = tabbable[0];
    const last = tabbable[tabbable.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    const inside = tabbable.some((element) => element === active);
    if (event.shiftKey && (!inside || active === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (!inside || active === last)) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      data-testid="terms-backdrop"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:px-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl bg-tzipur-surface shadow-xl sm:rounded-3xl"
        onKeyDown={onKeyDown}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-tzipur-border px-5 py-3">
          <h2 id={titleId} className="text-lg font-bold text-tzipur-brown">
            {t('legal.title')}
          </h2>
          <button
            type="button"
            className="-m-2 flex min-h-12 min-w-12 items-center justify-center rounded-full text-tzipur-brown hover:bg-tzipur-cream"
            aria-label={t('legal.close')}
            title={t('legal.close')}
            onClick={onClose}
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <TermsContent section={section} headingLevel="h3" />
        </div>
      </div>
    </div>
  );
}
