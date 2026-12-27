import { describe, expect, it } from 'vitest';
import i18n from '../../../i18n';
import type { FamilyChild } from '../../../api/registration';
import { ageText, genderForm, removalText, rowDetails } from './childText';

const t = i18n.t.bind(i18n);
const NOW = new Date('2026-12-27T10:00:00Z');
const child = (gender: FamilyChild['gender'], interests: string[] = []): FamilyChild =>
  ({ child_user_id: 'c-1', child_nickname: 'נועה', birth_year: 2020, gender, avatar_id: 'fox', interests });

describe('childText (KIDS 3.1, 3.3)', () => {
  it('picks the wording by gender, neutral for אחר and none', () => {
    expect(genderForm('boy')).toBe('boy');
    expect(genderForm('girl')).toBe('girl');
    expect(genderForm('other')).toBe('other');
    expect(genderForm(null)).toBe('other');
  });

  it('writes the age from the birth year', () => {
    expect(ageText(t, child('girl'), NOW)).toBe(t('children.age.girl', { age: 6 }));
    expect(ageText(t, child(null), NOW)).toBe(t('children.age.other', { age: 6 }));
  });

  it('adds the interests to the row', () => {
    expect(rowDetails(t, child('girl', ['ציור', 'דינוזאורים']), NOW)).toBe(`${t('children.age.girl', { age: 6 })} · ציור, דינוזאורים`);
    expect(rowDetails(t, child('girl'), NOW)).toBe(t('children.age.girl', { age: 6 }));
  });

  it('asks about the stories only when there are some', () => {
    expect(removalText(t, child('girl'), 0).question).toBeNull();
    expect(removalText(t, child('girl'), 3).question).toBe(t('children.remove.question.girl', { count: 3 }));
    expect(removalText(t, child('boy'), null).question).toBe(t('children.remove.questionUnknown.boy'));
    expect(removalText(t, child('girl'), 1).body).toBe(t('children.remove.body.girl', { name: 'נועה' }));
  });
});
