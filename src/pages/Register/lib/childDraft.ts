import type { ChildrenList, Gender, NewChild } from '../../../api/registration';
import { firstFreeFigure, type ChildRules } from '../../../lib/children';
import { isPristine, normalizeInterest, normalizeNickname, type ChildDraft } from './validation';

const GENDERS: readonly unknown[] = ['boy', 'girl', 'other'] satisfies Gender[];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const cut = (text: string, max: number) => [...text].slice(0, max).join('').trim();

export const emptyChild = (avatar_id: string): ChildDraft => ({
  avatar_id,
  nickname: '',
  birth_year: null,
  gender: null,
  interests: [],
});

/** How many more children the family can add (KIDS 2.4). */
export const freeSlots = (list: ChildrenList) => Math.max(0, list.rules.max_children - list.children.length);

/**
 * Adds interests to a list: cleaned, cut to the length limit, without
 * repeats (ignoring case) and up to the count limit. Returns the same array
 * when nothing was added.
 */
export function addInterests(current: string[], raws: string[], rules: ChildRules): string[] {
  const next = [...current];
  for (const raw of raws) {
    const item = cut(normalizeInterest(raw), rules.interest_max_len);
    if (!item || next.length >= rules.max_interests) continue;
    if (next.some((existing) => existing.toLowerCase() === item.toLowerCase())) continue;
    next.push(item);
  }
  return next.length === current.length ? current : next;
}

/**
 * Rebuilds the step 4 forms from the device draft. The draft is device
 * storage, so every field is checked again: values the screen couldn't have
 * made are dropped, and untouched forms aren't restored. Always returns at
 * least one form while the family has room.
 */
export function restoreDraft(raw: unknown[] | null, list: ChildrenList, years: number[]): ChildDraft[] {
  const { rules, avatar_ids: ids } = list;
  const slots = freeSlots(list);
  const used = list.children.map((child) => child.avatar_id);
  const forms: ChildDraft[] = [];
  for (const item of raw ?? []) {
    if (forms.length >= slots) break;
    if (!isRecord(item)) continue;
    const taken = [...used, ...forms.map((form) => form.avatar_id)];
    const draft: ChildDraft = {
      avatar_id:
        typeof item.avatar_id === 'string' && ids.includes(item.avatar_id)
          ? item.avatar_id
          : firstFreeFigure(ids, taken),
      nickname: typeof item.nickname === 'string' ? cut(item.nickname.normalize('NFC'), rules.nickname_max) : '',
      birth_year: typeof item.birth_year === 'number' && years.includes(item.birth_year) ? item.birth_year : null,
      gender: GENDERS.includes(item.gender) ? (item.gender as Gender) : null,
      interests: Array.isArray(item.interests)
        ? addInterests([], item.interests.filter((i): i is string => typeof i === 'string'), rules)
        : [],
    };
    if (!isPristine(draft)) forms.push(draft);
  }
  if (forms.length === 0 && slots > 0) forms.push(emptyChild(firstFreeFigure(ids, used)));
  return forms;
}

/** The 4.7 body for one form that passed validation. Gender is left out when not chosen. */
export function toNewChild(form: ChildDraft): NewChild {
  return {
    child_nickname: normalizeNickname(form.nickname),
    birth_year: form.birth_year as number,
    ...(form.gender ? { gender: form.gender } : {}),
    avatar_id: form.avatar_id,
    interests: form.interests.map(normalizeInterest).filter(Boolean),
  };
}
