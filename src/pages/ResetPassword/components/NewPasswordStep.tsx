import { useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/Button';
import NewPasswordField, { checkNewPassword } from '../../Register/components/NewPasswordField';
import { headingClass } from '../../Register/components/styles';
import { useCooldown } from '../../Register/hooks/useCooldown';
import { useHeadingFocus } from '../../Register/hooks/useHeadingFocus';
import { errorKey, type AnyErrorId } from '../../Register/lib/errors';
import { emailInputs } from '../../Register/lib/passwordStrength';
import { hasForeignChars } from '../../Register/lib/validation';
import type { ResetActions } from '../hooks/useResetPassword';

/** Errors shown under the field: REG's rules and meter, the leaked-password check, and SIGN E-32 (the same password). */
const FIELD_ERRORS = new Set<AnyErrorId>(['E30', 'E31', 'E32', 'E33', 'E34', 'SIGN_E32']);

interface Props {
  /** Fills the hidden username field, so password managers update the saved login. */
  email: string;
  online: boolean;
  actions: Pick<ResetActions, 'savePassword' | 'report'>;
}

/** Screen 04c: the new password, with REG 3.1.3's rules and meter. */
export default function NewPasswordStep({ email, online, actions }: Props) {
  const { t } = useTranslation();
  const heading = useHeadingFocus();
  const passwordInput = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [error, setError] = useState<AnyErrorId | null>(null);
  const [busy, setBusy] = useState(false);
  const { coolingDown, start: startCooldown } = useCooldown();
  const userInputs = useMemo(() => emailInputs(email), [email]);

  const showError = (id: AnyErrorId) => {
    setError(id);
    passwordInput.current?.focus();
  };

  const submit = async () => {
    if (busy || coolingDown || !online) return;
    setBusy(true);
    const problem = await checkNewPassword(password, userInputs);
    if (problem) {
      setBusy(false);
      showError(problem);
      return;
    }
    setError(null);
    const result = await actions.savePassword(password, signOutOthers);
    setBusy(false);
    if (!result) return;
    if (FIELD_ERRORS.has(result)) {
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
      <h1 ref={heading} tabIndex={-1} className={headingClass}>
        {t('signin.reset.passwordTitle')}
      </h1>

      <NewPasswordField
        id="reset-password"
        label={t('signin.reset.password')}
        email={email}
        userInputs={userInputs}
        value={password}
        onChange={(value) => {
          setPassword(value);
          // A masked field hides a Hebrew keyboard, so REG E-32 shows while typing.
          setError(hasForeignChars(value) ? 'E32' : null);
        }}
        error={error && t(errorKey(error))}
        inputRef={passwordInput}
      />

      <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-tzipur-brown">
        <input
          type="checkbox"
          className="h-5 w-5 shrink-0 accent-tzipur-sky"
          checked={signOutOthers}
          onChange={(event) => setSignOutOthers(event.target.checked)}
        />
        <span>{t('signin.reset.signOutOthers')}</span>
      </label>

      <Button type="submit" fullWidth disabled={!online || busy || coolingDown} aria-busy={busy || undefined}>
        {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
        {t('signin.reset.save')}
      </Button>
    </form>
  );
}
