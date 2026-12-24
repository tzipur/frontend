import { useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/Button';
import type { RegistrationActions, Step3Mode } from '../hooks/useRegistration';
import { useCooldown } from '../hooks/useCooldown';
import { useHeadingFocus } from '../hooks/useHeadingFocus';
import { errorKey, type ErrorId } from '../lib/errors';
import { emailInputs } from '../lib/passwordStrength';
import { hasForeignChars } from '../lib/validation';
import NewPasswordField, { checkNewPassword } from './NewPasswordField';
import { headingClass, subtitleClass } from './styles';

/** Errors shown under the field: the rules (E-30, E-32, E-33), the meter (E-34) and Supabase (E-31). */
type FieldError = Extract<ErrorId, 'E30' | 'E31' | 'E32' | 'E33' | 'E34'>;
const FIELD_ERRORS = new Set<ErrorId>(['E30', 'E31', 'E32', 'E33', 'E34']);
const isFieldError = (id: ErrorId): id is FieldError => FIELD_ERRORS.has(id);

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
  const [error, setError] = useState<FieldError | null>(null);
  const [busy, setBusy] = useState(false);
  const { coolingDown, start: startCooldown } = useCooldown();
  const userInputs = useMemo(() => emailInputs(email), [email]);

  const showError = (id: FieldError) => {
    setError(id);
    passwordInput.current?.focus();
  };

  const submit = async () => {
    if (busy || coolingDown || !online) return;
    setBusy(true);
    const problem = mode === 'password' ? await checkNewPassword(password, userInputs) : null;
    if (problem) {
      setBusy(false);
      showError(problem);
      return;
    }
    setError(null);
    const result = mode === 'password' ? await actions.submitPassword(password) : await actions.retryRegistration();
    setBusy(false);
    if (!result) return;
    if (isFieldError(result)) {
      showError(result);
      return;
    }
    if (result === 'E03') startCooldown();
    actions.report(result, () => void submit());
  };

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
        <NewPasswordField
          id="reg-password"
          label={t('register.step3.password')}
          email={email}
          userInputs={userInputs}
          value={password}
          onChange={(value) => {
            setPassword(value);
            // A masked field hides a Hebrew keyboard, so E-32 shows while typing, not on submit.
            setError(hasForeignChars(value) ? 'E32' : null);
          }}
          error={error && t(errorKey(error))}
          inputRef={passwordInput}
        />
      )}

      <Button type="submit" fullWidth disabled={!online || busy || coolingDown} aria-busy={busy || undefined}>
        {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
        {t(mode === 'retry' ? 'register.retry' : 'register.step3.submit')}
      </Button>
    </form>
  );
}
