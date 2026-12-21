import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isOffline } from '../lib/supabase';
import { deviceStore } from '../lib/deviceStore';
import { fetchMe, markSignedIn, signOutOnDevice } from '../lib/account';
import SplashScreen from '../components/SplashScreen';

/**
 * Resolves the effective user_id:
 * - Registered users: active_user_id in sessionStorage (set after login/register)
 * - Guests: guest_user_id in sessionStorage (only if backend returned one)
 * - No user: null
 */
export function getUserId(): string | null {
  const activeSession = deviceStore.session.get('active_user_id');
  if (activeSession && activeSession !== 'null') return activeSession;

  // For guests, only return a user_id if the backend provided one
  const guestUserId = deviceStore.session.get('guest_user_id');
  if (guestUserId && guestUserId !== 'null') return guestUserId;
  
  return null;
}

/**
 * Stores a backend-provided user_id for the current guest session.
 * Called when the backend returns a user_id (e.g., during story generation).
 */
export function setGuestUserId(userId: string) {
  if (deviceStore.session.get('guest_mode') === 'true') {
    deviceStore.session.set('guest_user_id', userId);
    window.dispatchEvent(new Event('auth_changed'));
  }
}

type AuthContextType = {
  session: Session | null;
  user: User | null;
  userId: string | null;
  isInitializing: boolean;
  isLoggedIn: boolean;
  isGuest: boolean;
  hasSavedId: boolean;
  /** App open found a signed-in account that never finished registering (SIGN 2.1). */
  needsRegistration: boolean;
  enterGuestMode: () => void;
  exitGuestMode: () => void;
  refreshMockSession: () => void;
};

export const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  userId: null,
  isInitializing: true,
  isLoggedIn: false,
  isGuest: false,
  hasSavedId: false,
  needsRegistration: false,
  enterGuestMode: () => {},
  exitGuestMode: () => {},
  refreshMockSession: () => {},
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  const [hasSavedId, setHasSavedId] = useState(false);
  const [needsRegistration, setNeedsRegistration] = useState(false);

  const syncAuthState = useCallback(() => {
    const validId = getUserId();
    setUserId(validId);
    const active = deviceStore.session.get('active_user_id');
    setIsLoggedIn(!!active && active !== 'null');
    setIsGuest(deviceStore.session.get('guest_mode') === 'true');
    const savedId = deviceStore.local.get('user_id');
    setHasSavedId(!!savedId && savedId !== 'null');
  }, []);

  /** Enter guest mode — sets the flag and syncs state */
  const enterGuestMode = useCallback(() => {
    deviceStore.session.set('guest_mode', 'true');
    syncAuthState();
  }, [syncAuthState]);

  /** Exit guest mode — clears guest flags and syncs state */
  const exitGuestMode = useCallback(() => {
    deviceStore.session.remove('guest_mode');
    deviceStore.session.remove('guest_user_id');
    syncAuthState();
  }, [syncAuthState]);

  useEffect(() => {
    let mounted = true;

    if (deviceStore.local.get('has_seen_onboarding') === null) {
      deviceStore.local.set('has_seen_onboarding', 'false');
    }

    const setupMockSession = () => {
      const validId = getUserId();
      const isRegistered = !!validId;
      const mockSessionUser = isRegistered 
        ? { id: 'offline-user', email: 'test@example.com', role: 'authenticated' }
        : { id: 'offline-user', role: 'anon' };
      
      setSession({ access_token: 'mock-offline-token', user: mockSessionUser } as any);
      setUser(mockSessionUser as any);
    };

    /**
     * SIGN 2.1: a parent's session (not a guest's) is checked with REG 2.3.
     * When the check fails, the account saved on this device opens as before.
     */
    async function restoreParent() {
      const me = await fetchMe();
      if (!mounted) return;
      if (me.kind === 'registered') {
        markSignedIn(me.userId);
      } else if (me.kind === 'unregistered') {
        setNeedsRegistration(true);
      } else if (me.error === 'E05') {
        await signOutOnDevice({ forgetAccount: true, lost: true });
      } else {
        const saved = deviceStore.local.get('user_id');
        if (saved && saved !== 'null') markSignedIn(saved);
      }
    }

    async function initAuth() {
      if (isOffline) {
        // Mock offline behavior
        setTimeout(() => {
          if (mounted) {
            setupMockSession();
            syncAuthState();
            setIsInitializing(false);
          }
        }, 1000); // 1s splash screen for offline demo
        return;
      }

      try {
        const { data: { session } } = await supabase.auth.getSession();
        
        if (!session) {
          // Anonymous sign-in for guests
          const { data, error } = await supabase.auth.signInAnonymously();
          if (error) {
            console.error('Anonymous sign-in failed:', error);
          }
          if (data.session && mounted) {
            setSession(data.session);
            setUser(data.user);
          }
        } else if (mounted) {
          setSession(session);
          setUser(session.user);
          if (!session.user.is_anonymous) await restoreParent();
        }
      } catch (err) {
        console.error('Auth initialization error:', err);
      }
      
      if (mounted) {
        syncAuthState();
        setIsInitializing(false);
      }
    }

    initAuth();

    if (!isOffline) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        if (mounted) {
          setSession(session);
          setUser(session?.user ?? null);
          // Signed out, or back to a guest: nothing left to register.
          if (!session || session.user.is_anonymous) setNeedsRegistration(false);
        }
      });
      return () => {
        mounted = false;
        subscription.unsubscribe();
      };
    } else {
      return () => { mounted = false; };
    }
  }, [syncAuthState]);

  const refreshMockSession = useCallback(() => {
    if (isOffline) {
      const validId = getUserId();
      const isRegistered = !!validId;
      const mockSessionUser = isRegistered 
        ? { id: 'offline-user', email: 'test@example.com', role: 'authenticated' }
        : { id: 'offline-user', role: 'anon' };
      setSession({ access_token: 'mock-offline-token', user: mockSessionUser } as any);
      setUser(mockSessionUser as any);
    }
  }, []);

  useEffect(() => {
    const handleAuthChanged = () => {
      syncAuthState();
      refreshMockSession();
    };

    window.addEventListener('auth_changed', handleAuthChanged);
    return () => window.removeEventListener('auth_changed', handleAuthChanged);
  }, [syncAuthState, refreshMockSession]);

  if (isInitializing) {
    return <SplashScreen />;
  }

  return (
    <AuthContext.Provider value={{ session, user, userId, isInitializing, isLoggedIn, isGuest, hasSavedId, needsRegistration, enterGuestMode, exitGuestMode, refreshMockSession }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
