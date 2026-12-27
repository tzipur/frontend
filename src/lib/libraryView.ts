import type { StorySummary } from '../api/stories';

/**
 * Search, sort and filter on the library (05) and a shelf (06), all in the app
 * on the cached list (LIB 2.4). Nothing is sent to the backend.
 */

export type SortKey = 'newest' | 'oldest' | 'mostRead' | 'title';
export const SORT_KEYS: SortKey[] = ['newest', 'oldest', 'mostRead', 'title'];

/** What sheet 19 sets. */
export interface ViewFilters {
  sort: SortKey;
  favoritesOnly: boolean;
  /** Tags as the parent sees them; matched after normalising. */
  tags: string[];
}

export interface LibraryView extends ViewFilters {
  /** The search, as typed. */
  query: string;
}

export const DEFAULT_FILTERS: ViewFilters = { sort: 'newest', favoritesOnly: false, tags: [] };
export const DEFAULT_VIEW: LibraryView = { query: '', ...DEFAULT_FILTERS };

/** Nikud and cantillation (U+0591–U+05C7). */
const MARKS = /[\u0591-\u05C7]/g;

/** Both sides of a search: Unicode NFC, no nikud or cantillation, lower case, spaces trimmed and collapsed (2.4). */
export const normalizeText = (text: string) =>
  text.normalize('NFC').replace(MARKS, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** The search matches the title or any tag, as a substring. */
export function matchesQuery(story: StorySummary, query: string): boolean {
  const wanted = normalizeText(query);
  if (!wanted) return true;
  return normalizeText(story.title ?? '').includes(wanted)
    || (story.labels ?? []).some((label) => normalizeText(label).includes(wanted));
}

/** Search, favorites only, and any of the chosen tags, combined with AND. */
export function filterStories(stories: StorySummary[], view: LibraryView): StorySummary[] {
  const tags = new Set(view.tags.map(normalizeText));
  return stories.filter((story) =>
    matchesQuery(story, view.query)
    && (!view.favoritesOnly || story.is_favorite)
    && (tags.size === 0 || (story.labels ?? []).some((label) => tags.has(normalizeText(label)))));
}

const collator = new Intl.Collator('he', { numeric: true });
const time = (story: StorySummary) => Date.parse(story.created_at) || 0;
// Ties keep the list's order (sort is stable).
const newestFirst = (a: StorySummary, b: StorySummary) => time(b) - time(a);

const ORDERS: Record<SortKey, (a: StorySummary, b: StorySummary) => number> = {
  newest: newestFirst,
  oldest: (a, b) => -newestFirst(a, b),
  mostRead: (a, b) => (b.read_count ?? 0) - (a.read_count ?? 0) || newestFirst(a, b),
  title: (a, b) => collator.compare(a.title ?? '', b.title ?? '') || newestFirst(a, b),
};

export const sortStories = (stories: StorySummary[], sort: SortKey) => [...stories].sort(ORDERS[sort]);

/** What 05 or 06 shows: the stories that match, in the order chosen. */
export const applyView = (stories: StorySummary[], view: LibraryView) => sortStories(filterStories(stories, view), view.sort);

/** A search, a filter or a sort other than the default (on 05 it swaps the shelves for one grid of results). */
export const isViewActive = (view: LibraryView) =>
  normalizeText(view.query) !== '' || view.sort !== DEFAULT_FILTERS.sort || view.favoritesOnly || view.tags.length > 0;

export interface TagCount {
  /** The first spelling met. */
  tag: string;
  count: number;
}

/** The tags in use, most used first, then by name; spellings that normalise alike count as one. */
export function tagCounts(stories: StorySummary[]): TagCount[] {
  const counts = new Map<string, TagCount>();
  for (const story of stories) {
    const own = new Set<string>();
    for (const label of story.labels ?? []) {
      const key = normalizeText(label);
      if (own.has(key)) continue;
      own.add(key);
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { tag: label, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || collator.compare(a.tag, b.tag));
}

export const MAX_TAGS = 5;
export const MAX_TAG_LENGTH = 20;

/** A tag as the backend keeps it: control characters out, spaces trimmed and collapsed, NFC (LIB 4.3). */
export const cleanTag = (text: string) =>
  // eslint-disable-next-line no-control-regex
  text.normalize('NFC').replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim();

/** Its length as the backend counts it: in characters, not UTF-16 units. */
export const tagLength = (tag: string) => [...tag].length;

/** The same tag on a story, ignoring case, as the backend does (LIB 4.3). */
export const sameTag = (a: string, b: string) => cleanTag(a).toLowerCase() === cleanTag(b).toLowerCase();
