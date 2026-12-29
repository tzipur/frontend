import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Suspense, useEffect, useRef, useState } from 'react';
import TopBar from '../components/TopBar';
import SplashScreen from '../components/SplashScreen';
import MenuDrawer, { type MenuTarget } from '../components/menu/MenuDrawer';
import LogoutDialog from '../components/menu/LogoutDialog';
import KnownUserDialog from '../components/KnownUserDialog';
import { OpenLogoutContext, TopBarTitleContext, historyIndex, type BarTitle } from './shell';

import { Toaster } from 'react-hot-toast';
import { motion } from 'framer-motion';

import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { signOutOnDevice } from '../lib/account';
import { ADMIN_ENABLED, isAdminSession } from '../lib/admin';
import { useAdminIdleSignOut } from '../hooks/useAdminIdleSignOut';
import { KNOWN_USER_DIALOG, useStartAsGuest } from '../hooks/useStartAsGuest';

/** Help and legal pages anyone may open, with or without an account (PROF 2.6). */
const PUBLIC_PAGES = new Set(['/terms', '/privacy', '/accessibility', '/tips', '/faq', '/contact']);

/** Screens a device with a saved, signed-out account may still open. */
const OPEN_WHEN_LOCKED = new Set(['/login', '/register', '/reset-password', '/welcome', ...PUBLIC_PAGES]);

const withMenu = (state: unknown, menu: boolean) => ({
  ...(typeof state === 'object' && state !== null ? state : {}),
  menu,
});

/**
 * RootLayout — Mobile-first app shell: the top bar, the menu (PROF 2.1–2.3),
 * the logout dialog (10) and "נראה שאנחנו מכירים" (16, SIGN 3.3). The open
 * menu and 16 are history entries, so the Android back button closes them (PROF 3.1).
 */
export default function RootLayout() {
  const { i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { session, isLoggedIn, isGuest, hasSavedId, needsRegistration, enterGuestMode } = useAuth();
  const [barTitle, setBarTitle] = useState<BarTitle | null>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutAfterMenu, setLogoutAfterMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuOpen = (location.state as { menu?: boolean } | null)?.menu === true;
  const knownOpen = !isLoggedIn && (location.state as Record<string, unknown> | null)?.[KNOWN_USER_DIALOG] === true;
  const startAsGuest = useStartAsGuest();
  const here = location.pathname + location.search;
  // A staff account (ADM 2.1) sees the parent pages as any account does: its family if it has one
  // (ADM-LCK2), otherwise Register. The menu offers it the admin pages too.
  const staff = ADMIN_ENABLED && isAdminSession(session);
  useAdminIdleSignOut(here, staff);

  const openMenu = () => navigate(here, { state: withMenu(location.state, true) });
  const closeMenu = () => {
    if (historyIndex() > 0) navigate(-1);
    else navigate(here, { replace: true, state: withMenu(location.state, false) });
  };
  // A menu item takes the menu's history entry, so back returns to the page the menu was opened on.
  const chooseFromMenu = (target: MenuTarget) => {
    if (target === 'logout') {
      setLogoutAfterMenu(true);
      closeMenu();
      return;
    }
    if (target === 'guestCreate') startAsGuest({ replace: true });
    else navigate(target, { replace: true });
  };

  // 16 takes its own history entry: closing it goes back to the page it opened over.
  const closeKnown = () => {
    if (historyIndex() > 0) navigate(-1);
    else navigate(here, { replace: true });
  };
  const knownToGuest = () => {
    enterGuestMode();
    navigate('/create', { replace: true });
  };

  // From the menu, the dialog opens once the menu has closed and given focus back to its button.
  const showLogout = logoutOpen || (logoutAfterMenu && !menuOpen);
  const closeLogout = () => {
    setLogoutOpen(false);
    setLogoutAfterMenu(false);
  };

  useEffect(() => {
    const handleAuthError = () => {
      void signOutOnDevice({ forgetAccount: true });
      navigate('/login');
    };
    window.addEventListener('auth_error', handleAuthError);
    return () => window.removeEventListener('auth_error', handleAuthError);
  }, [navigate]);

  // SIGN 2.1: a signed-in account that never finished registering goes back to it (REG 2.3).
  // The legal pages stay open to it, e.g. from a link outside the app.
  useEffect(() => {
    if (needsRegistration && !isLoggedIn && location.pathname !== '/register' && !PUBLIC_PAGES.has(location.pathname)) {
      navigate('/register', { replace: true });
    }
  }, [needsRegistration, isLoggedIn, location.pathname, navigate]);

  // Protect routes for locked users
  useEffect(() => {
    if (!needsRegistration && !isLoggedIn && !isGuest && hasSavedId && !OPEN_WHEN_LOCKED.has(location.pathname)) {
      navigate('/');
    }
  }, [needsRegistration, isLoggedIn, isGuest, hasSavedId, location.pathname, navigate]);

  // No top bar on the welcome slides (PROF 2.3). Landing (01) has one with the menu only.
  const hideTopBar = location.pathname === '/welcome';
  const atRoot = location.pathname === '/';

  return (
    <div
      dir={i18n.dir()}
      className="max-w-md mx-auto h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden relative shadow-2xl bg-tzipur-cream"
    >
      <Toaster 
        position="top-left" 
        toastOptions={{ className: 'font-sans font-medium' }} 
        containerStyle={{ top: 72 }} 
      />
      {!hideTopBar && (
        <TopBar
          title={barTitle}
          isMain={atRoot && isLoggedIn}
          isLanding={atRoot && !isLoggedIn}
          menuOpen={menuOpen}
          onOpenMenu={openMenu}
          menuButton={menuButton}
        />
      )}
      {/* Before the page in the document, so a page's leave dialog shows above it. */}
      {menuOpen && !hideTopBar && (
        <MenuDrawer
          registered={isLoggedIn}
          email={session?.user.email ?? null}
          admin={staff}
          onClose={closeMenu}
          onChoose={chooseFromMenu}
        />
      )}

      <div className="flex-1 flex flex-col relative overflow-hidden">
        <Suspense fallback={<SplashScreen />}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="flex-1 flex flex-col w-full h-full"
          >
            <TopBarTitleContext.Provider value={setBarTitle}>
              <OpenLogoutContext.Provider value={() => setLogoutOpen(true)}>
                <Outlet />
              </OpenLogoutContext.Provider>
            </TopBarTitleContext.Provider>
          </motion.div>
        </Suspense>
      </div>
      {showLogout && <LogoutDialog onCancel={closeLogout} />}
      {knownOpen && (
        <KnownUserDialog onLogin={() => navigate('/login', { replace: true })} onGuest={knownToGuest} onClose={closeKnown} />
      )}
    </div>
  );
}
