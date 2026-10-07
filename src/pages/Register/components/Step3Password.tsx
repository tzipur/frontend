import { useRef, useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/Button';
import type { RegistrationActions, Step3Mode } from '../hooks/useRegistration';
import { useCooldown } from '../hooks/useCooldown';
import { useHeadingFocus } from '../hooks/useHeadingFocus';
import { errorKey } from '../lib/errors';
import { isValidPassword } from '../lib/validation';
import { fieldErrorClass, headingClass, inputClass, labelClass, subtitleClass } from './styles';

interface Props {
  /** Fills the hidden username field, so password managers save the pair. */
  email: string;
  /** 'retry' after E-22: the password may already be set, so only 4.6 is tried again. */
  mode: Step3Mode;
  online: boolean;
  actions: Pick<RegistrationActions, 'submitPassword' | 'retryRegistration' | 'report'>;
}

/** Screen 03c: the password, then the account is recorded. */
export default function Step3Password({ email, mode, online, actions }: Props) {
  const { t } = useTranslation();
  const heading = useHeadingFocus();
  const passwordInput = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<'E30' | 'E31' | null>(null);
  const [busy, setBusy] = useState(false);
  const { coolingDown, start: startCooldown } = useCooldown();

  const showError = (id: 'E30' | 'E31') => {
    setError(id);
    passwordInput.current?.focus();
  };

  const submit = async () => {
    if (busy || coolingDown || !online) return;
    if (mode === 'password' && !isValidPassword(password)) {
      showError('E30');
      return;
    }
    setError(null);
    setBusy(true);
    const result = mode === 'password' ? await actions.submitPassword(password) : await actions.retryRegistration();
    setBusy(false);
    if (!result) return;
    if (result === 'E30' || result === 'E31') {
      showError(result);
      return;
    }
    if (result === 'E03') startCooldown();
    actions.report(result, () => void submit());
  };

  const describedBy = ['reg-password-hint', error && 'reg-password-error'].filter(Boolean).join(' ');

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex flex-col gap-1">
        <h1 ref={heading} tabIndex={-1} className={headingClass}>
          {t(mode === 'retry' ? 'register.step3.retryTitle' : 'register.step3.title')}
        </h1>
        {mode === 'password' && <p className={subtitleClass}>{t('register.step3.subtitle')}</p>}
      </div>

      {mode === 'retry' ? (
        <p role="alert" className="rounded-2xl bg-tzipur-error-bg px-4 py-3 text-center text-sm text-tzipur-error">
          {t(errorKey('E22'))}
        </p>
      ) : (
        <div>
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={email}
            readOnly
            hidden
            aria-hidden="true"
            tabIndex={-1}
          />
          <label htmlFor="reg-password" className={labelClass}>
            {t('register.step3.password')}
          </label>
          <div className="relative">
            <input
              ref={passwordInput}
              id="reg-password"
              name="password"
              type={visible ? 'text' : 'password'}
              autoComplete="new-password"
              autoCapitalize="off"
              spellCheck={false}
              dir="ltr"
              className={`${inputClass} pe-14`}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (error) setError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy}
            />
            <button
              type="button"
              className="absolute inset-y-0 end-0 flex w-12 items-center justify-center text-tzipur-muted hover:text-tzipur-brown"
              aria-label={t('register.step3.show')}
              aria-pressed={visible}
              onClick={() => setVisible((shown) => !shown)}
            >
              {visible ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
          <p id="reg-password-hint" className="mt-1 text-xs text-tzipur-muted">
            {t('register.step3.hint')}
          </p>
          {error && (
            <p id="reg-password-error" role="alert" className={fieldErrorClass}>
              {t(errorKey(error))}
            </p>
          )}
        </div>
      )}

      <Button type="submit" fullWidth disabled={!online || busy || coolingDown} aria-busy={busy || undefined}>
        {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
        {t(mode === 'retry' ? 'register.retry' : 'register.step3.submit')}
      </Button>
    </form>
  );
}
