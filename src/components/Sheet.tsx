import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type TouchEvent } from 'react';
import { tabbables, trapTab } from '../lib/focusTrap';

interface Props {
  /** The id of the sheet's title. */
  labelledBy: string;
  describedBy?: string;
  onClose: () => void;
  /** While a call runs, Escape, a tap outside and a swipe down don't close it. */
  busy?: boolean;
  /** bottom: a bottom sheet (LIB 19–22). center: a confirmation dialog (LIB 3.5.1, PROF 10). */
  variant?: 'bottom' | 'center';
  role?: 'dialog' | 'alertdialog';
  testId?: string;
  children: ReactNode;
}

/** How far a bottom sheet is pulled down before letting go closes it, in pixels. */
const SWIPE_MIN = 48;
const SWIPE_MAX = 120;

/**
 * The app's sheets and confirmation dialogs (LIB 3.8): modal, Escape or a tap
 * outside closes them, Tab stays inside, and focus goes back to whatever opened
 * them. It opens on the element marked data-autofocus, else on the first one
 * Tab reaches. A bottom sheet also closes when it is swiped down (LIB 3.4): it
 * follows the finger, and closes if let go a third of the way down (48–120 px);
 * short of that it slides back. The swipe starts only with the sheet scrolled to
 * its top, so it never fights the sheet's own scrolling. The phone's back button
 * is the caller's: see useHistoryOverlay.
 */
export default function Sheet({
  labelledBy, describedBy, onClose, busy = false, variant = 'bottom', role = 'dialog', testId, children,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ startY: number; pulled: number } | null>(null);
  const [pulled, setPulled] = useState(0);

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

  const swipeStart = (event: TouchEvent<HTMLDivElement>) => {
    if (center || busy || event.touches.length !== 1 || (box.current?.scrollTop ?? 0) > 0) return;
    swipe.current = { startY: event.touches[0].clientY, pulled: 0 };
  };
  const swipeMove = (event: TouchEvent<HTMLDivElement>) => {
    const now = swipe.current;
    if (!now) return;
    if ((box.current?.scrollTop ?? 0) > 0 || event.touches.length !== 1) {
      // The finger went up first and scrolled the sheet: that's a scroll, not a swipe.
      swipe.current = null;
      setPulled(0);
      return;
    }
    now.pulled = Math.max(0, event.touches[0].clientY - now.startY);
    setPulled(now.pulled);
  };
  const swipeEnd = () => {
    const now = swipe.current;
    swipe.current = null;
    if (!now) return;
    const enough = Math.max(SWIPE_MIN, Math.min(SWIPE_MAX, (box.current?.offsetHeight ?? 0) / 3));
    if (now.pulled >= enough && !busy) onClose();
    else setPulled(0);
  };
  const swipeCancel = () => {
    swipe.current = null;
    setPulled(0);
  };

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
        className={`flex max-h-[90dvh] w-full flex-col gap-3 overflow-y-auto overscroll-contain bg-tzipur-surface shadow-xl outline-none ${
          center
            ? 'max-w-sm rounded-3xl p-6'
            : 'max-w-md rounded-t-3xl px-5 pb-6 pt-3 transition-transform duration-200 motion-reduce:transition-none'
        }`}
        style={pulled > 0 ? { transform: `translateY(${pulled}px)`, transition: 'none' } : undefined}
        onKeyDown={onKey}
        onTouchStart={swipeStart}
        onTouchMove={swipeMove}
        onTouchEnd={swipeEnd}
        onTouchCancel={swipeCancel}
      >
        {!center && <span aria-hidden="true" className="mx-auto h-1 w-10 shrink-0 rounded-full bg-tzipur-border" />}
        {children}
      </div>
    </div>
  );
}
