/**
 * Small values kept on this device. Works the same in the browser and in the
 * installed app. Every access is guarded, so blocked or full storage never
 * breaks a screen; it only means nothing is remembered.
 */

const KNOWN_USER = 'tzipur_known_user';
const REG_CONSENT = 'tzipur_reg_consent';
const CHILDREN_DRAFT = 'tzipur_children_draft';

/** The registration children draft is dropped after 7 days (SEC-28). */
export const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface RegConsent {
  terms_version: string;
  marketing_opt_in: boolean;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is full or blocked.
  }
}

function remove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage is blocked.
  }
}

/** The parsed value, null when the key is missing, or undefined when it isn't JSON. */
function readJson(key: string): unknown {
  const raw = read(key);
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
  /** Set once an account was registered on this device (SIGN). Survives logout. */
  isKnownUser: () => read(KNOWN_USER) === '1',
  setKnownUser: () => write(KNOWN_USER, '1'),

  /** The step 1 consent choices, kept until 4.6 records them (REG 2.3). */
  getConsent(): RegConsent | null {
    const value = readJson(REG_CONSENT);
    if (!isRecord(value)) return null;
    const { terms_version, marketing_opt_in } = value;
    if (typeof terms_version !== 'string' || !terms_version || typeof marketing_opt_in !== 'boolean') return null;
    return { terms_version, marketing_opt_in };
  },
  setConsent: (consent: RegConsent) => write(REG_CONSENT, JSON.stringify(consent)),
  clearConsent: () => remove(REG_CONSENT),

  /** The unsaved children of registration step 4, or null when there is none or it expired. */
  getChildrenDraft(now = Date.now()): unknown[] | null {
    const value = readJson(CHILDREN_DRAFT);
    if (!isRecord(value)) {
      if (value !== null) remove(CHILDREN_DRAFT);
      return null;
    }
    const { savedAt, children } = value;
    const fresh = typeof savedAt === 'number' && savedAt <= now && now - savedAt < DRAFT_MAX_AGE_MS;
    if (!fresh || !Array.isArray(children)) {
      remove(CHILDREN_DRAFT);
      return null;
    }
    return children;
  },
  setChildrenDraft: (children: unknown[], now = Date.now()) =>
    write(CHILDREN_DRAFT, JSON.stringify({ savedAt: now, children })),
  clearChildrenDraft: () => remove(CHILDREN_DRAFT),

  /** What logging out forgets (SEC-20). The known-user flag stays. */
  clearOnLogout() {
    remove(REG_CONSENT);
    remove(CHILDREN_DRAFT);
  },
};
