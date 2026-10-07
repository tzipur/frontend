import { describe, expect, it } from 'vitest';
import { currentYear, defaultChildRules, FIGURE_IDS, figureArt, figureNameKey, firstFreeFigure } from './children';

describe('figures', () => {
  it('has art and a name for every shipped id', () => {
    for (const id of FIGURE_IDS) {
      expect(figureArt(id)).not.toBe('🐦');
      expect(figureNameKey(id)).toBe(`children.figures.${id}`);
    }
  });

  it.each([[null], [undefined], [''], ['dragon'], ['toString'], ['__proto__']])(
    'shows the default figure for %s',
    (id) => {
      expect(figureArt(id)).toBe('🐦');
      expect(figureNameKey(id)).toBe('children.figures.default');
    },
  );
});

describe('firstFreeFigure', () => {
  it('returns the first id nobody uses', () => {
    expect(firstFreeFigure(['lion', 'fox', 'owl'], ['lion', null, 'owl'])).toBe('fox');
  });

  it('returns the first id when all are taken', () => {
    expect(firstFreeFigure(['lion', 'fox'], ['fox', 'lion'])).toBe('lion');
  });

  it('falls back to the first shipped figure when there are no ids', () => {
    expect(firstFreeFigure([], [])).toBe(FIGURE_IDS[0]);
  });
});

describe('currentYear', () => {
  it('uses the year in Israel', () => {
    // 22:30 UTC on 31 December is already 1 January in Jerusalem.
    expect(currentYear(new Date('2026-12-31T22:30:00Z'))).toBe(2027);
    expect(currentYear(new Date('2026-12-31T20:00:00Z'))).toBe(2026);
  });
});

describe('defaultChildRules', () => {
  it('allows ages 4 to 9 and the KIDS 2.4 limits', () => {
    expect(defaultChildRules(new Date('2026-06-01T12:00:00Z'))).toEqual({
      max_children: 5,
      nickname_min: 2,
      nickname_max: 30,
      max_interests: 3,
      interest_max_len: 30,
      birth_year_min: 2017,
      birth_year_max: 2022,
    });
  });
});
