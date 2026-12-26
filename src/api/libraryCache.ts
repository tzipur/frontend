import type { LibraryList, StorySummary } from './stories';

/**
 * The cached library list (LIB 2.6) changes in place after a save, a move or a
 * counted read, with no new fetch. These are the pure steps; the mutations in
 * mutations.ts apply them to every cached copy.
 */

/** Saved stories newest first, as the server lists them. */
const byNewest = (a: StorySummary, b: StorySummary) =>
  b.created_at.localeCompare(a.created_at) || b.story_id.localeCompare(a.story_id);

/** A ready story was saved (LIB 2.3 step 4): its card leaves "ready to read" for its shelf. */
export function saveInList(list: LibraryList, storyId: string, createdFor: string | null): LibraryList {
  const ready = list.ready.find((story) => story.story_id === storyId);
  if (!ready) {
    // Already on a shelf (a retry): the answer still says where it is.
    return moveInList(list, storyId, createdFor);
  }
  const saved: StorySummary = {
    story_id: ready.story_id,
    title: ready.title,
    created_for: createdFor,
    created_at: ready.created_at,
    cover_image_url: ready.cover_image_url,
    read_count: ready.read_count,
    last_read_at: null,
  };
  return {
    stories: [...list.stories, saved].sort(byNewest),
    ready: list.ready.filter((story) => story.story_id !== storyId),
  };
}

/** A saved story changed shelves (LIB 4.3). */
export function moveInList(list: LibraryList, storyId: string, createdFor: string | null): LibraryList {
  return {
    ...list,
    stories: list.stories.map((story) => (story.story_id === storyId ? { ...story, created_for: createdFor } : story)),
  };
}

/** The server's answer to a move replaces the story's row. */
export function replaceInList(list: LibraryList, summary: StorySummary): LibraryList {
  return {
    ...list,
    stories: list.stories.map((story) => (story.story_id === summary.story_id ? summary : story)),
  };
}

/** A read was counted (LIB 4.6): the card takes the new count, so a ready card offers שמירה. */
export function countInList(list: LibraryList, storyId: string, readCount: number): LibraryList {
  const withCount = <T extends { story_id: string; read_count: number }>(story: T): T =>
    story.story_id === storyId ? { ...story, read_count: readCount } : story;
  return { stories: list.stories.map(withCount), ready: list.ready.map(withCount) };
}
