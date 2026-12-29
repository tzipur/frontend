import { useRef, useState } from 'react';
import { Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useOnline } from '../../hooks/useOnline';
import { useWakeServer } from '../../hooks/useWakeServer';
import { useTurnstile } from '../../lib/turnstile';
import OfflineBanner from '../Register/components/OfflineBanner';
import { fieldErrorClass, headingClass, inputClass, labelClass, linkClass } from '../Register/components/styles';
import { useCooldown } from '../Register/hooks/useCooldown';
import { useHeadingFocus } from '../Register/hooks/useHeadingFocus';
import { errorKey, type AnyErrorId } from '../Register/lib/errors';
import { notifyError, notifyWelcome } from '../Register/lib/notify';
import { isValidEmail, normalizeEmail } from '../Register/lib/validation';
import { finishSignIn, signIn } from './lib/signInFlow';
import { supabase } from '../../lib/supabase';
import { guestToken } from '../../lib/guestToken';
import { adminIdleExpired, adminTarget, isAdminSession } from '../../lib/admin';

/** Toasts that come with a נסו שוב button. */
const RETRYABLE = new Set<AnyErrorId>(['E01', 'E02']);

interface FieldErrors {
  email?: boolean;
  password?: boolean;
}

/** The email passed in router state from REG's E-13 hint or from Forgot password; never from the URL. */
const emailFromState = (state: unknown) => {
  const email = (state as { email?: unknown } | null)?.email;
  return typeof email === 'string' ? email : '';
};

/** Login (02, SIGN 3.4): email and password. */
export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { isLoggedIn, session, checkAccount } = useAuth();
  // A registered parent already signed in goes to the main page (SIGN 3.4 access).
  const [signedInAtOpen] = useState(isLoggedIn);
  // A staff account already signed in goes to the admin pages (ADM 2.1), unless it was
  // left 30 minutes (ADM 2.3): then the app's frame signs it out and Login asks again.
  const [adminAtOpen] = useState(() => isAdminSession(session) && !adminIdleExpired(session));
  const next = new URLSearchParams(location.search).get('next');
  const online = useOnline();
  // Signing in ends with a backend call (SIGN 2.2 step 5).
  useWakeServer();
  const { containerRef, getToken } = useTurnstile();
  const heading = useHeadingFocus();
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(() => emailFromState(location.state));
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const { coolingDown, start: startCooldown } = useCooldown();

  const report = (error: AnyErrorId, retry: () => void) => {
    if (error === 'E03') startCooldown();
    notifyError(error, { retry: RETRYABLE.has(error) ? retry : undefined });
  };

  /** SIGN 2.2 steps 5–8, once Supabase accepted the password. */
  const finish = async () => {
    const outcome = await finishSignIn();
    if (outcome.kind === 'unregistered') {
      navigate('/register', { replace: true });
      return;
    }
    if (outcome.kind === 'failed') {
      // Signed in, but the account check didn't answer. נסו שוב asks again; so does the next app open (2.1).
      setBusy(false);
      report(outcome.error, () => {
        setBusy(true);
        void finish();
      });
      return;
    }
    navigate('/', { replace: true });
    notifyWelcome(outcome.movedStoryId, 'signin.toast.login');
    if (outcome.moveError) notifyError(outcome.moveError);
  };

  const submit = async () => {
    if (busy || coolingDown || !online) return;
    const invalid: FieldErrors = { email: !isValidEmail(email), password: password === '' };
    if (invalid.email || invalid.password) {
      setErrors(invalid);
      (invalid.email ? emailInput : passwordInput).current?.focus();
      return;
    }
    setErrors({});
    setFailed(false);
    setBusy(true);
    const error = await signIn(normalizeEmail(email), password, getToken);
    if (!error) {
      // SIGN 2.2: a staff account skips steps 4-8 and opens next when it is an
      // admin page, otherwise /admin (ADM 2.1). Its family, if it has one, is
      // checked as on an app open (2.1), so the main page link opens it (ADM-LCK2).
      // The check runs once the admin page is open: on this page a missing family
      // would send it to Register at once.
      const { data } = await supabase.auth.getSession();
      if (isAdminSession(data.session)) {
        guestToken.drop();
        navigate(adminTarget(next), { replace: true });
        void checkAccount();
        return;
      }
      await finish();
      return;
    }
    setBusy(false);
    if (error === 'SIGN_E10') {
      setFailed(true);
      setPassword('');
      passwordInput.current?.focus();
      return;
    }
    report(error, () => void submit());
  };

  if (adminAtOpen) return <Navigate to={adminTarget(next)} replace />;
  if (signedInAtOpen) return <Navigate to="/" replace />;

  const emailError = errors.email ? 'login-email-error' : undefined;
  const passwordError = errors.password ? 'login-password-error' : undefined;

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6 sm:py-6" dir="rtl">
      <form
        noValidate
        className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {!online && <OfflineBanner />}
        <h1 ref={heading} tabIndex={-1} className={headingClass}>
          {t('signin.login.title')}
        </h1>

        <div>
          <label htmlFor="login-email" className={labelClass}>
            {t('signin.login.email')}
          </label>
          <input
            ref={emailInput}
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="off"
            spellCheck={false}
            dir="ltr"
            className={inputClass}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (errors.email) setErrors({ ...errors, email: false });
            }}
            aria-invalid={errors.email || undefined}
            aria-describedby={emailError}
          />
          {errors.email && (
            <p id="login-email-error" role="alert" className={fieldErrorClass}>
              {t(errorKey('SIGN_E11'))}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="login-password" className={labelClass}>
            {t('signin.login.password')}
          </label>
          <div className="relative">
            <input
              ref={passwordInput}
              id="login-password"
              name="password"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              autoCapitalize="off"
              spellCheck={false}
              dir="ltr"
              className={`${inputClass} pe-14`}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (errors.password) setErrors({ ...errors, password: false });
              }}
              aria-invalid={errors.password || undefined}
              aria-describedby={passwordError}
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
          {errors.password && (
            <p id="login-password-error" role="alert" className={fieldErrorClass}>
              {t(errorKey('SIGN_E12'))}
            </p>
          )}
          <Link
            to="/reset-password"
            state={{ email }}
            className={`${linkClass} mt-2 inline-flex min-h-12 items-center text-sm`}
          >
            {t('signin.login.forgot')}
          </Link>
        </div>

        <div aria-live="polite">
          {failed && (
            <p role="alert" className="rounded-2xl bg-tzipur-error-bg px-4 py-3 text-center text-sm text-tzipur-error">
              {t(errorKey('SIGN_E10'))}
            </p>
          )}
        </div>

        <Button type="submit" fullWidth disabled={!online || busy || coolingDown} aria-busy={busy || undefined}>
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
          {t('signin.login.submit')}
        </Button>

        <p className="flex items-center justify-center gap-1.5 text-xs text-tzipur-muted">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {t('signin.turnstile')}
        </p>
        {/* Turnstile shows a challenge here only when Cloudflare asks for one. */}
        <div ref={containerRef} className="flex justify-center" />

        <div className="mt-auto flex flex-col items-center gap-1 pt-4 text-sm text-tzipur-brown">
          <p>
            {t('signin.login.noAccount')}{' '}
            <Link to="/register" className={linkClass}>
              {t('signin.login.register')}
            </Link>
          </p>
        </div>
      </form>
    </div>
  );
}
