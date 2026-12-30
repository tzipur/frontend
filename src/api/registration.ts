import { api } from './api';
import { REQUEST_TIMEOUT_MS } from '../lib/requestTimeout';
import type { RegConsent } from '../lib/deviceStore';
import { defaultChildRules, FIGURE_IDS, type ChildRules } from '../lib/children';

/** The terms the consent checkbox refers to. The server rejects any other version (E-06). */
export const TERMS_VERSION = '2026-10-01';

export interface RegistrationResult {
  user_id: string;
  is_registered: boolean;
  /** The guest story moved to the general shelf, if there was one. */
  saved_story_id: string | null;
}

/** GET /users/me (PROF 4.1): who the token belongs to, and whether they finished registering. */
export interface MeResult {
  user_id: string;
  is_registered: boolean;
  type: string | null;
}

export type Gender = 'boy' | 'girl';

export interface NewChild {
  child_nickname: string;
  birth_year: number;
  gender?: Gender;
  avatar_id: string;
  interests: string[];
}

export interface FamilyChild {
  child_user_id: string;
  child_nickname: string;
  birth_year: number;
  gender: Gender | null;
  avatar_id: string | null;
  interests: string[];
}

export interface ChildrenList {
  children: FamilyChild[];
  rules: ChildRules;
  avatar_ids: string[];
}

// A child stored with the retired 'other' reads as no gender chosen.
const GENDERS: readonly string[] = ['boy', 'girl'];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isPositiveInt = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;

/**
 * Takes what GET /users/me/children answered and keeps only well-formed
 * values. Missing or odd rules fall back to the built-in ones, so a bad
 * answer can't loosen a limit.
 */
export function parseChildrenList(raw: unknown, now = new Date()): ChildrenList {
  const data = isRecord(raw) ? raw : {};
  const fallback = defaultChildRules(now);
  const given = isRecord(data.rules) ? data.rules : {};
  const rules = { ...fallback };
  for (const key of Object.keys(fallback) as (keyof ChildRules)[]) {
    if (isPositiveInt(given[key])) rules[key] = given[key];
  }
  if (rules.birth_year_min > rules.birth_year_max) {
    rules.birth_year_min = fallback.birth_year_min;
    rules.birth_year_max = fallback.birth_year_max;
  }

  const children: FamilyChild[] = (Array.isArray(data.children) ? data.children : [])
    .filter(isRecord)
    .filter((child) => typeof child.child_nickname === 'string')
    .map((child) => ({
      child_user_id: typeof child.child_user_id === 'string' ? child.child_user_id : '',
      child_nickname: child.child_nickname as string,
      birth_year: Number.isInteger(child.birth_year) ? (child.birth_year as number) : 0,
      gender: typeof child.gender === 'string' && GENDERS.includes(child.gender) ? (child.gender as Gender) : null,
      avatar_id: typeof child.avatar_id === 'string' ? child.avatar_id : null,
      interests: Array.isArray(child.interests) ? child.interests.filter((i): i is string => typeof i === 'string') : [],
    }));

  const ids = Array.isArray(data.avatar_ids)
    ? data.avatar_ids.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : [];

  return { children, rules, avatar_ids: ids.length ? [...new Set(ids)] : [...FIGURE_IDS] };
}

// Registration maps 401 and 403 itself (REG 4.6, 4.7), so the app-wide logout is skipped.
const config = { timeout: REQUEST_TIMEOUT_MS, handlesAuthErrors: true };

export const registrationRequests = {
  /** REG 4.7 / SIGN 4.7: the caller's own account. 404 when there is no row yet. */
  getMe: async (): Promise<MeResult> => {
    const response = await api.get<MeResult>('/users/me', config);
    return response.data;
  },
  /**
   * SIGN 4.6: moves the story this device made as a guest to the signed-in
   * parent's general shelf. The guest token goes in the body, never a URL.
   * Returns the moved story's id, or null when there was nothing to move.
   */
  moveGuestStory: async (guestToken: string): Promise<string | null> => {
    const response = await api.post<{ moved_story_id?: unknown }>(
      '/users/me/guest-story',
      { guest_token: guestToken },
      config,
    );
    const id = response.data?.moved_story_id;
    return typeof id === 'string' && id ? id : null;
  },
  /** REG 4.6: records the caller as a registered parent with their consent. Idempotent. */
  register: async (consent: RegConsent): Promise<RegistrationResult> => {
    const response = await api.post<RegistrationResult>('/users/me/registration', consent, config);
    return response.data;
  },
  /**
   * REG 4.8: 4.2 answered email_exists, so the server emails the owner of that
   * address. It answers 202 with no body whatever the address.
   */
  noticeExistingAccount: async (email: string): Promise<void> => {
    await api.post('/users/me/registration/existing-account', { email }, config);
  },
  /** REG 4.7: adds children to the caller's family, all or none. */
  addChildren: async (children: NewChild[]): Promise<void> => {
    await api.post('/users/me/children', { children }, config);
  },
  /** KIDS 4.1: the family's children, with the rules and figure ids. */
  listChildren: async (): Promise<ChildrenList> => {
    const response = await api.get<unknown>('/users/me/children', config);
    return parseChildrenList(response.data);
  },
};
