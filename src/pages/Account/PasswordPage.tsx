import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Button } from '../../components/Button';
import Page from '../../components/Page';
import { useAuth } from '../../hooks/useAuth';
import { useOnline } from '../../hooks/useOnline';
import { logOutAndReload } from '../../lib/account';
import { sessionLost } from '../../lib/apiCall';
import { useTurnstile } from '../../lib/turnstile';
import { signOutOthers } from '../Login/lib/signInFlow';
import NewPasswordField, { checkNewPassword } from '../Register/components/NewPasswordField';
import OfflineBanner from '../Register/components/OfflineBanner';
import { linkClass } from '../Register/components/styles';
import { useCooldown } from '../Register/hooks/useCooldown';
import { errorKey, type AnyErrorId } from '../Register/lib/errors';
import { notifyError, notifyInfo } from '../Register/lib/notify';
import PasswordInput from './components/PasswordInput';
import { changePassword } from './lib/accountFlow';
import { backToAccount } from './lib/navigation';

/** Errors shown under the new password field (ACC 3.2). */
const NEW_PASSWORD_ERRORS = new Set<AnyErrorId>(['E30', 'E31', 'E32', 'E33', 'E34', 'SIGN_E32']);

/** ACC 2.4 step 4: the other devices' sessions. A failure is SIGN E-33 on 08, whose retry tries this only. */
async function endOtherSessions() {
  if (await signOutOthers()) notifyInfo('account.password.changed');
  else notifyError('SIGN_E33', { retry: () => void endOtherSessions() });
}

/** Change password (12, ACC 3.2): the current password (2.2), then the new one (2.4). */
export default function PasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const online = useOnline();
  const { isLoggedIn, session } = useAuth();
  const { containerRef, getToken } = useTurnstile();
  const { coolingDown, start: startCooldown } = useCooldown();
  const currentInput = useRef<HTMLInputElement>(null);
  const nextInput = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [others, setOthers] = useState(true);
  const [currentError, setCurrentError] = useState(false);
  const [nextError, setNextError] = useState<AnyErrorId | null>(null);
  const [saving, setSaving] = useState(false);

  const email = session?.user.email;
  if (!isLoggedIn) return <Navigate to="/" replace />;
  if (!email) return <Navigate to="/account" replace />;

  const canSave = current !== '' && next !== '' && !saving && !coolingDown && online;

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!canSave) return;
    const problem = (await checkNewPassword(next, [email])) ?? (next === current ? 'SIGN_E32' : null);
    if (problem) {
      setNextError(problem);
      nextInput.current?.focus();
      return;
    }
    setSaving(true);
    const error = await changePassword(email, current, next, getToken);
    if (error === null) {
      if (others) await endOtherSessions();
      else notifyInfo('account.password.changed');
      backToAccount(navigate);
      return;
    }
    setSaving(false);
    if (error === 'switched') {
      void logOutAndReload();
      return;
    }
    if (error === 'ACC_E90') {
      setCurrentError(true);
      setCurrent('');
      currentInput.current?.focus();
      return;
    }
    if (NEW_PASSWORD_ERRORS.has(error)) {
      setNextError(error);
      nextInput.current?.focus();
      return;
    }
    if (error === 'E05') sessionLost();
    else if (error === 'E03') {
      startCooldown();
      notifyError('E03');
    } else if (error === 'E04' || error === 'E00') notifyError(error);
    else notifyError(error, { retry: () => void submit() });
  };

  return (
    <Page title={t('account.password.title')}>
      {!online && <OfflineBanner />}
      <form onSubmit={submit} noValidate className="flex flex-1 flex-col gap-4">
        <PasswordInput
          id="password-current"
          label={t('account.password.current')}
          value={current}
          onChange={(value) => {
            setCurrent(value);
            setCurrentError(false);
          }}
          error={currentError ? t(errorKey('ACC_E90')) : null}
          inputRef={currentInput}
          showLabel={t('account.password.showCurrent')}
        />
        <NewPasswordField
          id="password-new"
          label={t('account.password.new')}
          email={email}
          userInputs={[email]}
          value={next}
          onChange={(value) => {
            setNext(value);
            setNextError(null);
          }}
          error={nextError && t(errorKey(nextError))}
          inputRef={nextInput}
          showLabel={t('account.password.showNew')}
        />
        <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-tzipur-brown">
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0 accent-tzipur-sky"
            checked={others}
            onChange={(event) => setOthers(event.target.checked)}
          />
          <span>{t('account.password.signOutOthers')}</span>
        </label>
        <div ref={containerRef} className="flex justify-center" />
        <div className="mt-auto flex flex-col items-center gap-2 pt-4">
          <Button type="submit" fullWidth disabled={!canSave} aria-busy={saving || undefined}>
            {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
            {t('account.password.save')}
          </Button>
          <Link to="/reset-password" state={{ email }} className={`${linkClass} inline-flex min-h-12 items-center text-sm`}>
            {t('account.password.forgot')}
          </Link>
        </div>
      </form>
    </Page>
  );
}
