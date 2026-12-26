import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import i18n from '../../../i18n';
import { errorKey, type AnyErrorId } from './errors';

const ERROR_MS = 6000;

interface ErrorOptions {
  /** Shows a נסו שוב button that runs this. */
  retry?: () => void;
  /** Values for the message, e.g. { n: 30 }. */
  values?: Record<string, unknown>;
}

/** A toast for an error that isn't about one field (REG 9.1): 6 seconds, dismissable, announced. */
export function notifyError(id: AnyErrorId, { retry, values = {} }: ErrorOptions = {}) {
  toast.error(
    (current) => (
      <span className="flex items-center gap-2">
        <span>{i18n.t(errorKey(id), values)}</span>
        {retry && (
          <button
            type="button"
            className="shrink-0 font-bold text-tzipur-sky underline min-h-12 px-1"
            onClick={() => {
              toast.dismiss(current.id);
              retry();
            }}
          >
            {i18n.t('register.retry')}
          </button>
        )}
        <button
          type="button"
          className="shrink-0 p-1 text-tzipur-brown/70 min-h-12"
          aria-label={i18n.t('register.close')}
          onClick={() => toast.dismiss(current.id)}
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </span>
    ),
    { id, duration: ERROR_MS, ariaProps: { role: 'alert', 'aria-live': 'assertive' } },
  );
}

/** A short confirmation, e.g. "שלחנו קוד חדש", with values for the message, e.g. { name: 'נועה' }. */
export function notifyInfo(key: string, values: Record<string, unknown> = {}) {
  toast.success(i18n.t(key, values), { id: key });
}

/**
 * The toast the main page opens with after registration (REG-LCK13), sign-in
 * or a password reset (SIGN 2.2), with a second line when a guest story was saved.
 */
export function notifyWelcome(savedStoryId: string | null, key = 'register.welcome') {
  toast.success(
    <span className="flex flex-col">
      <span>{i18n.t(key)}</span>
      {savedStoryId && <span className="text-sm font-normal">{i18n.t('register.storySaved')}</span>}
    </span>,
    { id: 'register-welcome', duration: ERROR_MS },
  );
}
