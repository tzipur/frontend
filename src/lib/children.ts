/**
 * The child figures and rules the app ships with (KIDS 2.4). GET
 * /users/me/children sends the same rules and ids; these are used when it fails.
 */

/** The placeholder set, in the order of the picker grid (KIDS-TBD1). */
export const FIGURE_IDS = ['lion', 'dolphin', 'fox', 'owl', 'turtle', 'rabbit', 'bear', 'unicorn'] as const;

const FIGURE_ART: Record<string, string> = {
  lion: '🦁',
  dolphin: '🐬',
  fox: '🦊',
  owl: '🦉',
  turtle: '🐢',
  rabbit: '🐰',
  bear: '🐻',
  unicorn: '🦄',
};
const DEFAULT_FIGURE_ART = '🐦';

const isKnownFigure = (id: string | null | undefined): id is string => !!id && Object.hasOwn(FIGURE_ART, id);

/** The art for a figure id; unknown or missing ids show the default figure. */
export const figureArt = (id: string | null | undefined) => (isKnownFigure(id) ? FIGURE_ART[id] : DEFAULT_FIGURE_ART);

/** The i18n key of a figure's name, read out by screen readers. */
export const figureNameKey = (id: string | null | undefined) =>
  `children.figures.${isKnownFigure(id) ? id : 'default'}`;

/** The first id nobody uses yet, or the first id when all are taken. */
export function firstFreeFigure(ids: readonly string[], used: Iterable<string | null | undefined>): string {
  const taken = new Set(used);
  return ids.find((id) => !taken.has(id)) ?? ids[0] ?? FIGURE_IDS[0];
}

export interface ChildRules {
  max_children: number;
  nickname_min: number;
  nickname_max: number;
  max_interests: number;
  interest_max_len: number;
  birth_year_min: number;
  birth_year_max: number;
}

/** The year in Israel, where the server computes the birth-year range (KIDS-LCK8). */
export function currentYear(now = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', year: 'numeric' }).format(now));
}

/** Ages 4 to 9: birth years from this year −9 to this year −4. */
export function defaultChildRules(now = new Date()): ChildRules {
  const year = currentYear(now);
  return {
    max_children: 5,
    nickname_min: 2,
    nickname_max: 30,
    max_interests: 3,
    interest_max_len: 30,
    birth_year_min: year - 9,
    birth_year_max: year - 4,
  };
}
