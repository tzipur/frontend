import { supabase } from './supabase';
import { withTimeout } from './requestTimeout';

/**
 * The guest's access token, copied before signing in replaces the guest
 * session on this device (SIGN 2.5). The backend needs it to move the guest's
 * story to the parent's library (SIGN 4.6).
 *
 * Memory only: never written to storage, put in a URL or logged. Closing the
 * app loses it, and the guest story is then left to the guest cleanup.
 */
let held: string | null = null;

/** Refresh first when the token expires within this long, so it is still valid when 4.6 runs. */
const MIN_LIFETIME_S = 15 * 60;

export const guestToken = {
  /**
   * Copies the token when this device has a guest (anonymous) session.
   * Anything else, or a failure, leaves nothing held: signing in goes on
   * without moving a story.
   */
  async copy(): Promise<void> {
    held = null;
    try {
      const { data } = await withTimeout(supabase.auth.getSession());
      let session = data.session;
      if (!session?.user.is_anonymous) return;
      const expiresAt = session.expires_at ?? 0;
      if (expiresAt - Date.now() / 1000 < MIN_LIFETIME_S) {
        const refreshed = await withTimeout(supabase.auth.refreshSession());
        session = refreshed.data.session;
      }
      if (session?.user.is_anonymous && session.access_token) held = session.access_token;
    } catch {
      held = null;
    }
  },
  peek: (): string | null => held,
  drop() {
    held = null;
  },
};
