import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { DEFAULT_FILTERS, type LibraryView } from '../../lib/libraryView';
import type { ViewUpdate } from '../../lib/useLibraryView';

/** How long the search waits after the last key (LIB 2.4). */
export const SEARCH_DELAY_MS = 150;

interface Props {
  view: LibraryView;
  setView: (update: ViewUpdate) => void;
  placeholder: string;
  onFilters: () => void;
}

function RemoveChip({ label, icon, onRemove }: { label: string; icon?: ReactNode; onRemove: () => void }) {
  const { t } = useTranslation();
  return (
    <li>
      <button
        type="button"
        aria-label={t('library.filter.removeChip', { name: label })}
        className="flex min-h-12 items-center focus-visible:outline-none group"
        onClick={onRemove}
      >
        <span className="inline-flex h-7 items-center gap-1 rounded-full bg-tzipur-sky/12 px-2.5 text-[0.8rem] font-bold text-tzipur-sky-dark group-focus-visible:outline-2 group-focus-visible:outline-tzipur-sky">
          {icon}
          {label}
          <X aria-hidden="true" size={12} strokeWidth={3} />
        </span>
      </button>
    </li>
  );
}

/**
 * The search field and the filter button over the library (05) and a shelf
 * (06), then the filters in force as chips; ✕ removes one (LIB 3.3).
 */
export default function LibraryToolbar({ view, setView, placeholder, onFilters }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState(view.query);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = window.setTimeout(() => setView((before) => (before.query === text ? before : { ...before, query: text })), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text, setView]);

  const chips = view.favoritesOnly || view.tags.length > 0 || view.sort !== DEFAULT_FILTERS.sort;
  return (
    <div className="flex flex-col">
      <div className="flex gap-2">
        <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-tzipur-border bg-tzipur-surface px-3 text-tzipur-muted focus-within:border-tzipur-sky">
          <Search aria-hidden="true" size={17} className="shrink-0" />
          <span className="sr-only">{placeholder}</span>
          <input
            type="search"
            value={text}
            placeholder={placeholder}
            enterKeyHint="search"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-sm text-tzipur-brown outline-none placeholder:text-tzipur-muted"
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <button
          type="button"
          aria-label={t('library.filter.title')}
          aria-haspopup="dialog"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-tzipur-border bg-tzipur-surface text-tzipur-sky focus-visible:outline-2 focus-visible:outline-tzipur-sky"
          onClick={onFilters}
        >
          <SlidersHorizontal aria-hidden="true" size={20} />
        </button>
      </div>
      {chips && (
        <ul className="flex flex-wrap gap-x-1.5">
          {view.favoritesOnly && (
            <RemoveChip
              label={t('library.filter.favoritesChip')}
              icon={<Star aria-hidden="true" size={12} />}
              onRemove={() => setView((before) => ({ ...before, favoritesOnly: false }))}
            />
          )}
          {view.tags.map((tag) => (
            <RemoveChip
              key={tag}
              label={tag}
              onRemove={() => setView((before) => ({ ...before, tags: before.tags.filter((each) => each !== tag) }))}
            />
          ))}
          {view.sort !== DEFAULT_FILTERS.sort && (
            <RemoveChip
              label={t(`library.filter.sort.${view.sort}`)}
              onRemove={() => setView((before) => ({ ...before, sort: DEFAULT_FILTERS.sort }))}
            />
          )}
        </ul>
      )}
    </div>
  );
}
