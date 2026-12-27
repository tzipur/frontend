import { describe, expect, it } from 'vitest';
import type { StorySummary } from '../api/stories';
import {
  applyView, cleanTag, DEFAULT_VIEW, filterStories, isViewActive, matchesQuery, normalizeText, sameTag, sortStories, tagCounts, tagLength,
} from './libraryView';

const story = (id: string, extra: Partial<StorySummary> = {}): StorySummary => ({
  story_id: id,
  title: `סיפור ${id}`,
  created_at: '2026-12-01T10:00:00Z',
  created_for: null,
  cover_image_url: null,
  read_count: 0,
  last_read_at: null,
  is_favorite: false,
  labels: [],
  ...extra,
});
const ids = (stories: StorySummary[]) => stories.map((each) => each.story_id);

describe('normalizeText (LIB 2.4)', () => {
  it('drops nikud and cantillation, lower-cases, and trims and collapses spaces', () => {
    expect(normalizeText('  שָׁלוֹם   Big\tDay ')).toBe('שלום big day');
    expect(normalizeText('בְּרֵאשִׁ֖ית')).toBe('בראשית');
  });

  it('compares composed and decomposed letters alike', () => {
    expect(normalizeText('e\u0301')).toBe(normalizeText('\u00e9'));
  });
});

describe('search', () => {
  it('matches the title or any tag, as a substring', () => {
    const one = story('1', { title: 'נועה והחושך', labels: ['Sleep'] });
    expect(matchesQuery(one, 'חוֹשֶׁךְ')).toBe(true);
    expect(matchesQuery(one, 'sle')).toBe(true);
    expect(matchesQuery(one, 'גן')).toBe(false);
    expect(matchesQuery(one, '   ')).toBe(true);
  });
});

describe('filter', () => {
  const stories = [
    story('1', { is_favorite: true, labels: ['שינה'] }),
    story('2', { labels: ['גן', 'Sleep'] }),
    story('3', { is_favorite: true }),
  ];

  it('favorites only AND any of the chosen tags', () => {
    expect(ids(filterStories(stories, { ...DEFAULT_VIEW, favoritesOnly: true }))).toEqual(['1', '3']);
    expect(ids(filterStories(stories, { ...DEFAULT_VIEW, tags: ['שינה', 'sleep'] }))).toEqual(['1', '2']);
    expect(ids(filterStories(stories, { ...DEFAULT_VIEW, tags: ['גן'], favoritesOnly: true }))).toEqual([]);
  });
});

describe('sort', () => {
  const stories = [
    story('a', { title: 'סיפור 10', created_at: '2026-12-02T00:00:00Z', read_count: 3 }),
    story('b', { title: 'סיפור 2', created_at: '2026-12-03T00:00:00Z', read_count: 3 }),
    story('c', { title: 'אגדה', created_at: '2026-12-01T00:00:00Z', read_count: 9 }),
  ];

  it('newest first, oldest first, most read then newest, and א–ב with numbers in order', () => {
    expect(ids(sortStories(stories, 'newest'))).toEqual(['b', 'a', 'c']);
    expect(ids(sortStories(stories, 'oldest'))).toEqual(['c', 'a', 'b']);
    expect(ids(sortStories(stories, 'mostRead'))).toEqual(['c', 'b', 'a']);
    expect(ids(sortStories(stories, 'title'))).toEqual(['c', 'b', 'a']);
  });

  it('does not change the list it was given', () => {
    sortStories(stories, 'oldest');
    expect(ids(stories)).toEqual(['a', 'b', 'c']);
  });

  it('applyView filters, then sorts', () => {
    expect(ids(applyView(stories, { ...DEFAULT_VIEW, query: 'סיפור', sort: 'oldest' }))).toEqual(['a', 'b']);
  });
});

describe('isViewActive', () => {
  it('is off for the default view and a blank search, on for anything else', () => {
    expect(isViewActive(DEFAULT_VIEW)).toBe(false);
    expect(isViewActive({ ...DEFAULT_VIEW, query: '  ' })).toBe(false);
    expect(isViewActive({ ...DEFAULT_VIEW, query: 'x' })).toBe(true);
    expect(isViewActive({ ...DEFAULT_VIEW, sort: 'oldest' })).toBe(true);
    expect(isViewActive({ ...DEFAULT_VIEW, favoritesOnly: true })).toBe(true);
    expect(isViewActive({ ...DEFAULT_VIEW, tags: ['גן'] })).toBe(true);
  });
});

describe('tagCounts', () => {
  it('counts each tag once per story, most used first, spellings that normalise alike together', () => {
    const stories = [
      story('1', { labels: ['גן', 'Sleep'] }),
      story('2', { labels: ['sleep', 'משפחה'] }),
      story('3', { labels: ['גן'] }),
      story('4', { labels: ['SLEEP'] }),
    ];
    expect(tagCounts(stories)).toEqual([
      { tag: 'Sleep', count: 3 },
      { tag: 'גן', count: 2 },
      { tag: 'משפחה', count: 1 },
    ]);
  });
});

describe('tags as the backend keeps them (4.3)', () => {
  it('cleans control characters and spaces, and counts characters', () => {
    expect(cleanTag(' a\u0007 \u00a0b\n')).toBe('a b');
    expect(tagLength('😀ab')).toBe(3);
  });

  it('the same tag ignores case', () => {
    expect(sameTag('Sleep', ' sleep ')).toBe(true);
    expect(sameTag('שינה', 'שינה ')).toBe(true);
    expect(sameTag('שינה', 'גן')).toBe(false);
  });
});
