import { describe, expect, it } from 'vitest';
import { countInList, moveInList, replaceInList, saveInList } from './libraryCache';
import type { LibraryList } from './stories';

const saved = (id: string, created_at: string, created_for: string | null = null) => ({
  story_id: id, title: id, created_at, created_for, cover_image_url: null, read_count: 1, last_read_at: null,
});
const ready = (id: string, created_at: string) => ({
  ...saved(id, created_at), read_count: 2, expires_at: '2026-12-30T00:00:00Z', edits_left: null,
});
const list = (): LibraryList => ({
  stories: [saved('a', '2026-12-10T00:00:00Z', 'c1'), saved('b', '2026-12-01T00:00:00Z')],
  ready: [ready('r', '2026-12-05T00:00:00Z')],
});

describe('libraryCache', () => {
  it('a saved ready story moves to its shelf, in date order', () => {
    const next = saveInList(list(), 'r', 'c2');
    expect(next.ready).toEqual([]);
    expect(next.stories.map((story) => story.story_id)).toEqual(['a', 'r', 'b']);
    expect(next.stories[1]).toMatchObject({ created_for: 'c2', read_count: 2, last_read_at: null });
  });

  it('a save of a story already on a shelf (a retry) only updates its shelf', () => {
    const next = saveInList(list(), 'b', 'c1');
    expect(next.stories.map((story) => story.created_for)).toEqual(['c1', 'c1']);
    expect(next.ready).toHaveLength(1);
  });

  it('a move changes only that story', () => {
    const before = list();
    const next = moveInList(before, 'a', null);
    expect(next.stories[0].created_for).toBeNull();
    expect(next.stories[1]).toBe(before.stories[1]);
    expect(next.ready).toBe(before.ready);
  });

  it("the server's row replaces the story's", () => {
    const row = { ...saved('a', '2026-12-10T00:00:00Z', 'c3'), title: 'new' };
    expect(replaceInList(list(), row).stories[0]).toBe(row);
  });

  it('a counted read updates the story wherever it is', () => {
    expect(countInList(list(), 'r', 3).ready[0].read_count).toBe(3);
    expect(countInList(list(), 'b', 5).stories[1].read_count).toBe(5);
  });

  it('leaves the list alone for a story it does not hold', () => {
    const before = list();
    expect(moveInList(before, 'x', 'c1').stories).toEqual(before.stories);
    expect(countInList(before, 'x', 9)).toEqual(before);
  });
});
