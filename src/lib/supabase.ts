import { createClient } from '@supabase/supabase-js';

export const isOffline = import.meta.env.VITE_OFFLINE_MODE === 'true';

const supabaseUrl = isOffline ? 'http://localhost:54321' : import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = isOffline ? 'mock-key' : import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

let recoveryClients = 0;

/**
 * A client whose session lives in memory only and never refreshes by itself,
 * for the session a recovery code opens (lib/recoverySession). Each one gets
 * its own storage key, so Supabase does not warn about clients sharing one.
 */
export function createRecoveryClient() {
  recoveryClients += 1;
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: `tzipur-recovery-${recoveryClients}`,
    },
  });
}
