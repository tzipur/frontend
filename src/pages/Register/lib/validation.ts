import type { Gender } from '../../../api/registration';
import { currentYear, type ChildRules } from '../../../lib/children';
import type { ErrorId } from './errors';

/** Emails are sent trimmed and lower-cased (REG 3.1.1). */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

const EMAIL_MAX = 254;
const EMAIL_PATTERN = /^[^\s@\p{Cc}]+@[^\s@\p{Cc}]+\.[^\s@\p{Cc}]+$/u;

export function isValidEmail(email: string): boolean {
  const value = normalizeEmail(email);
  return value.length <= EMAIL_MAX && EMAIL_PATTERN.test(value);
}

/** Supabase is set to the same minimum (REG 3.1.3). */
export const PASSWORD_MIN = 8;

/** English letters, digits and the 32 ASCII symbols, the same symbols Supabase counts. No spaces. */
const PASSWORD_CHARS = /^[!-~]*$/;
const PASSWORD_CLASSES = [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/];

/** True once the password holds a character outside the allowed set, such as Hebrew or a space. */
export const hasForeignChars = (password: string) => !PASSWORD_CHARS.test(password);

/**
 * The rule the password breaks, or null (REG 3.1.3). Supabase checks the
 * length and the four character kinds again; only the client can refuse
 * other languages.
 */
export function passwordProblem(password: string): Extract<ErrorId, 'E30' | 'E32' | 'E33'> | null {
  if (hasForeignChars(password)) return 'E32';
  if (password.length < PASSWORD_MIN) return 'E30';
  if (!PASSWORD_CLASSES.every((kind) => kind.test(password))) return 'E33';
  return null;
}

/**
 * Hebrew or English letters. An apostrophe may follow a letter (ז'וז'ו,
 * ג'ורג'), and a single space or hyphen joins two words (אנה-מריה). The
 * server has the same rule (REG 4.7).
 */
const NICKNAME_WORD = "[a-zA-Zא-ת]+(?:'[a-zA-Zא-ת]+)*'?";
const NICKNAME_PATTERN = new RegExp(`^${NICKNAME_WORD}(?:[ -]${NICKNAME_WORD})*$`);

/** A geresh (׳) and a curly apostrophe (’) are kept as a plain one, so that ג'וני and ג׳וני are the same name. */
const APOSTROPHES = /[׳’]/g;

export const normalizeNickname = (nickname: string) =>
  nickname.normalize('NFC').replace(APOSTROPHES, "'").trim().replace(/\s+/g, ' ');

/** Nicknames are unique within the family, ignoring case. */
export const nicknameKey = (nickname: string) => normalizeNickname(nickname).toLowerCase();

const CONTROL_CHARS = /[\p{Cc}‪-‮⁦-⁩]/gu;

/** Interests are stored comma-joined, so a comma can't be part of one (REG 4.7). */
export const normalizeInterest = (interest: string) =>
  interest.replace(CONTROL_CHARS, '').replace(/,/g, ' ').trim().replace(/\s+/g, ' ');

export interface ChildDraft {
  avatar_id: string;
  nickname: string;
  birth_year: number | null;
  gender: Gender | null;
  interests: string[];
}

/** A form the parent hasn't touched yet. The preselected figure doesn't count. */
export const isPristine = (child: ChildDraft) =>
  !child.nickname.trim() && child.birth_year === null && child.gender === null && child.interests.length === 0;

export interface ChildErrors {
  nickname?: Extract<ErrorId, 'E40' | 'E41' | 'E46'>;
  birth_year?: Extract<ErrorId, 'E42'>;
}

/**
 * Checks each form against the rules and the family's nicknames. Untouched
 * forms are skipped, so an extra empty form never blocks saving.
 */
export function validateChildren(forms: ChildDraft[], familyNicknames: string[], rules: ChildRules): ChildErrors[] {
  const taken = new Set(familyNicknames.map(nicknameKey));
  return forms.map((form) => {
    if (isPristine(form)) return {};
    const errors: ChildErrors = {};
    const nickname = normalizeNickname(form.nickname);
    const length = [...nickname].length;
    if (length < rules.nickname_min || length > rules.nickname_max) {
      errors.nickname = 'E40';
    } else if (!NICKNAME_PATTERN.test(nickname)) {
      errors.nickname = 'E46';
    } else {
      const key = nicknameKey(nickname);
      if (taken.has(key)) errors.nickname = 'E41';
      taken.add(key);
    }
    const year = form.birth_year;
    if (year === null || year < rules.birth_year_min || year > rules.birth_year_max) errors.birth_year = 'E42';
    return errors;
  });
}

export const hasErrors = (errors: ChildErrors[]) => errors.some((e) => e.nickname || e.birth_year);

/** The picker lists this year −1 down to this year −12; only part of it is supported. */
export function birthYearOptions(now = new Date()): number[] {
  const year = currentYear(now);
  return Array.from({ length: 12 }, (_, i) => year - 1 - i);
}
