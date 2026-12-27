import { describe, expect, it } from 'vitest';
import { canSave, daysLeft, groupShelves, readyStoryPath, shelfChildOf, shelfDate } from './shelves';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-26T12:00:00Z');
const story = (id: string, created_for: string | null) => ({
  story_id: id, title: id, created_at: '2026-12-01T00:00:00Z', created_for, read_count: 0, last_read_at: null,
  is_favorite: false, labels: [],
});
const child = (id: string) => ({ child_user_id: id, child_nickname: id, avatar_id: null });

describe('shelves', () => {
  it("groups stories by active child, in the children's order, the rest on the general shelf", () => {
    const { childShelves, general } = groupShelves(
      [story('1', 'c2'), story('2', null), story('3', 'c1'), story('4', 'gone'), story('5', 'c2')],
      [child('c1'), child('c2'), child('c3')],
    );
    expect(childShelves.map((shelf) => [shelf.child?.child_user_id, shelf.stories.map((s) => s.story_id)])).toEqual([
      ['c1', ['3']], ['c2', ['1', '5']], ['c3', []],
    ]);
    expect(general.child).toBeNull();
    expect(general.stories.map((s) => s.story_id)).toEqual(['2', '4']);
  });

  it('finds the active child a story belongs to', () => {
    expect(shelfChildOf('c1', [child('c1')])?.child_user_id).toBe('c1');
    expect(shelfChildOf('gone', [child('c1')])).toBeNull();
    expect(shelfChildOf(null, [child('c1')])).toBeNull();
    expect(shelfChildOf(undefined, [])).toBeNull();
  });

  it('counts whole days left, rounding up, at least one', () => {
    expect(daysLeft({ expires_at: new Date(NOW + 4.2 * DAY).toISOString() }, NOW)).toBe(5);
    expect(daysLeft({ expires_at: new Date(NOW + 7 * DAY).toISOString() }, NOW)).toBe(7);
    expect(daysLeft({ expires_at: new Date(NOW + 60_000).toISOString() }, NOW)).toBe(1);
    expect(daysLeft({ expires_at: new Date(NOW - DAY).toISOString() }, NOW)).toBe(1);
  });

  it('offers saving once the story was read to the end', () => {
    expect(canSave({ read_count: 0 })).toBe(false);
    expect(canSave({ read_count: 1 })).toBe(true);
  });

  it('opens the preview while the request is open, otherwise the reader', () => {
    expect(readyStoryPath({ story_id: 's', edits_left: 0 })).toBe('/preview/s');
    expect(readyStoryPath({ story_id: 's', edits_left: null })).toBe('/read/s');
    expect(readyStoryPath({ story_id: 's' } as never)).toBe('/read/s');
  });

  it('dates a card without the year this year, and with it otherwise', () => {
    const now = new Date('2026-12-26T12:00:00Z');
    expect(shelfDate('2026-09-12T10:00:00Z', 'en-US', now)).toBe('Sep 12');
    expect(shelfDate('2025-09-12T10:00:00Z', 'en-US', now)).toBe('Sep 12, 2025');
  });
});
