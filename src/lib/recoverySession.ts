import { createRecoveryClient } from './supabase';

type RecoveryClient = ReturnType<typeof createRecoveryClient>;

/**
 * The session a recovery code opens (SIGN 4.3), held in memory apart from
 * this device's own session until the new password is saved (SIGN 4.4).
 * Until then the device keeps what it had, a guest or nobody, so leaving 04c
 * by back, by the logo, by reloading or by closing the app signs nobody in.
 * Only the code and a saved password do, when the session is handed over
 * (signInFlow.adoptRecoverySession).
 *
 * Never written to storage, so closing the app drops it. The server ends it
 * when it expires.
 */
let held: RecoveryClient | null = null;

/** Drops the client. Stopping its refresh also removes its page-visibility listener. */
function drop(): RecoveryClient | null {
  const client = held;
  held = null;
  void client?.auth.stopAutoRefresh().catch(() => {});
  return client;
}

export const recoverySession = {
  /** The client that checks a code: the held one, or a new one. */
  client(): RecoveryClient {
    held ??= createRecoveryClient();
    return held;
  },

  /** The held client, or null when no code is waiting for a new password. */
  current: (): RecoveryClient | null => held,

  /** After the hand-over: drops the client without ending the session, which is now the device's. */
  release(): void {
    drop();
  },

  /**
   * Ends the held session, if any. Best effort: without an answer it is
   * simply left to expire, since nothing on the device holds it any more.
   */
  abandon(): void {
    const client = drop();
    if (client) void client.auth.signOut({ scope: 'local' }).catch(() => {});
  },
};
