import { describe, expect, it } from 'vitest';
import type { StoryOptions } from '../../../api/stories';
import { ageOf, childGroup, generalGroup, groupForAge } from './storyLength';

const options: StoryOptions = {
  age_groups: [
    { id: '4-5', min_age: 4, max_age: 5, chapters: 5 },
    { id: '6-7', min_age: 6, max_age: 7, chapters: 7 },
    { id: '8-9', min_age: 8, max_age: 9, chapters: 10 },
  ],
  chapter_counts: [5, 7, 10],
  default_age_group: '6-7',
  guest: { age_group: '6-7', chapters: 5 },
};
const NOW = new Date(2026, 11, 30);

describe('story length (GEN 2.3, 3.2)', () => {
  it.each([[4, '4-5'], [5, '4-5'], [6, '6-7'], [7, '6-7'], [8, '8-9'], [9, '8-9'], [2, '4-5'], [12, '8-9']])(
    'an age of %i falls in group %s, the nearest outside them all',
    (age, id) => expect(groupForAge(options.age_groups, age)?.id).toBe(id),
  );

  it('works out the age from the birth year, and none from an unknown one', () => {
    expect(ageOf(2019, NOW)).toBe(7);
    expect(ageOf(0, NOW)).toBeNull();
  });

  it("a child's group comes from the birth year; none known, the default group", () => {
    expect(childGroup(options, 2018, NOW)?.id).toBe('8-9');
    expect(childGroup(options, 0, NOW)?.id).toBe('6-7');
    expect(childGroup(options, null, NOW)?.id).toBe('6-7');
  });

  it('a general story takes the chosen group', () => {
    expect(generalGroup(options, '4-5', [2018], NOW)?.id).toBe('4-5');
  });

  it("until one is chosen, the family's average age, counting known birth years only", () => {
    // Ages 4 and 9: an average of 6.5, rounded to 7.
    expect(generalGroup(options, null, [2022, 2017, 0], NOW)?.id).toBe('6-7');
    expect(generalGroup(options, null, [2022, 2021], NOW)?.id).toBe('4-5');
    expect(generalGroup(options, null, [], NOW)?.id).toBe('6-7');
    expect(generalGroup(options, null, [0], NOW)?.id).toBe('6-7');
  });
});
