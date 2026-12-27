import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2, Trash2 } from 'lucide-react';
import { useFamilyChildren, useLibraryStories } from '../../api';
import { Button } from '../../components/Button';
import Page from '../../components/Page';
import { useAuth } from '../../hooks/useAuth';
import { useOnline } from '../../hooks/useOnline';
import { leaveDeletedAccount, logOutAndReload } from '../../lib/account';
import { sessionLost } from '../../lib/apiCall';
import { useTurnstile } from '../../lib/turnstile';
import OfflineBanner from '../Register/components/OfflineBanner';
import { useCooldown } from '../Register/hooks/useCooldown';
import { errorKey } from '../Register/lib/errors';
import { notifyError } from '../Register/lib/notify';
import PasswordInput, { HiddenUsername } from './components/PasswordInput';
import { deleteAccount } from './lib/accountFlow';
import { backToAccount } from './lib/navigation';

/**
 * Delete account (13a, ACC 3.3): what goes, the password again (2.2), and a
 * box to tick. Then DELETE /users/me (4.3) and a fresh Landing (2.6).
 */
export default function DeletePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const online = useOnline();
  const { isLoggedIn, session, userId } = useAuth();
  const { containerRef, getToken } = useTurnstile();
  const { coolingDown, start: startCooldown } = useCooldown();
  const library = useLibraryStories(isLoggedIn ? userId : null);
  const family = useFamilyChildren(isLoggedIn);
  const passwordInput = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [passwordError, setPasswordError] = useState<'ACC_E90' | 'ACC_E92' | null>(null);
  const [deleting, setDeleting] = useState(false);

  const email = session?.user.email;
  if (!isLoggedIn) return <Navigate to="/" replace />;
  if (!email) return <Navigate to="/account" replace />;

  const stories = library.data ? library.data.stories.length + library.data.ready.length : null;
  const children = family.data ? family.data.children.length : null;
  const canDelete = password !== '' && understood && !deleting && !coolingDown && online;

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!canDelete) return;
    setPasswordError(null);
    setDeleting(true);
    const error = await deleteAccount(email, password, getToken);
    if (error === null) {
      // The spinner stays until the page reloads.
      leaveDeletedAccount();
      return;
    }
    if (error === 'switched') {
      void logOutAndReload();
      return;
    }
    setDeleting(false);
    switch (error) {
      case 'ACC_E90':
      case 'ACC_E92':
        setPasswordError(error);
        setPassword('');
        passwordInput.current?.focus();
        return;
      case 'E05':
        sessionLost();
        return;
      case 'E03':
        startCooldown();
        notifyError('E03');
        return;
      case 'E04':
      case 'E00':
        notifyError(error);
        return;
      default:
        notifyError(error, { retry: () => void submit() });
    }
  };

  const lines = [
    stories === null ? t('account.deleteAccount.stories') : t('account.deleteAccount.storiesCount', { count: stories }),
    children === 0
      ? t('account.deleteAccount.noChildren')
      : children === null
        ? t('account.deleteAccount.children')
        : t('account.deleteAccount.childrenCount', { count: children }),
    t('account.deleteAccount.email'),
  ];

  return (
    <Page title={t('account.deleteAccount.title')}>
      {!online && <OfflineBanner />}
      <div className="flex flex-col items-center gap-3 pt-2">
        <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-tzipur-error-bg text-tzipur-error">
          <Trash2 className="h-7 w-7" strokeWidth={1.8} />
        </span>
        <h2 className="text-xl font-bold text-tzipur-brown">{t('account.deleteAccount.heading')}</h2>
      </div>
      <ul className="flex flex-col gap-2 text-sm text-tzipur-brown">
        {lines.map((line) => (
          <li key={line} className="flex items-start gap-2">
            <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-tzipur-error" />
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <form onSubmit={submit} noValidate className="flex flex-1 flex-col gap-4">
        <HiddenUsername email={email} />
        <PasswordInput
          id="delete-password"
          label={t('account.deleteAccount.password')}
          value={password}
          onChange={(value) => {
            setPassword(value);
            if (passwordError) setPasswordError(null);
          }}
          error={passwordError && t(errorKey(passwordError))}
          inputRef={passwordInput}
          showable={false}
        />
        <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-tzipur-brown">
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0 accent-tzipur-sky"
            checked={understood}
            onChange={(event) => setUnderstood(event.target.checked)}
          />
          <span>{t('account.deleteAccount.understand')}</span>
        </label>
        <div ref={containerRef} className="flex justify-center" />
        <div className="mt-auto flex flex-col gap-2 pt-4">
          <Button type="submit" variant="destructive" fullWidth disabled={!canDelete} aria-busy={deleting || undefined}>
            {deleting && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
            {t('account.deleteAccount.submit')}
          </Button>
          <Button type="button" variant="ghost" fullWidth onClick={() => backToAccount(navigate)}>
            {t('account.cancel')}
          </Button>
        </div>
      </form>
    </Page>
  );
}
