import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { tabbables, trapTab } from '../lib/focusTrap';

interface Props {
  /** The id of the sheet's title. */
  labelledBy: string;
  describedBy?: string;
  onClose: () => void;
  /** While a call runs, Escape and a tap outside don't close it. */
  busy?: boolean;
  /** bottom: a bottom sheet (LIB 19–22). center: a confirmation dialog (LIB 3.5.1, PROF 10). */
  variant?: 'bottom' | 'center';
  role?: 'dialog' | 'alertdialog';
  testId?: string;
  children: ReactNode;
}

/**
 * The app's sheets and confirmation dialogs (LIB 3.8): modal, Escape or a tap
 * outside closes them, Tab stays inside, and focus goes back to whatever opened
 * them. It opens on the element marked data-autofocus, else on the first one
 * Tab reaches.
 */
export default function Sheet({
  labelledBy, describedBy, onClose, busy = false, variant = 'bottom', role = 'dialog', testId, children,
}: Props) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const root = box.current;
    if (root) (root.querySelector<HTMLElement>('[data-autofocus]') ?? tabbables(root)[0] ?? root).focus();
    return () => opener?.focus?.();
  }, []);

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      if (!busy) onClose();
      return;
    }
    trapTab(event, box.current);
  };

  const center = variant === 'center';
  return (
    <div
      data-testid={testId}
      className={`fixed inset-0 z-50 flex justify-center bg-black/40 ${center ? 'items-center px-4' : 'items-end'}`}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={box}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={`flex max-h-[90dvh] w-full flex-col gap-3 overflow-y-auto bg-tzipur-surface shadow-xl outline-none ${
          center ? 'max-w-sm rounded-3xl p-6' : 'max-w-md rounded-t-3xl px-5 pb-6 pt-3'
        }`}
        onKeyDown={onKey}
      >
        {!center && <span aria-hidden="true" className="mx-auto h-1 w-10 shrink-0 rounded-full bg-tzipur-border" />}
        {children}
      </div>
    </div>
  );
}
