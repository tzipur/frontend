/**
 * deviceStore -- the single gateway to on-device browser storage.
 *
 * Why: the app must run both as a website and as an installed phone app (PWA),
 * and must NOT use cookies. All persisted client state goes through here instead
 * of calling window.sessionStorage / window.localStorage directly, so there is
 * one controlled, SSR-safe, failure-tolerant place for it.
 *
 * Two scopes, matching the browser's two lifetimes:
 *   - session: cleared when the tab/app closes (e.g. auth session, one-off UI flags).
 *   - local:   persists across launches (e.g. remembered user id, theme, language, onboarding seen).
 *
 * Every call is wrapped: storage can throw (private mode, disabled storage, quota),
 * and `window` may be absent. Reads return null on failure; writes/removes no-op.
 */

type Scope = 'session' | 'local';

function backend(scope: Scope): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return scope === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

function makeApi(scope: Scope) {
  return {
    get(key: string): string | null {
      const s = backend(scope);
      if (!s) return null;
      try {
        return s.getItem(key);
      } catch {
        return null;
      }
    },
    set(key: string, value: string): void {
      const s = backend(scope);
      if (!s) return;
      try {
        s.setItem(key, value);
      } catch {
        /* ignore: private mode / quota */
      }
    },
    remove(key: string): void {
      const s = backend(scope);
      if (!s) return;
      try {
        s.removeItem(key);
      } catch {
        /* ignore */
      }
    },
    /** Removes every key `kept` says no to. */
    removeAllBut(kept: (key: string) => boolean): void {
      const s = backend(scope);
      if (!s) return;
      try {
        const keys: string[] = [];
        for (let i = 0; i < s.length; i++) {
          const key = s.key(i);
          if (key !== null && !kept(key)) keys.push(key);
        }
        for (const key of keys) s.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}

const KNOWN_USER = 'tzipur_known_user';
const REG_CONSENT = 'tzipur_reg_consent';
const CHILDREN_DRAFT = 'tzipur_children_draft';
const SAVE_INTENT = 'tzipur_save_intent';
const ADMIN_LAST_INPUT = 'tzipur_admin_last_input';

/**
 * What logging out leaves on the device (PROF 2.5). Everything else goes, the
 * Supabase session included, so a new key is cleared unless it is added here on
 * purpose. user_id and nickname go too, now that the nickname-and-code screen
 * (SIGN 3.4) that read them is gone (SIGN section 10).
 */
const KEPT_ON_LOGOUT: ReadonlySet<string> = new Set([KNOWN_USER, 'has_seen_onboarding', 'theme', 'language']);
/** What deleting the account leaves (ACC 2.6): device preferences only. */
const KEPT_AFTER_DELETION: ReadonlySet<string> = new Set(['has_seen_onboarding', 'theme', 'language']);

/** The registration children draft is dropped after 7 days (SEC-28). */
export const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** A guest's story is theirs for 7 days (GUEST_STORY_DAYS), so the wish to save it is too. */
export const SAVE_INTENT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface RegConsent {
  terms_version: string;
  marketing_opt_in: boolean;
}

const session = makeApi('session');
const local = makeApi('local');

/** The parsed value, null when the key is missing, or undefined when it isn't JSON. */
function readJson(key: string): unknown {
  const raw = local.get(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const deviceStore = {
  session,
  local,

  /** Set once an account was registered on this device (SIGN). Survives logout. */
  isKnownUser: () => local.get(KNOWN_USER) === '1',
  setKnownUser: () => local.set(KNOWN_USER, '1'),

  /** The step 1 consent choices, kept until 4.6 records them (REG 2.3). */
  getConsent(): RegConsent | null {
    const value = readJson(REG_CONSENT);
    if (!isRecord(value)) return null;
    const { terms_version, marketing_opt_in } = value;
    if (typeof terms_version !== 'string' || !terms_version || typeof marketing_opt_in !== 'boolean') return null;
    return { terms_version, marketing_opt_in };
  },
  setConsent: (consent: RegConsent) => local.set(REG_CONSENT, JSON.stringify(consent)),
  clearConsent: () => local.remove(REG_CONSENT),

  /** The unsaved children of registration step 4, or null when there is none or it expired. */
  getChildrenDraft(now = Date.now()): unknown[] | null {
    const value = readJson(CHILDREN_DRAFT);
    if (!isRecord(value)) {
      if (value !== null) local.remove(CHILDREN_DRAFT);
      return null;
    }
    const { savedAt, children } = value;
    const fresh = typeof savedAt === 'number' && savedAt <= now && now - savedAt < DRAFT_MAX_AGE_MS;
    if (!fresh || !Array.isArray(children)) {
      local.remove(CHILDREN_DRAFT);
      return null;
    }
    return children;
  },
  setChildrenDraft: (children: unknown[], now = Date.now()) =>
    local.set(CHILDREN_DRAFT, JSON.stringify({ savedAt: now, children })),
  clearChildrenDraft: () => local.remove(CHILDREN_DRAFT),

  /**
   * The story a guest asked to save before they had an account. After
   * registration or sign-in moves it to the general shelf, the main page asks
   * which shelf it belongs on. Null when there is none or it expired.
   */
  getSaveIntent(now = Date.now()): string | null {
    const value = readJson(SAVE_INTENT);
    if (!isRecord(value)) {
      if (value !== null) local.remove(SAVE_INTENT);
      return null;
    }
    const { savedAt, storyId } = value;
    const fresh = typeof savedAt === 'number' && savedAt <= now && now - savedAt < SAVE_INTENT_MAX_AGE_MS;
    if (!fresh || typeof storyId !== 'string' || !storyId) {
      local.remove(SAVE_INTENT);
      return null;
    }
    return storyId;
  },
  setSaveIntent: (storyId: string, now = Date.now()) =>
    local.set(SAVE_INTENT, JSON.stringify({ savedAt: now, storyId })),
  clearSaveIntent: () => local.remove(SAVE_INTENT),

  /**
   * When a staff account last gave input on this device, in ms (ADM 2.3). Kept
   * on the device, so a reload or a closed tab doesn't restart the 30 minutes;
   * logging out clears it. A time after `now` (a clock moved back) counts as none.
   */
  getAdminLastInput(now = Date.now()): number | null {
    const at = Number(local.get(ADMIN_LAST_INPUT));
    return Number.isFinite(at) && at > 0 && at <= now ? at : null;
  },
  setAdminLastInput: (now = Date.now()) => local.set(ADMIN_LAST_INPUT, String(now)),

  /** What logging out forgets (SEC-20). The known-user flag stays. */
  clearOnLogout() {
    local.remove(REG_CONSENT);
    local.remove(CHILDREN_DRAFT);
    local.remove(SAVE_INTENT);
  },

  /**
   * Clears the device for logout (PROF 2.4 step 5) or after the account was
   * deleted (ACC 2.6), which removes the known-user flag and the old identity
   * keys as well. Session storage holds nothing that outlives the account.
   */
  clearForSignOut({ accountDeleted = false } = {}) {
    const kept = accountDeleted ? KEPT_AFTER_DELETION : KEPT_ON_LOGOUT;
    local.removeAllBut((key) => kept.has(key));
    session.removeAllBut(() => false);
  },
};
