import { useEffect, useRef, useState } from 'react';
import { Info, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/Button';
import { useCooldown } from '../hooks/useCooldown';
import { useHeadingFocus } from '../hooks/useHeadingFocus';
import { errorKey, type ErrorId } from '../lib/errors';
import CodeInput, { CODE_LENGTH } from './CodeInput';
import { fieldErrorClass, headingClass, linkClass, subtitleClass, textButtonClass } from './styles';

/** A new code can be asked for 60 seconds after the last one was sent (E-21). */
export const RESEND_AFTER_MS = 60_000;

/** What the code step needs from its flow: Registration's step 2, or Forgot password's 04b. */
export interface CodeStepActions {
  verify: (code: string) => Promise<ErrorId | null>;
  resend: () => Promise<ErrorId | null>;
  backToEmail: () => void;
  report: (error: ErrorId, retry?: () => void) => void;
}

interface Props {
  email: string;
  /** When the last code was sent, or null if none was. */
  sentAt: number | null;
  online: boolean;
  actions: CodeStepActions;
  /**
   * 'recovery' is Forgot password's 04b (SIGN 3.6.2): neutral text that never
   * says whether the address has an account, and no "already registered" hint.
   */
  variant?: 'register' | 'recovery';
}

/** Screen 03b, and 04b: the 6-digit code from the email. */
export default function Step2Code({ email, sentAt, online, actions, variant = 'register' }: Props) {
  const recovery = variant === 'recovery';
  const { t } = useTranslation();
  const heading = useHeadingFocus();
  const codeInput = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [wrongCode, setWrongCode] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  // Digits typed while offline, sent once the device reconnects (E-00).
  const [waiting, setWaiting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const codeCooldown = useCooldown();
  const resendCooldown = useCooldown();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const left = sentAt === null ? 0 : sentAt + RESEND_AFTER_MS - now;
  const secondsLeft = Math.min(RESEND_AFTER_MS / 1000, Math.max(0, Math.ceil(left / 1000)));
  const canResend = secondsLeft === 0;
  // E-13 counts from the first code of this visit to the step, so a resend
  // doesn't hide it again (a clock that jumped back counts from now).
  const [hintAt] = useState(() => (sentAt === null ? 0 : Math.min(sentAt, Date.now()) + RESEND_AFTER_MS));
  const showHint = !recovery && now >= hintAt;

  const verify = async (digits: string) => {
    if (verifying || codeCooldown.coolingDown) return;
    if (!online) {
      setWaiting(true);
      return;
    }
    setWaiting(false);
    setWrongCode(false);
    setVerifying(true);
    const error = await actions.verify(digits);
    setVerifying(false);
    if (!error) return;
    if (error === 'E20') {
      setWrongCode(true);
      setCode('');
      codeInput.current?.focus();
      return;
    }
    if (error === 'E00') setWaiting(true);
    if (error === 'E03') codeCooldown.start();
    actions.report(error, () => void verify(digits));
  };

  // Back online: send the digits that were waiting.
  const onReconnect = useRef(() => {});
  onReconnect.current = () => {
    if (waiting && code.length === CODE_LENGTH) void verify(code);
  };
  useEffect(() => {
    if (online) onReconnect.current();
  }, [online]);

  const resend = async () => {
    if (resending || resendCooldown.coolingDown || !online || !canResend) return;
    setResending(true);
    const error = await actions.resend();
    setResending(false);
    if (!error) {
      setCode('');
      setWrongCode(false);
      setWaiting(false);
      return;
    }
    // E-21 restarted the countdown in place of the link.
    if (error === 'E21') return;
    if (error === 'E03') resendCooldown.start();
    actions.report(error, () => void resend());
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length === CODE_LENGTH) void verify(code);
      }}
    >
      <div className="flex flex-col items-center gap-2">
        <h1 ref={heading} tabIndex={-1} className={headingClass}>
          {t(recovery ? 'signin.reset.codeTitle' : 'register.step2.title')}
        </h1>
        {recovery ? (
          <p className={subtitleClass}>{t('signin.reset.codeSent')}</p>
        ) : (
          <p className={`${subtitleClass} flex flex-wrap items-center justify-center gap-1`}>
            <Info className="h-4 w-4 shrink-0 text-tzipur-sky" aria-hidden="true" />
            <span>{t('register.step2.sentTo')}</span>
            <strong dir="ltr" className="break-all">
              {email}
            </strong>
          </p>
        )}
        <p className="text-xs text-tzipur-muted">{t('register.step2.validFor')}</p>
      </div>

      <div>
        <CodeInput
          inputRef={codeInput}
          label={t('register.step2.code')}
          value={code}
          onChange={(digits) => {
            setCode(digits);
            if (wrongCode) setWrongCode(false);
          }}
          onComplete={(digits) => void verify(digits)}
          disabled={codeCooldown.coolingDown}
          verifying={verifying}
          invalid={wrongCode}
          describedBy={wrongCode ? 'reg-code-error' : undefined}
        />
        {wrongCode && (
          <p id="reg-code-error" role="alert" className={fieldErrorClass}>
            {t(errorKey('E20'))}
          </p>
        )}
      </div>

      {/* E-13, under the code boxes: after 60 seconds on this step, and it stays. */}
      <div aria-live="polite">
        {showHint && (
          <p className="rounded-2xl bg-tzipur-sand px-4 py-3 text-sm text-tzipur-brown">
            {t(errorKey('E13'))}{' '}
            <Link to="/login" state={{ email }} className={linkClass}>
              {t('register.step2.login')}
            </Link>
          </p>
        )}
      </div>

      <Button
        type="submit"
        fullWidth
        disabled={!online || verifying || codeCooldown.coolingDown || code.length < CODE_LENGTH}
        aria-busy={verifying || undefined}
      >
        {verifying && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
        {t('register.step2.submit')}
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {canResend ? (
          <button
            type="button"
            className={textButtonClass}
            disabled={!online || resending || resendCooldown.coolingDown}
            onClick={() => void resend()}
          >
            {t('register.step2.resend')}
          </button>
        ) : (
          <p role="timer" className="min-h-12 content-center px-2 text-sm text-tzipur-muted">
            {t(errorKey('E21'), { n: secondsLeft })}
          </p>
        )}
        <button type="button" className={textButtonClass} onClick={actions.backToEmail}>
          {t('register.step2.wrongEmail')}
        </button>
      </div>

    </form>
  );
}
