import { describe, expect, it } from 'vitest';
import type { ChildrenList, FamilyChild } from '../../../api/registration';
import { defaultChildRules } from '../../../lib/children';
import { addInterests, emptyChild, freeSlots, restoreDraft, toNewChild } from './childDraft';

const rules = defaultChildRules(new Date('2026-06-01T12:00:00Z'));
const years = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014];
const ids = ['lion', 'fox', 'owl'];

const familyChild = (child_nickname: string, avatar_id: string | null): FamilyChild => ({
  child_user_id: `id-${child_nickname}`,
  child_nickname,
  birth_year: 2019,
  gender: null,
  avatar_id,
  interests: [],
});

const list = (children: FamilyChild[] = [], overrides: Partial<ChildrenList['rules']> = {}): ChildrenList => ({
  children,
  rules: { ...rules, ...overrides },
  avatar_ids: ids,
});

describe('freeSlots', () => {
  it('is the limit minus the family', () => {
    expect(freeSlots(list([familyChild('a', 'lion'), familyChild('b', 'fox')]))).toBe(3);
  });

  it('never goes below zero', () => {
    expect(freeSlots(list([familyChild('a', 'lion'), familyChild('b', 'fox')], { max_children: 1 }))).toBe(0);
  });
});

describe('addInterests', () => {
  it('adds cleaned interests', () => {
    expect(addInterests([], ['  ציור ', 'חלל\u0007'], rules)).toEqual(['ציור', 'חלל']);
  });

  it('skips repeats, ignoring case', () => {
    expect(addInterests(['Lego'], ['lego', 'LEGO'], rules)).toEqual(['Lego']);
  });

  it('stops at the count limit', () => {
    expect(addInterests(['a1'], ['b2', 'c3', 'd4'], rules)).toEqual(['a1', 'b2', 'c3']);
  });

  it('cuts to the length limit by characters', () => {
    const [item] = addInterests([], ['😀'.repeat(35)], rules);
    expect([...item]).toHaveLength(30);
  });

  it('returns the same array when nothing was added', () => {
    const current = ['ציור'];
    expect(addInterests(current, ['', '  ', 'ציור', ','], rules)).toBe(current);
  });
});

describe('restoreDraft', () => {
  it('gives one empty form with a free figure when there is no draft', () => {
    expect(restoreDraft(null, list([familyChild('a', 'lion')]), years)).toEqual([emptyChild('fox')]);
  });

  it('gives no form when the family is full', () => {
    expect(restoreDraft([{ nickname: 'נועה' }], list([familyChild('a', 'lion')], { max_children: 1 }), years)).toEqual([]);
  });

  it('restores valid fields', () => {
    const raw = [{ avatar_id: 'owl', nickname: 'נועה', birth_year: 2020, gender: 'girl', interests: ['ציור'] }];
    expect(restoreDraft(raw, list(), years)).toEqual([
      { avatar_id: 'owl', nickname: 'נועה', birth_year: 2020, gender: 'girl', interests: ['ציור'] },
    ]);
  });

  it('drops values the screen could not have made', () => {
    const raw = [
      {
        avatar_id: 'dragon',
        nickname: `<script>${'א'.repeat(40)}`,
        birth_year: 1990,
        gender: 'robot',
        interests: ['ציור', 7, { x: 1 }, 'ציור', 'חלל', 'ים', 'יער'],
      },
    ];
    const [form] = restoreDraft(raw, list([familyChild('a', 'lion')]), years);
    expect(form.avatar_id).toBe('fox');
    expect([...form.nickname]).toHaveLength(30);
    expect(form.birth_year).toBeNull();
    expect(form.gender).toBeNull();
    expect(form.interests).toEqual(['ציור', 'חלל', 'ים']);
  });

  it('skips records that are not objects and forms left untouched', () => {
    const raw = [null, 'x', [], 5, { avatar_id: 'owl', nickname: '  ' }, { nickname: 'איתי' }];
    const forms = restoreDraft(raw, list(), years);
    expect(forms).toHaveLength(1);
    expect(forms[0].nickname).toBe('איתי');
  });

  it('gives each restored form without a figure a different free one', () => {
    const forms = restoreDraft([{ nickname: 'אא' }, { nickname: 'בב' }], list([familyChild('a', 'lion')]), years);
    expect(forms.map((form) => form.avatar_id)).toEqual(['fox', 'owl']);
  });

  it('restores no more forms than the family has room for', () => {
    const raw = [{ nickname: 'אא' }, { nickname: 'בב' }, { nickname: 'גג' }];
    expect(restoreDraft(raw, list([], { max_children: 2 }), years)).toHaveLength(2);
  });
});

describe('toNewChild', () => {
  it('builds the 4.7 body and leaves out a gender that was not chosen', () => {
    expect(
      toNewChild({ avatar_id: 'fox', nickname: '  Noa   Lee ', birth_year: 2020, gender: null, interests: ['ציור'] }),
    ).toEqual({ child_nickname: 'Noa Lee', birth_year: 2020, avatar_id: 'fox', interests: ['ציור'] });
  });

  it('includes a chosen gender and cleans the interests', () => {
    expect(
      toNewChild({ avatar_id: 'owl', nickname: 'איתי', birth_year: 2019, gender: 'boy', interests: [' חלל ', ','] }),
    ).toEqual({ child_nickname: 'איתי', birth_year: 2019, gender: 'boy', avatar_id: 'owl', interests: ['חלל'] });
  });
});
