import type { TFunction } from 'i18next';
import type { FamilyChild, Gender } from '../../../api/registration';
import { currentYear } from '../../../lib/children';

/** Which wording a child takes: בן, בת, or the neutral one when no gender is chosen (KIDS 3.1). */
export const genderForm = (gender: Gender | null): 'boy' | 'girl' | 'other' =>
  gender === 'boy' || gender === 'girl' ? gender : 'other';

/** "בת 6", or "גיל 6" with no gender. The age is this year minus the birth year. */
export const ageText = (t: TFunction, child: Pick<FamilyChild, 'birth_year' | 'gender'>, now = new Date()) =>
  t(`children.age.${genderForm(child.gender)}`, { age: currentYear(now) - child.birth_year });

/** The row's second line: "בת 6 · ציור, דינוזאורים", or the age only. */
export const rowDetails = (t: TFunction, child: FamilyChild, now = new Date()) =>
  [ageText(t, child, now), child.interests.join(', ')].filter(Boolean).join(' · ');

/**
 * Dialog 15's text (KIDS 3.3): what is removed, then the question about the
 * stories. No stories: no question. An unknown count: the question without a number.
 */
export function removalText(t: TFunction, child: FamilyChild, stories: number | null) {
  const form = genderForm(child.gender);
  const name = child.child_nickname;
  const body = t(`children.remove.body.${form}`, { name });
  if (stories === 0) return { body, question: null };
  const question =
    stories === null
      ? t(`children.remove.questionUnknown.${form}`)
      : t(`children.remove.question.${form}`, { count: stories });
  return { body, question };
}
