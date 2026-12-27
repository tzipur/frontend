import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Loader2 } from 'lucide-react';
import { Button } from '../../components/Button';
import Page from '../../components/Page';
import { useAuth } from '../../hooks/useAuth';
import { useOnline } from '../../hooks/useOnline';
import { sessionLost } from '../../lib/apiCall';
import { useTurnstile } from '../../lib/turnstile';
import CodeInput, { CODE_LENGTH } from '../Register/components/CodeInput';
import OfflineBanner from '../Register/components/OfflineBanner';
import ProgressSteps from '../Register/components/ProgressSteps';
import { RESEND_AFTER_MS } from '../Register/components/Step2Code';
import { fieldErrorClass, inputClass, labelClass, textButtonClass } from '../Register/components/styles';
import { useCooldown } from '../Register/hooks/useCooldown';
import { errorKey, type AnyErrorId } from '../Register/lib/errors';
import { notifyError, notifyInfo } from '../Register/lib/notify';
import { isValidEmail, normalizeEmail } from '../Register/lib/validation';
import { requestEmailChange, resendEmailCodes, verifyEmailCode } from './lib/accountFlow';
import { backToAccount } from './lib/navigation';

const STEPS = ['account.email.stepAddress', 'account.email.stepCodes'] as const;
const EMAIL_MAX = 254;

interface Pending {
  email: string;
  emailExists: boolean;
  /** When the last codes were sent. */
  sentAt: number;
  /** When E-94 shows: 60 seconds after the first codes of this visit to step 2. */
  hintAt: number;
}

type Which = 'current' | 'next';

/** Some failures are shown the same way on both steps (ACC 3.4). */
function useReport() {
  const cooldown = useCooldown();
  const report = (error: AnyErrorId, retry?: () => void) => {
    if (error === 'E05') return sessionLost();
    if (error === 'E03') cooldown.start();
    const retryable = error === 'E01' || error === 'E02';
    notifyError(error, retryable && retry ? { retry } : undefined);
  };
  return { report, coolingDown: cooldown.coolingDown };
}

/**
 * Change email (11, ACC 3.1, 2.3) with Supabase's Secure email change: a code
 * to the current address and one to the new, and the address changes only
 * when both are verified. Step 2 is its own history entry, so back returns to step 1.
 */
export default function EmailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const online = useOnline();
  const { isLoggedIn, session } = useAuth();
  const { containerRef, getToken } = useTurnstile();
  const [currentEmail] = useState(() => session?.user.email?.toLowerCase() ?? '');
  const [pending, setPending] = useState<Pending | null>(null);
  const onCodes = pending !== null && (location.state as { step?: string } | null)?.step === 'codes';

  if (!isLoggedIn) return <Navigate to="/" replace />;
  if (!currentEmail) return <Navigate to="/account" replace />;

  const toCodes = (email: string, emailExists: boolean) => {
    const now = Date.now();
    setPending({ email, emailExists, sentAt: now, hintAt: now + RESEND_AFTER_MS });
    navigate(location.pathname, { state: { step: 'codes' } });
  };

  return (
    <Page title={t('account.email.title')}>
      {!online && <OfflineBanner />}
      <ProgressSteps step={onCodes ? 2 : 1} steps={STEPS} labelKey="account.email.progress" />
      {onCodes ? (
        <CodesStep
          currentEmail={currentEmail}
          pending={pending}
          online={online}
          getToken={getToken}
          onResent={(emailExists) => setPending({ ...pending, emailExists, sentAt: Date.now() })}
          onTooSoon={() => setPending({ ...pending, sentAt: Date.now() })}
          onDone={() => {
            notifyInfo('account.email.changed');
            backToAccount(navigate, 2);
          }}
          onChangeAddress={() => navigate(-1)}
        />
      ) : (
        <AddressStep currentEmail={currentEmail} initial={pending?.email ?? ''} online={online} onSent={toCodes} />
      )}
      <div ref={containerRef} className="flex justify-center" />
    </Page>
  );
}

interface AddressProps {
  currentEmail: string;
  initial: string;
  online: boolean;
  onSent: (email: string, emailExists: boolean) => void;
}

/** Step 1 (not drawn): the new address. */
function AddressStep({ currentEmail, initial, online, onSent }: AddressProps) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [address, setAddress] = useState(initial);
  const [error, setError] = useState<'E10' | 'ACC_E93' | null>(null);
  const [sending, setSending] = useState(false);
  const { report, coolingDown } = useReport();

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (sending || coolingDown || !online) return;
    const email = normalizeEmail(address);
    const invalid = email.length > EMAIL_MAX || !isValidEmail(email) ? 'E10' : email === currentEmail ? 'ACC_E93' : null;
    if (invalid) {
      setError(invalid);
      input.current?.focus();
      return;
    }
    setSending(true);
    const result = await requestEmailChange(email);
    setSending(false);
    if (result.ok) return onSent(email, result.emailExists);
    if (result.error === 'E10') {
      setError('E10');
      input.current?.focus();
      return;
    }
    report(result.error, () => void submit());
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-1 flex-col gap-4">
      <p className="text-sm text-tzipur-brown/80">
        {t('account.email.current')}{' '}
        <bdi dir="ltr" className="font-bold text-tzipur-brown">{currentEmail}</bdi>
      </p>
      <div>
        <label htmlFor="email-new" className={labelClass}>{t('account.email.new')}</label>
        <input
          ref={input}
          id="email-new"
          type="email"
          autoComplete="email"
          dir="ltr"
          maxLength={EMAIL_MAX}
          value={address}
          onChange={(event) => {
            setAddress(event.target.value);
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'email-new-error' : undefined}
          className={`${inputClass} text-start`}
        />
        {error && (
          <p id="email-new-error" role="alert" className={fieldErrorClass}>{t(errorKey(error))}</p>
        )}
      </div>
      <div className="mt-auto flex flex-col gap-2 pt-4">
        <Button type="submit" fullWidth disabled={address.trim() === '' || sending || coolingDown || !online} aria-busy={sending || undefined}>
          {sending && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
          {t('account.email.send')}
        </Button>
        <p className="text-center text-xs text-tzipur-muted">{t('account.email.sendNote')}</p>
      </div>
    </form>
  );
}

interface CodesProps {
  currentEmail: string;
  pending: Pending;
  online: boolean;
  getToken: () => Promise<string | undefined>;
  onResent: (emailExists: boolean) => void;
  onTooSoon: () => void;
  onDone: () => void;
  onChangeAddress: () => void;
}

/** Step 2 (drawn): a code from each address. */
function CodesStep({ currentEmail, pending, online, getToken, onResent, onTooSoon, onDone, onChangeAddress }: CodesProps) {
  const { t } = useTranslation();
  const currentInput = useRef<HTMLInputElement>(null);
  const nextInput = useRef<HTMLInputElement>(null);
  const [codes, setCodes] = useState<Record<Which, string>>({ current: '', next: '' });
  const [wrong, setWrong] = useState<Which | null>(null);
  const [currentVerified, setCurrentVerified] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const codeReport = useReport();
  const resendReport = useReport();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const secondsLeft = Math.min(RESEND_AFTER_MS / 1000, Math.max(0, Math.ceil((pending.sentAt + RESEND_AFTER_MS - now) / 1000)));
  const complete = codes.current.length === CODE_LENGTH && codes.next.length === CODE_LENGTH;
  const canConfirm = complete && online && !verifying && !codeReport.coolingDown;

  const refused = (which: Which) => {
    setWrong(which);
    setCodes((typed) => ({ ...typed, [which]: '' }));
    (which === 'current' ? currentInput : nextInput).current?.focus();
  };

  const confirm = async () => {
    if (!canConfirm) return;
    setWrong(null);
    setVerifying(true);
    if (!currentVerified) {
      const error = await verifyEmailCode(currentEmail, codes.current);
      if (error) {
        setVerifying(false);
        if (error === 'E20') return refused('current');
        return codeReport.report(error, () => void confirm());
      }
      setCurrentVerified(true);
    }
    const error = await verifyEmailCode(pending.email, codes.next, { last: true });
    setVerifying(false);
    if (!error) return onDone();
    if (error === 'E20') return refused('next');
    codeReport.report(error, () => void confirm());
  };

  const resend = async () => {
    if (resending || resendReport.coolingDown || !online || secondsLeft > 0) return;
    setResending(true);
    const result = await resendEmailCodes(pending.email, pending.emailExists, getToken);
    setResending(false);
    if (result.ok) {
      setCodes({ current: '', next: '' });
      setCurrentVerified(false);
      setWrong(null);
      onResent(result.emailExists);
      return;
    }
    if (result.error === 'E21') return onTooSoon();
    resendReport.report(result.error, () => void resend());
  };

  const field = (which: Which, email: string, inputRef: typeof currentInput) => {
    const label = t(which === 'current' ? 'account.email.currentCode' : 'account.email.newCode');
    const verified = which === 'current' && currentVerified;
    const errorId = `email-code-${which}-error`;
    return (
      <div>
        <div aria-hidden="true" className="mb-1 flex items-center justify-between gap-2">
          <span className="flex flex-col">
            <span className="text-sm font-bold text-tzipur-brown">{label}</span>
            <bdi dir="ltr" className="text-start text-xs text-tzipur-muted">{email}</bdi>
          </span>
          {verified && (
            <span className="flex items-center gap-1 text-sm font-bold text-tzipur-ok">
              <Check className="h-4 w-4" />
              {t('account.email.verified')}
            </span>
          )}
        </div>
        <CodeInput
          inputRef={inputRef}
          label={`${label} ${email}`}
          value={codes[which]}
          onChange={(digits) => {
            setCodes((typed) => ({ ...typed, [which]: digits }));
            if (wrong === which) setWrong(null);
          }}
          onComplete={() => {
            if (which === 'current' && codes.next.length < CODE_LENGTH) nextInput.current?.focus();
          }}
          disabled={verified || codeReport.coolingDown}
          verifying={verifying}
          invalid={wrong === which}
          describedBy={wrong === which ? errorId : undefined}
        />
        {wrong === which && (
          <p id={errorId} role="alert" className={fieldErrorClass}>{t(errorKey('E20'))}</p>
        )}
      </div>
    );
  };

  return (
    <form
      noValidate
      className="flex flex-1 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void confirm();
      }}
    >
      <p className="text-center text-sm text-tzipur-brown/80">{t('account.email.codesSent')}</p>
      {field('current', currentEmail, currentInput)}
      {field('next', pending.email, nextInput)}
      <p aria-live="polite" className="sr-only">{currentVerified ? t('account.email.codeVerified') : ''}</p>

      <div aria-live="polite">
        {now >= pending.hintAt && (
          <p className="rounded-2xl bg-tzipur-sand px-4 py-3 text-sm text-tzipur-brown">{t(errorKey('ACC_E94'))}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {secondsLeft === 0 ? (
          <button
            type="button"
            className={textButtonClass}
            disabled={!online || resending || resendReport.coolingDown}
            onClick={() => void resend()}
          >
            {t('account.email.resend')}
          </button>
        ) : (
          <p role="timer" className="min-h-12 content-center px-2 text-sm text-tzipur-muted">
            {t(errorKey('E21'), { n: secondsLeft })}
          </p>
        )}
        <button type="button" className={textButtonClass} onClick={onChangeAddress}>
          {t('account.email.changeAddress')}
        </button>
      </div>

      <div className="mt-auto flex flex-col gap-2 pt-4">
        <Button type="submit" fullWidth disabled={!canConfirm} aria-busy={verifying || undefined}>
          {verifying && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
          {t('account.email.confirm')}
        </Button>
        <p className="text-center text-xs text-tzipur-muted">{t('account.email.confirmNote')}</p>
      </div>
    </form>
  );
}
