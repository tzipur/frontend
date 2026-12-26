import type { ReadyStory, StorySummary } from '../api/stories';

/**
 * The library's shelves (LIB 3.2, 3.3): one per active child and the general
 * one, worked out in the app from the cached list (4.1) and children (KIDS 4.1).
 */

/** The address of the general shelf: /library/shelf/general. */
export const GENERAL_SHELF = 'general';

/** What a shelf needs to know about a child: the KIDS 4.1 row. */
export interface ShelfChild {
  child_user_id: string;
  child_nickname: string | null;
  avatar_id: string | null;
}

export interface Shelf {
  /** The child, or null for the general shelf. */
  child: ShelfChild | null;
  stories: StorySummary[];
}

/**
 * One shelf per active child, in the children's order, then the general shelf.
 * A story made for no child, or for a child who is no longer active, is on the
 * general shelf (LIB 3.2). Stories keep the list's order: newest first.
 */
export function groupShelves(stories: StorySummary[], children: ShelfChild[]): { childShelves: Shelf[]; general: Shelf } {
  const byChild = new Map(children.map((child) => [child.child_user_id, [] as StorySummary[]]));
  const general: StorySummary[] = [];
  for (const story of stories) {
    const shelf = story.created_for ? byChild.get(story.created_for) : undefined;
    (shelf ?? general).push(story);
  }
  return {
    childShelves: children.map((child) => ({ child, stories: byChild.get(child.child_user_id) ?? [] })),
    general: { child: null, stories: general },
  };
}

/** The active child a story's shelf belongs to, or null for the general shelf. */
export const shelfChildOf = (createdFor: string | null | undefined, children: ShelfChild[]) =>
  (createdFor && children.find((child) => child.child_user_id === createdFor)) || null;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days until a ready story is deleted, at least 1 while it is still listed (LIB 3.2). */
export function daysLeft(story: Pick<ReadyStory, 'expires_at'>, now = Date.now()): number {
  const left = Math.ceil((new Date(story.expires_at).getTime() - now) / DAY_MS);
  return Math.max(1, left);
}

/** A ready story offers שמירה once it was read to the end (LIB-LCK3). */
export const canSave = (story: Pick<ReadyStory, 'read_count'>) => story.read_count > 0;

/** A ready story opens the preview while its request is open (edits_left present), otherwise the reader (LIB 3.2). */
export const readyStoryPath = (story: Pick<ReadyStory, 'story_id' | 'edits_left'>) =>
  story.edits_left != null ? `/preview/${story.story_id}` : `/read/${story.story_id}`;

/** A shelf card's date: "12 בספט׳", with the year when it isn't this year (LIB 3.3). */
export function shelfDate(iso: string, locale: string, now = new Date()): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date);
}
