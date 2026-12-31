import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Toaster } from 'react-hot-toast';
import { AlertTriangle, ChartColumn, Gauge, House, Loader2, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useOnline } from '../../hooks/useOnline';
import { useAdminIdleSignOut } from '../../hooks/useAdminIdleSignOut';
import { logOutAndReload, signOutOnDevice } from '../../lib/account';
import { sessionLost } from '../../lib/apiCall';
import { adminIdleExpired, hasFreshCode, isAdminSession, loginFor, mfaFor } from '../../lib/admin';
import NotFoundPage from '../../components/NotFoundPage';
import LanguagePicker from '../../components/LanguagePicker';
import OfflineBanner from '../Register/components/OfflineBanner';
import { useCooldown } from '../Register/hooks/useCooldown';
import { notifyError } from '../Register/lib/notify';
import type { AnyErrorId } from '../Register/lib/errors';
import type { AdminFailure } from '../../api/admin';
import { AdminShellContext, type FailureOptions } from './lib/shell';

/** Toasts that come with a נסו שוב button (ADM 3.5). */
const RETRYABLE = new Set<AnyErrorId>(['E01', 'E02', 'ADM_E99']);


/** Asks search engines to leave the admin pages out (ADM 3.5); vercel.json sends X-Robots-Tag as well. */
function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
}

/**
 * The admin pages' frame (ADM 2.1, 3.5): desktop, outside the phone shell, in
 * the language chosen on the device (right to left in Hebrew). It sends a visitor without a session to Login, shows a parent
 * the not-found page, asks a staff account without a fresh code for one (37),
 * and gives the pages the top bar, the toasts and the failure handling.
 */
export default function AdminLayout() {
  const { t, i18n } = useTranslation();
  const { session, isInitializing, isLoggedIn, needsRegistration, checkAccount } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const online = useOnline();
  const { coolingDown, start: startCooldown } = useCooldown();
  const [notAdmin, setNotAdmin] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [opening, setOpening] = useState(false);
  const here = location.pathname + location.search;
  const onMfa = location.pathname === '/admin/mfa';
  const admin = isAdminSession(session);

  useNoIndex();
  useAdminIdleSignOut(here, !isInitializing && admin && !notAdmin);

  // ADM-LCK2: a staff account's family check (SIGN 2.1), once this frame is on
  // screen after Login. Run from Login, a missing family could open Register
  // before the admin page did. An app open has run it already, unless it failed.
  const checked = useRef(false);
  useEffect(() => {
    if (checked.current || isInitializing || !admin || isLoggedIn || needsRegistration) return;
    checked.current = true;
    void checkAccount();
  }, [isInitializing, admin, isLoggedIn, needsRegistration, checkAccount]);

  // A lost session (REG E-05): end it on this device and open Login, back here after.
  useEffect(() => {
    const handleAuthError = () => {
      void signOutOnDevice({ forgetAccount: true, lost: true });
      navigate(loginFor(here), { replace: true });
    };
    window.addEventListener('auth_error', handleAuthError);
    return () => window.removeEventListener('auth_error', handleAuthError);
  }, [navigate, here]);

  const fail = useCallback(
    (failure: AdminFailure, { retry }: FailureOptions = {}) => {
      if (failure.kind === 'mfa') {
        navigate(mfaFor(here));
        return;
      }
      if (failure.kind === 'lost') {
        sessionLost();
        return;
      }
      if (failure.kind === 'not_admin') {
        setNotAdmin(true);
        return;
      }
      if (failure.id === 'E03') startCooldown();
      notifyError(failure.id, { retry: RETRYABLE.has(failure.id) ? retry : undefined });
      // E-97: the parent is gone; back to the users list (ADM 3.3).
      if (failure.id === 'ADM_E97') navigate('/admin/users', { replace: true });
    },
    [navigate, here, startCooldown],
  );

  const email = session?.user.email ?? '';
  const shell = useMemo(() => ({ email, canCall: online && !coolingDown, fail }), [email, online, coolingDown, fail]);

  // 30 minutes away (ADM 2.3): nothing shows while the idle sign-out ends the session.
  if (isInitializing || (admin && adminIdleExpired(session))) {
    return (
      <div className="flex min-h-[100dvh] bg-tzipur-cream">
        <Loader2 aria-hidden="true" className="m-auto h-8 w-8 animate-spin text-tzipur-sky" />
      </div>
    );
  }
  if (!session || session.user.is_anonymous) return <Navigate to={loginFor(here)} replace />;
  if (!admin || notAdmin) return <NotFoundPage />;
  if (!onMfa && !hasFreshCode(session)) return <Navigate to={mfaFor(here)} replace />;

  const signOut = () => {
    if (signingOut) return;
    setSigningOut(true);
    void logOutAndReload('/login');
  };

  /**
   * ADM-LCK2: the main page opens the app as this account. Until the family
   * check above has answered, e.g. when the server was still waking up, it runs
   * again now; if it fails, the error shows here instead of Landing.
   */
  const openApp = async () => {
    if (opening) return;
    if (isLoggedIn || needsRegistration) {
      navigate('/');
      return;
    }
    setOpening(true);
    const me = await checkAccount();
    setOpening(false);
    if (me.kind !== 'failed') {
      navigate('/');
      return;
    }
    // E-05 ended the session on this device; the frame then opens Login.
    if (me.error === 'E05') return;
    if (me.error === 'E03') startCooldown();
    notifyError(me.error, { retry: RETRYABLE.has(me.error) ? () => void openApp() : undefined });
  };

  const toaster = <Toaster position="top-center" toastOptions={{ className: 'font-sans font-medium' }} />;
  const page = (
    <Suspense fallback={<Loader2 aria-hidden="true" className="m-auto h-8 w-8 animate-spin text-tzipur-sky" />}>
      <Outlet />
    </Suspense>
  );

  return (
    <AdminShellContext.Provider value={shell}>
      <div dir={i18n.dir()} className="flex min-h-[100dvh] bg-tzipur-cream text-tzipur-brown">
        {toaster}
        {onMfa ? (
          <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
            {!online && <div className="w-[340px]"><OfflineBanner /></div>}
            {page}
          </main>
        ) : (
          <>
            <nav
              aria-label={t('admin.nav.label')}
              className="sticky top-0 flex h-[100dvh] w-[170px] shrink-0 flex-col gap-1 border-e border-tzipur-border bg-tzipur-surface px-2.5 py-4"
            >
              <div className="mb-3 px-2 font-serif text-lg font-bold text-tzipur-sky">
                {t('components.topBar.appName')}
                <small className="ms-1.5 font-sans text-[11px] font-normal text-tzipur-muted">{t('admin.brand')}</small>
              </div>
              <AdminLink to="/admin/users" icon={<User aria-hidden="true" size={16} />} label={t('admin.nav.users')} />
              <AdminLink to="/admin/faults" icon={<AlertTriangle aria-hidden="true" size={16} />} label={t('admin.nav.faults')} />
              <AdminLink to="/admin/metrics" icon={<ChartColumn aria-hidden="true" size={16} />} label={t('admin.nav.metrics')} />
              <AdminLink to="/admin/operations" icon={<Gauge aria-hidden="true" size={16} />} label={t('admin.nav.operations')} />
              {/* Out of the admin frame, to the app's main page as this account (ADM-LCK2). */}
              <a
                href="/"
                onClick={(event) => {
                  event.preventDefault();
                  void openApp();
                }}
                aria-busy={opening || undefined}
                className="mt-auto flex items-center gap-2 rounded-[10px] px-2 py-2 text-[13px] text-tzipur-brown hover:bg-tzipur-sand"
              >
                {opening ? (
                  <Loader2 aria-hidden="true" size={16} className="animate-spin" />
                ) : (
                  <House aria-hidden="true" size={16} />
                )}
                {t('admin.nav.home')}
              </a>
              <div className="px-2 py-1">
                <LanguagePicker compact />
              </div>
              <div className="flex flex-col gap-1 px-2 text-[11px] text-tzipur-muted">
                <span dir="ltr" className="truncate text-end" title={email}>
                  {email}
                </span>
                <button
                  type="button"
                  onClick={signOut}
                  disabled={signingOut}
                  className="self-start font-bold text-tzipur-sky underline disabled:opacity-50"
                >
                  {t('admin.signOut')}
                </button>
              </div>
            </nav>
            <main className="flex min-w-0 flex-1 flex-col gap-3 px-[18px] py-4">
              {!online && <OfflineBanner />}
              {page}
            </main>
          </>
        )}
      </div>
    </AdminShellContext.Provider>
  );
}

function AdminLink({ to, icon, label }: { to: string; icon: ReactNode; label: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex items-center gap-2 rounded-[10px] px-2 py-2 text-[13px] ${
          isActive ? 'bg-tzipur-sky/12 font-bold text-tzipur-sky-dark' : 'text-tzipur-brown hover:bg-tzipur-sand'
        }`
      }
    >
      {icon}
      {label}
    </NavLink>
  );
}
