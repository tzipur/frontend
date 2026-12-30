import type { AgeGroup, StoryOptions } from '../../../api/stories';

/**
 * GEN 2.3: the age group an age falls in. Outside every group, the nearest one
 * (the younger on a tie), as the server works it out. No groups: undefined.
 */
export function groupForAge(groups: AgeGroup[], age: number): AgeGroup | undefined {
  const distance = (group: AgeGroup) => Math.max(group.min_age - age, age - group.max_age, 0);
  return groups.reduce<AgeGroup | undefined>(
    (best, group) => (best === undefined || distance(group) < distance(best) ? group : best),
    undefined,
  );
}

/** A child's age this year, or null when the birth year is unknown (stored as 0). */
export function ageOf(birthYear: number, now = new Date()): number | null {
  return birthYear > 0 ? now.getFullYear() - birthYear : null;
}

function defaultGroup(options: StoryOptions): AgeGroup | undefined {
  return options.age_groups.find((group) => group.id === options.default_age_group);
}

/** GEN 2.3: a child's story is for the child's group. No birth year: the default group. */
export function childGroup(options: StoryOptions, birthYear: number | null, now = new Date()): AgeGroup | undefined {
  const age = birthYear === null ? null : ageOf(birthYear, now);
  return (age === null ? undefined : groupForAge(options.age_groups, age)) ?? defaultGroup(options);
}

/**
 * GEN 3.2: a general story is for the group the parent chose. Until they
 * choose, the group of the family's average age, counting the children whose
 * birth year is known. None known: the default group.
 */
export function generalGroup(options: StoryOptions, chosenId: string | null, birthYears: number[], now = new Date()): AgeGroup | undefined {
  const chosen = options.age_groups.find((group) => group.id === chosenId);
  if (chosen) return chosen;
  const ages = birthYears.map((year) => ageOf(year, now)).filter((age): age is number => age !== null);
  if (ages.length === 0) return defaultGroup(options);
  const average = Math.round(ages.reduce((sum, age) => sum + age, 0) / ages.length);
  return groupForAge(options.age_groups, average) ?? defaultGroup(options);
}
