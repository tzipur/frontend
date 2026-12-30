import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Copy, Loader2, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { sessionLost } from '../../lib/apiCall';
import { logOutAndReload } from '../../lib/account';
import { adminTarget, hasFreshCode } from '../../lib/admin';
import { useAuth } from '../../contexts/AuthContext';
import { useCooldown } from '../Register/hooks/useCooldown';
import { useOnline } from '../../hooks/useOnline';
import CodeInput, { CODE_LENGTH } from '../Register/components/CodeInput';
import { call, commonError, hasCode, hasStatus, isSessionLost, type Problem } from '../Register/lib/authFlow';
import { errorKey, reportError, type AnyErrorId } from '../Register/lib/errors';
import { notifyError } from '../Register/lib/notify';
import { ActionButton } from './components/ui';

const FRIENDLY_NAME = 'Tzipur admin';
/** How long the copy button says "copied". */
const COPIED_MS = 2000;

/** Wrong, expired or reused codes (ADM E-95), as opposed to a failure of the check itself. */
const WRONG_CODES = new Set(['mfa_verification_failed', 'mfa_verification_rejected', 'mfa_challenge_expired', 'mfa_factor_not_found']);
const isWrongCode = (problem: Problem) =>
  problem.kind === 'api' &&
  ((problem.code !== undefined && WRONG_CODES.has(problem.code)) || problem.status === 400 || problem.status === 422);

/** Supabase returns the QR code as SVG markup; an <img> needs it as a data address. */
const qrSource = (qr: string) => (qr.startsWith('data:') ? qr : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr)}`);

type Setup =
  | { step: 'loading' }
  | { step: 'code'; factorId: string }
  | { step: 'enrol'; factorId: string; qr: string; secret: string }
  | { step: 'enrolFailed' };

/**
 * Finds the verified factor, or sets up a new one (ADM 2.3). 'lost' when the
 * session is gone; null when the page no longer wants the answer.
 */
async function findOrEnrol(isLive: () => boolean): Promise<Setup | 'lost' | null> {
  const listed = await call(() => supabase.auth.mfa.listFactors());
  if (!isLive()) return null;
  if (!listed.ok) return isSessionLost(listed.problem) ? 'lost' : { step: 'enrolFailed' };
  const verified = listed.data?.totp[0];
  if (verified) return { step: 'code', factorId: verified.id };
  // A setup left half done blocks a new one under the same name.
  for (const factor of listed.data?.all ?? []) {
    if (factor.factor_type !== 'totp' || factor.status === 'verified') continue;
    const removed = await call(() => supabase.auth.mfa.unenroll({ factorId: factor.id }));
    if (!isLive()) return null;
    if (!removed.ok) return isSessionLost(removed.problem) ? 'lost' : { step: 'enrolFailed' };
  }
  const enrolled = await call(() => supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: FRIENDLY_NAME }));
  if (!isLive()) return null;
  if (!enrolled.ok) return isSessionLost(enrolled.problem) ? 'lost' : { step: 'enrolFailed' };
  if (!enrolled.data) return { step: 'enrolFailed' };
  return { step: 'enrol', factorId: enrolled.data.id, qr: enrolled.data.totp.qr_code, secret: enrolled.data.totp.secret };
}

/**
 * The authenticator code (37, ADM 2.3): every admin session needs a code no
 * older than 12 hours. A first sign-in sets up the authenticator app first.
 */
export default function MfaPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useAuth();
  const online = useOnline();
  const { coolingDown, start: startCooldown } = useCooldown();
  const [setup, setSetup] = useState<Setup>({ step: 'loading' });
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  /** Counts setup attempts: נסו שוב after E-96 starts again. */
  const [attempt, setAttempt] = useState(0);

  const next = new URLSearchParams(location.search).get('next');
  const target = adminTarget(next) === '/admin' ? '/admin/users' : adminTarget(next);
  const [freshAtOpen] = useState(() => hasFreshCode(session));

  /** Toasts a failure, or ends a lost session (REG E-05). */
  const report = useCallback(
    (problem: Problem, fallback: AnyErrorId, retry?: () => void) => {
      if (isSessionLost(problem)) {
        sessionLost();
        return;
      }
      const common = commonError(problem);
      if (common === 'E03') startCooldown();
      const id = common ?? fallback;
      if (!common) reportError(id, problem.kind === 'api' ? problem.status : undefined);
      notifyError(id, { retry: id === 'E01' || id === 'ADM_E99' ? retry : undefined });
    },
    [startCooldown],
  );

  useEffect(() => {
    if (freshAtOpen) return;
    // The page closed, or נסו שוב started again: this answer is stale.
    let live = true;
    void findOrEnrol(() => live).then((found) => {
      if (!live || found === null) return;
      if (found === 'lost') sessionLost();
      else setSetup(found);
    });
    return () => {
      live = false;
    };
  }, [freshAtOpen, attempt]);

  // The code step is on screen: the cursor waits in the first box, so the
  // admin types the code without clicking it first.
  const codeShown = setup.step === 'code' || setup.step === 'enrol';
  useEffect(() => {
    if (codeShown) inputRef.current?.focus();
  }, [codeShown]);

  const clear = () => {
    setCode('');
    inputRef.current?.focus();
  };

  const submit = async (digits = code) => {
    if (setup.step !== 'code' && setup.step !== 'enrol') return;
    if (verifying || coolingDown || !online || digits.length !== CODE_LENGTH) return;
    const { factorId } = setup;
    setVerifying(true);
    setWrong(false);
    const challenge = await call(() => supabase.auth.mfa.challenge({ factorId }));
    if (!challenge.ok || !challenge.data) {
      setVerifying(false);
      if (!challenge.ok) report(challenge.problem, 'ADM_E99', () => void submit(digits));
      return;
    }
    const challengeId = challenge.data.id;
    const verified = await call(() => supabase.auth.mfa.verify({ factorId, challengeId, code: digits }));
    setVerifying(false);
    if (verified.ok) {
      navigate(target, { replace: true });
      return;
    }
    if (hasStatus(verified.problem, 429) || hasCode(verified.problem, 'over_request_rate_limit')) {
      startCooldown();
      notifyError('E03');
      clear();
      return;
    }
    if (isWrongCode(verified.problem)) {
      setWrong(true);
      clear();
      return;
    }
    report(verified.problem, 'ADM_E99', () => void submit(digits));
  };

  const copySecret = async (secret: string) => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      // The secret stays on screen to copy by hand.
    }
  };

  const signOut = () => {
    if (signingOut) return;
    setSigningOut(true);
    void logOutAndReload('/login');
  };

  if (freshAtOpen) return <Navigate to={target} replace />;

  const email = session?.user.email ?? '';
  const ready = setup.step === 'code' || setup.step === 'enrol';
  const blocked = !online || coolingDown;

  return (
    <section
      aria-labelledby="admin-mfa-title"
      className="flex w-[340px] flex-col gap-3 rounded-2xl border border-tzipur-border bg-tzipur-surface p-5 text-center shadow-sm"
    >
      <ShieldCheck aria-hidden="true" className="mx-auto h-9 w-9 text-tzipur-sky" />
      <h1 id="admin-mfa-title" className="text-lg font-bold text-tzipur-brown">
        {t('admin.mfa.title')}
      </h1>

      {setup.step === 'loading' && (
        <p role="status" className="flex items-center justify-center gap-2 text-[13px] text-tzipur-muted">
          <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-tzipur-sky" />
          {t('admin.mfa.loading')}
        </p>
      )}

      {setup.step === 'enrolFailed' && (
        <div role="alert" className="flex flex-col items-center gap-2">
          <p className="text-[13px] text-tzipur-error">{t(errorKey('ADM_E96'))}</p>
          <ActionButton
            variant="secondary"
            disabled={!online}
            onClick={() => {
              setSetup({ step: 'loading' });
              setAttempt((count) => count + 1);
            }}
          >
            {t('admin.mfa.retry')}
          </ActionButton>
        </div>
      )}

      {setup.step === 'enrol' && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-[13px] text-tzipur-brown">{t('admin.mfa.setupLine')}</p>
          <img src={qrSource(setup.qr)} alt={t('admin.mfa.qrAlt')} width={160} height={160} className="rounded-lg bg-white p-1" />
          <p className="text-[12px] text-tzipur-muted">{t('admin.mfa.secretLabel')}</p>
          <div className="flex items-center gap-1.5">
            <code dir="ltr" className="select-all break-all rounded bg-tzipur-sand px-2 py-1 text-[12px]">
              {setup.secret}
            </code>
            <ActionButton
              variant="secondary"
              aria-label={copied ? t('admin.mfa.copied') : t('admin.mfa.copy')}
              icon={copied ? <Check aria-hidden="true" className="h-[15px] w-[15px]" /> : <Copy aria-hidden="true" className="h-[15px] w-[15px]" />}
              onClick={() => void copySecret(setup.secret)}
            />
          </div>
          <span aria-live="polite" className="sr-only">
            {copied ? t('admin.mfa.copied') : ''}
          </span>
        </div>
      )}

      {ready && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {setup.step === 'code' && <p className="text-[13px] text-tzipur-brown">{t('admin.mfa.enterCode')}</p>}
          <CodeInput
            value={code}
            onChange={(digits) => {
              setCode(digits);
              if (wrong) setWrong(false);
            }}
            onComplete={(digits) => void submit(digits)}
            label={t('admin.mfa.codeLabel')}
            inputRef={inputRef}
            disabled={blocked}
            verifying={verifying}
            invalid={wrong}
            describedBy={wrong ? 'admin-mfa-error' : undefined}
          />
          <p id="admin-mfa-error" aria-live="polite" className="min-h-[1.25rem] text-[12.5px] text-tzipur-error">
            {wrong ? t(errorKey('ADM_E95')) : ''}
          </p>
          <button
            type="submit"
            disabled={blocked || code.length !== CODE_LENGTH}
            aria-busy={verifying || undefined}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-tzipur-sky text-[14px] font-bold text-white transition hover:bg-tzipur-sky-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {verifying && <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />}
            {t('admin.mfa.submit')}
          </button>
        </form>
      )}

      <p className="text-[12px] text-tzipur-muted">
        {t('admin.signedInAs')}
        <bdi dir="ltr">{email}</bdi>
        {' · '}
        <button
          type="button"
          onClick={signOut}
          disabled={signingOut}
          className="font-bold text-tzipur-sky underline-offset-2 hover:underline disabled:opacity-50"
        >
          {t('admin.signOut')}
        </button>
      </p>
    </section>
  );
}
