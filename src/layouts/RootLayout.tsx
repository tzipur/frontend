import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Suspense, useEffect } from 'react';
import TopBar from '../components/TopBar';
import SplashScreen from '../components/SplashScreen';

import { Toaster } from 'react-hot-toast';
import { motion } from 'framer-motion';

import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { signOutOnDevice } from '../lib/account';

/** Legal pages anyone may open, with or without an account (PROF 2.6). */
const PUBLIC_PAGES = new Set(['/terms', '/privacy']);

/** Screens a device with a saved, signed-out account may still open. */
const OPEN_WHEN_LOCKED = new Set(['/login', '/login/pin', '/register', '/reset-password', '/welcome', ...PUBLIC_PAGES]);

/**
 * RootLayout — Mobile-first app shell.
 */
export default function RootLayout() {
  const { i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { isLoggedIn, isGuest, hasSavedId, needsRegistration } = useAuth();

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

  // No top bar on Landing ('/' without a parent) and the welcome slides; the main page (18) has one.
  const hideTopBar = (location.pathname === '/' && !isLoggedIn) || location.pathname === '/welcome';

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
      {!hideTopBar && <TopBar />}

      <div className="flex-1 flex flex-col relative overflow-hidden">
        <Suspense fallback={<SplashScreen />}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="flex-1 flex flex-col w-full h-full"
          >
            <Outlet />
          </motion.div>
        </Suspense>
      </div>
    </div>
  );
}
