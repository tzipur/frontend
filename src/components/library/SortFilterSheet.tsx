import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StorySummary } from '../../api/stories';
import { applyView, DEFAULT_FILTERS, sameTag, SORT_KEYS, tagCounts, type LibraryView, type ViewFilters } from '../../lib/libraryView';
import { Button } from '../Button';
import Sheet from '../Sheet';
import Chip from './Chip';

interface Props {
  /** The stories on this screen, before any search or filter. */
  stories: StorySummary[];
  view: LibraryView;
  onApply: (filters: ViewFilters) => void;
  onClose: () => void;
}

/**
 * Sort and filter (19, LIB 3.4): a bottom sheet over the library (05) or a
 * shelf (06). Nothing changes on screen until הצגת; closing it any other way
 * drops the choices.
 */
export default function SortFilterSheet({ stories, view, onApply, onClose }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const sortId = useId();
  const tagsId = useId();
  const [draft, setDraft] = useState<ViewFilters>({ sort: view.sort, favoritesOnly: view.favoritesOnly, tags: view.tags });

  // The tags in view, most used first; a chosen tag no story has any more stays, so it can be cleared.
  const tags = useMemo(() => {
    const inUse = tagCounts(stories).map(({ tag }) => tag);
    return [...inUse, ...view.tags.filter((tag) => !inUse.some((each) => sameTag(each, tag)))];
  }, [stories, view.tags]);
  const matching = applyView(stories, { ...view, ...draft }).length;
  const chosen = (tag: string) => draft.tags.some((each) => sameTag(each, tag));
  const toggle = (tag: string) =>
    setDraft((before) => ({
      ...before,
      tags: chosen(tag) ? before.tags.filter((each) => !sameTag(each, tag)) : [...before.tags, tag],
    }));

  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <h2 id={titleId} className="text-start text-[1.05rem] font-bold text-tzipur-brown">{t('library.filter.title')}</h2>

      <fieldset className="flex flex-col">
        <legend id={sortId} className="text-start text-sm font-bold text-tzipur-brown">{t('library.filter.sortLabel')}</legend>
        <div className="flex flex-wrap gap-x-1.5">
          {SORT_KEYS.map((key) => (
            <Chip
              key={key}
              type="radio"
              name={sortId}
              value={key}
              checked={draft.sort === key}
              onChange={() => setDraft((before) => ({ ...before, sort: key }))}
            >
              {t(`library.filter.sort.${key}`)}
            </Chip>
          ))}
        </div>
      </fieldset>

      <label className="flex min-h-12 cursor-pointer items-center gap-2.5 text-start text-sm text-tzipur-brown">
        <input
          type="checkbox"
          className="h-5 w-5 accent-tzipur-sky"
          checked={draft.favoritesOnly}
          onChange={(event) => setDraft((before) => ({ ...before, favoritesOnly: event.target.checked }))}
        />
        {t('library.filter.favoritesOnly')}
      </label>

      {tags.length > 0 && (
        <fieldset className="flex flex-col">
          <legend id={tagsId} className="text-start text-sm font-bold text-tzipur-brown">{t('library.filter.tags')}</legend>
          <div className="flex flex-wrap gap-x-1.5">
            {tags.map((tag) => (
              <Chip key={tag} type="checkbox" checked={chosen(tag)} onChange={() => toggle(tag)}>
                {tag}
              </Chip>
            ))}
          </div>
        </fieldset>
      )}

      <div className="mt-1 flex gap-2">
        <Button type="button" className="flex-1" disabled={matching === 0} onClick={() => onApply(draft)}>
          {matching === 0 ? t('library.filter.none') : t('library.filter.show', { count: matching })}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setDraft(DEFAULT_FILTERS)}>
          {t('library.filter.clear')}
        </Button>
      </div>
    </Sheet>
  );
}
