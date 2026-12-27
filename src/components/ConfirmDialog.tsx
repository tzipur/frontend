import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Button } from './Button';
import Sheet from './Sheet';

interface Props {
  title: string;
  /** The line under the title. */
  body?: ReactNode;
  /** The round icon above the title: red for something that can't be undone. */
  icon?: ReactNode;
  confirmLabel: string;
  /** The button that closes it; ביטול unless set. */
  cancelLabel?: string;
  /** A red button, for what can't be undone. */
  destructive?: boolean;
  /** The call runs: the buttons wait and the confirm button spins. */
  busy?: boolean;
  /** Anything between the text and the buttons, such as a choice. */
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * The app's confirmation dialog (LIB 3.5.1; KIDS 15 and 3.1.1, PROF 10): an
 * alertdialog that opens on its cancel button, so Enter never confirms by mistake.
 */
export default function ConfirmDialog({
  title, body, icon, confirmLabel, cancelLabel, destructive = false, busy = false, children, onConfirm, onCancel,
}: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const bodyId = useId();
  return (
    <Sheet labelledBy={titleId} describedBy={body ? bodyId : undefined} onClose={onCancel} busy={busy} variant="center" role="alertdialog">
      {icon && (
        <span
          aria-hidden="true"
          className={`mx-auto flex h-[52px] w-[52px] items-center justify-center rounded-full ${
            destructive ? 'bg-tzipur-error-bg text-tzipur-error' : 'bg-tzipur-sky/10 text-tzipur-sky'
          }`}
        >
          {icon}
        </span>
      )}
      <h2 id={titleId} className="text-center text-[1.3rem] font-bold text-tzipur-brown text-balance">{title}</h2>
      {body && <p id={bodyId} className="text-center text-sm leading-relaxed text-tzipur-muted">{body}</p>}
      {children}
      <Button type="button" variant={destructive ? 'destructive' : 'primary'} fullWidth disabled={busy} onClick={onConfirm}>
        {busy && <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />}
        {confirmLabel}
      </Button>
      <Button type="button" variant="ghost" fullWidth disabled={busy} data-autofocus onClick={onCancel}>
        {cancelLabel ?? t('common.cancel')}
      </Button>
    </Sheet>
  );
}
