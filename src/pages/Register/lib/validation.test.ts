import { describe, expect, it } from 'vitest';
import { defaultChildRules } from '../../../lib/children';
import {
  birthYearOptions,
  hasErrors,
  isPristine,
  hasForeignChars,
  isValidEmail,
  nicknameKey,
  normalizeEmail,
  normalizeInterest,
  normalizeNickname,
  passwordProblem,
  validateChildren,
  type ChildDraft,
} from './validation';

const NOW = new Date('2026-06-01T12:00:00Z');
const rules = defaultChildRules(NOW); // birth years 2017–2022

const child = (overrides: Partial<ChildDraft> = {}): ChildDraft => ({
  avatar_id: 'lion',
  nickname: 'נועה',
  birth_year: 2020,
  gender: null,
  interests: [],
  ...overrides,
});

describe('email', () => {
  it('normalizes by trimming and lower-casing', () => {
    expect(normalizeEmail('  Dana@Example.COM ')).toBe('dana@example.com');
  });

  it.each(['dana@example.com', '  Dana@Example.COM ', 'a.b+c@sub.example.co.il'])('accepts %s', (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each([
    '',
    'dana',
    'dana@example',
    '@example.com',
    'dana@.com',
    'da na@example.com',
    'dana@@example.com',
    'dana\u0000@example.com',
    `${'a'.repeat(250)}@b.co`,
  ])('rejects %j', (email) => {
    expect(isValidEmail(email)).toBe(false);
  });
});

describe('password', () => {
  /** All 32 symbols Supabase counts, which are all the ASCII symbols. */
  const SYMBOLS = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';

  it('lists 32 symbols', () => {
    expect(SYMBOLS).toHaveLength(32);
  });

  it.each(['Tzipur#2026', 'aB3$efgh', 'Zz9~Zz9~Zz9~Zz9~', `Aa1${SYMBOLS}`])(
    'accepts %s: English letters of both cases, a digit and a symbol',
    (password) => {
      expect(passwordProblem(password)).toBeNull();
    },
  );

  it.each([...SYMBOLS])('counts %s as a symbol', (symbol) => {
    expect(passwordProblem(`Tzipur2026${symbol}`)).toBeNull();
  });

  it.each([
    ['Hebrew letters', 'Tzipur#2026ש'],
    ['only Hebrew', 'שלום#שלום1'],
    ['a space', 'Tzipur #2026'],
    ['a leading space', ' Tzipur#2026'],
    ['a tab', 'Tzipur\t#2026'],
    ['a new line', 'Tzipur\n#2026'],
    ['an emoji', 'Tzipur#2026😀'],
    ['an accented letter', 'Tzipür#2026'],
    ['Cyrillic', 'Tzipur#2026Ж'],
    ['Arabic-Indic digits', 'Tzipur#٢٠٢٦'],
    ['a full-width letter', 'Tzipur#2026Ａ'],
    ['a non-breaking space', 'Tzipur\u00a0#2026'],
    ['a direction mark', 'Tzipur#2026\u200f'],
    ['a control character', 'Tzipur#2026\u007f'],
  ])('refuses %s with E32', (_, password) => {
    expect(hasForeignChars(password)).toBe(true);
    expect(passwordProblem(password)).toBe('E32');
  });

  it('checks the characters before the length', () => {
    expect(passwordProblem('א')).toBe('E32');
  });

  it('refuses fewer than 8 characters', () => {
    expect(passwordProblem('')).toBe('E30');
    expect(passwordProblem('aB3$efg')).toBe('E30');
    expect(passwordProblem('aB3$efgh')).toBeNull();
  });

  it.each([
    ['an uppercase letter', 'tzipur#2026'],
    ['a lowercase letter', 'TZIPUR#2026'],
    ['a digit', 'Tzipur#Bird'],
    ['a symbol', 'Tzipur2026'],
    ['anything but letters', 'TzipurBird'],
  ])('refuses a password without %s', (_, password) => {
    expect(passwordProblem(password)).toBe('E33');
  });

  it('finds nothing foreign in an empty or plain English password', () => {
    expect(hasForeignChars('')).toBe(false);
    expect(hasForeignChars('Tzipur#2026')).toBe(false);
  });
});

describe('normalizers', () => {
  it('composes, trims and collapses spaces in a nickname', () => {
    expect(normalizeNickname('  Noa \t  Lee ')).toBe('Noa Lee');
    expect(normalizeNickname('é')).toBe('é');
  });

  it('keys nicknames ignoring case and spacing', () => {
    expect(nicknameKey(' NOA  lee')).toBe(nicknameKey('noa lee'));
  });

  it('keeps a geresh or a curly apostrophe in a nickname as a plain apostrophe', () => {
    expect(normalizeNickname('ג׳וני')).toBe("ג'וני");
    expect(normalizeNickname('O’Brien')).toBe("O'Brien");
    expect(nicknameKey('ג׳וני')).toBe(nicknameKey("ג'וני"));
  });

  it('strips control and direction characters from interests and turns commas into spaces', () => {
    expect(normalizeInterest('‮דינו\u0007זאורים,  חלל ')).toBe('דינוזאורים חלל');
    expect(normalizeInterest(' , ')).toBe('');
  });
});

describe('isPristine', () => {
  it('ignores the preselected figure', () => {
    expect(isPristine(child({ avatar_id: 'fox', nickname: '  ', birth_year: null }))).toBe(true);
  });

  it.each([
    ['a nickname', { nickname: 'א' }],
    ['a year', { nickname: '', birth_year: 2020 }],
    ['a gender', { nickname: '', birth_year: null, gender: 'girl' as const }],
    ['an interest', { nickname: '', birth_year: null, interests: ['ציור'] }],
  ])('is false once it has %s', (_, overrides) => {
    expect(isPristine(child({ birth_year: null, ...overrides }))).toBe(false);
  });
});

describe('validateChildren', () => {
  it('passes valid forms', () => {
    const errors = validateChildren([child(), child({ nickname: 'Itai Cohen', birth_year: 2017 })], [], rules);
    expect(errors).toEqual([{}, {}]);
    expect(hasErrors(errors)).toBe(false);
  });

  it('skips untouched forms', () => {
    expect(validateChildren([child({ nickname: '', birth_year: null })], [], rules)).toEqual([{}]);
  });

  it.each([
    ['too short', 'א'],
    ['too long', 'א'.repeat(31)],
    ['too long, counting the apostrophes', "ג'".repeat(16)],
  ])('flags a nickname that is %s with E40', (_, nickname) => {
    expect(validateChildren([child({ nickname })], [], rules)[0].nickname).toBe('E40');
  });

  it.each([
    ["ז'וז'ו"],
    ["ג'ורג'"],
    ['ג׳וני'],
    ['אנה-מריה'],
    ["O'Brien"],
    ['Mary-Jane Lee'],
  ])('accepts the nickname %s', (nickname) => {
    expect(validateChildren([child({ nickname })], [], rules)[0].nickname).toBeUndefined();
  });

  it.each([
    ['made of digits', 'נועה2'],
    ['an emoji', 'נועה😀'],
    ['punctuation', 'נועה!'],
    ['an apostrophe first', "'נועה"],
    ['two apostrophes', "נו''עה"],
    ['a hyphen first', '-נועה'],
    ['a hyphen last', 'נועה-'],
    ['two hyphens', 'אנה--מריה'],
    ['a space next to a hyphen', 'אנה -מריה'],
    ['nikud', 'נוֹעָה'],
  ])('flags a nickname with %s with E46', (_, nickname) => {
    expect(validateChildren([child({ nickname })], [], rules)[0].nickname).toBe('E46');
  });

  it('measures the nickname after trimming', () => {
    expect(validateChildren([child({ nickname: '  נו  ' })], [], rules)[0].nickname).toBeUndefined();
  });

  it('flags a nickname the family already has with E41, ignoring case', () => {
    expect(validateChildren([child({ nickname: 'NOA' })], ['noa'], rules)[0].nickname).toBe('E41');
  });

  it('flags the second of two equal nicknames in the forms', () => {
    const errors = validateChildren([child({ nickname: 'Noa' }), child({ nickname: ' noa ' })], [], rules);
    expect(errors[0].nickname).toBeUndefined();
    expect(errors[1].nickname).toBe('E41');
  });

  it.each([
    ['missing', null],
    ['too recent', 2023],
    ['too old', 2016],
  ])('flags a birth year that is %s with E42', (_, birth_year) => {
    const errors = validateChildren([child({ birth_year })], [], rules);
    expect(errors[0].birth_year).toBe('E42');
    expect(hasErrors(errors)).toBe(true);
  });

  it('accepts the edge years', () => {
    const errors = validateChildren([child({ birth_year: 2017 }), child({ nickname: 'איתי', birth_year: 2022 })], [], rules);
    expect(hasErrors(errors)).toBe(false);
  });
});

describe('birthYearOptions', () => {
  it('lists last year down to 12 years ago', () => {
    const years = birthYearOptions(NOW);
    expect(years).toHaveLength(12);
    expect(years[0]).toBe(2025);
    expect(years.at(-1)).toBe(2014);
  });
});
