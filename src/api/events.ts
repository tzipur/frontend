import { api } from './api';
import { isOffline, supabase } from '../lib/supabase';

// The two product events the backend understands (see EventType on the server).
export type AppEventType = 'story_read' | 'parent_tip_opened';

/**
 * Record a product event (F-D metrics). Best-effort and fire-and-forget: it must
 * never disrupt reading, so every failure is swallowed.
 *
 * We only emit when a Supabase session exists. The shared axios client dispatches
 * a global `auth_error` on any 401/403, so firing this for a guest with no token
 * would trigger a spurious sign-out -- gating on the session avoids that.
 */
export async function emitEvent(eventType: AppEventType, storyId?: string | null): Promise<void> {
  if (isOffline) return;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return;
    await api.post('/users/me/events', {
      event_type: eventType,
      story_id: storyId ?? null,
    });
  } catch {
    // Analytics are best-effort; a failed event is never surfaced to the parent.
  }
}
