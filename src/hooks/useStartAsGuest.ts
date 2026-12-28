import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { deviceStore } from '../lib/deviceStore';

/** The history state that opens "נראה שאנחנו מכירים" (16) over the page. RootLayout shows it. */
export const KNOWN_USER_DIALOG = 'knownUser';

/**
 * Landing's guest link and the guest menu's סיפור חדש (SIGN 3.2, PROF 2.2):
 * Create (28) as a guest, or first the dialog 16 on a device where a parent
 * signed in before (the known-user flag, SIGN 2.4). Like the menu, the dialog
 * is a history entry, so the Android back button closes it (SIGN 3.3).
 * No anonymous session yet: the first create makes it (REG-LCK3).
 */
export function useStartAsGuest() {
  const navigate = useNavigate();
  const location = useLocation();
  const { enterGuestMode } = useAuth();
  /** replace: take the current history entry, as a menu item takes the menu's. */
  return ({ replace = false }: { replace?: boolean } = {}) => {
    if (deviceStore.isKnownUser()) {
      navigate(location.pathname + location.search, { replace, state: { [KNOWN_USER_DIALOG]: true } });
      return;
    }
    enterGuestMode();
    navigate('/create', { replace });
  };
}
