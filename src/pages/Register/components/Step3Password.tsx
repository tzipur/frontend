import { useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/Button';
import type { RegistrationActions, Step3Mode } from '../hooks/useRegistration';
import { useCooldown } from '../hooks/useCooldown';
import { useHeadingFocus } from '../hooks/useHeadingFocus';
import { errorKey, type ErrorId } from '../lib/errors';
import { emailInputs, MIN_SCORE, passwordScore } from '../lib/passwordStrength';
import { hasForeignChars, passwordProblem } from '../lib/validation';
import PasswordMeter from './PasswordMeter';
import { fieldErrorClass, headingClass, inputClass, labelClass, subtitleClass } from './styles';

/** Errors shown under the field: the rules (E-30, E-32, E-33), the meter (E-34) and Supabase (E-31). */
type FieldError = Extract<ErrorId, 'E30' | 'E31' | 'E32' | 'E33' | 'E34'>;
const FIELD_ERRORS = new Set<ErrorId>(['E30', 'E31', 'E32', 'E33', 'E34']);
const isFieldError = (id: ErrorId): id is FieldError => FIELD_ERRORS.has(id);

/** REG 3.1.3 for password managers. Symbols are listed, since their "special" class includes the space. */
const PASSWORD_RULES =
  'minlength: 8; required: upper; required: lower; required: digit; ' +
  "required: [-!\"#$%&'()*+,./:;<=>?@[\\^_`{|}~]];";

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
    const problem = mode === 'password' ? passwordProblem(password) : null;
    if (problem) {
      showError(problem);
      return;
    }
    setError(null);
    setBusy(true);
    if (mode === 'password') {
      // Null when the checker didn't load (no connection or a failure): the rules alone decide.
      const score = await passwordScore(password, userInputs);
      if (score !== null && score < MIN_SCORE) {
        setBusy(false);
        showError('E34');
        return;
      }
    }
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
              passwordrules={PASSWORD_RULES}
              autoCapitalize="off"
              spellCheck={false}
              dir="ltr"
              className={`${inputClass} pe-14`}
              value={password}
              onChange={(event) => {
                const value = event.target.value;
                setPassword(value);
                // A masked field hides a Hebrew keyboard, so E-32 shows while typing, not on submit.
                setError(hasForeignChars(value) ? 'E32' : null);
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
          <PasswordMeter password={password} userInputs={userInputs} />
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
