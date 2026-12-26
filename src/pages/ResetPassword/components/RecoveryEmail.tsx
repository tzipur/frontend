import { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/Button';
import { fieldErrorClass, headingClass, inputClass, labelClass, subtitleClass } from '../../Register/components/styles';
import { useCooldown } from '../../Register/hooks/useCooldown';
import { useHeadingFocus } from '../../Register/hooks/useHeadingFocus';
import { errorKey } from '../../Register/lib/errors';
import { isValidEmail } from '../../Register/lib/validation';
import type { ResetActions } from '../hooks/useResetPassword';

interface Props {
  /** Filled in from Login, or kept after "הכתובת שגויה?". */
  email: string;
  online: boolean;
  actions: Pick<ResetActions, 'sendCode' | 'report'>;
}

/** Screen 04a: the address the code goes to. */
export default function RecoveryEmail({ email: initialEmail, online, actions }: Props) {
  const { t } = useTranslation();
  const heading = useHeadingFocus();
  const emailInput = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(initialEmail);
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const { coolingDown, start: startCooldown } = useCooldown();

  const showInvalid = () => {
    setInvalid(true);
    emailInput.current?.focus();
  };

  const submit = async () => {
    if (busy || coolingDown || !online) return;
    if (!isValidEmail(email)) {
      showInvalid();
      return;
    }
    setInvalid(false);
    setBusy(true);
    const error = await actions.sendCode(email);
    setBusy(false);
    if (!error) return;
    if (error === 'SIGN_E11') {
      showInvalid();
      return;
    }
    if (error === 'E03') startCooldown();
    actions.report(error, () => void submit());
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
          {t('signin.reset.title')}
        </h1>
        <p className={subtitleClass}>{t('signin.reset.subtitle')}</p>
      </div>

      <div>
        <label htmlFor="reset-email" className={labelClass}>
          {t('signin.login.email')}
        </label>
        <input
          ref={emailInput}
          id="reset-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="off"
          spellCheck={false}
          dir="ltr"
          className={inputClass}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (invalid) setInvalid(false);
          }}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? 'reset-email-error' : undefined}
        />
        {invalid && (
          <p id="reset-email-error" role="alert" className={fieldErrorClass}>
            {t(errorKey('SIGN_E11'))}
          </p>
        )}
      </div>

      <Button type="submit" fullWidth disabled={!online || busy || coolingDown} aria-busy={busy || undefined}>
        {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
        {t('signin.reset.send')}
      </Button>
    </form>
  );
}
