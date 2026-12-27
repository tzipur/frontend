import { useTranslation } from 'react-i18next';
import type { StorySummary } from '../../api/stories';
import ShelfStoryCard from './ShelfStoryCard';

interface Props {
  stories: StorySummary[];
  /** A search, filter or sort is on: say how many match. */
  counted: boolean;
  /** In the library's results, each card names its shelf. */
  shelfName?: (story: StorySummary) => string;
  onFavorite: (story: StorySummary) => void;
  onActions: (story: StorySummary) => void;
}

/** Saved stories two per row (06, and 05's results), with how many match while a filter is on. */
export default function StoryGrid({ stories, counted, shelfName, onFavorite, onActions }: Props) {
  const { t } = useTranslation();
  return (
    <>
      {counted && (
        <p role="status" className="text-start text-xs text-tzipur-muted">
          {stories.length ? t('library.results.count', { count: stories.length }) : ''}
        </p>
      )}
      {stories.length ? (
        <ul className="grid grid-cols-2 gap-4">
          {stories.map((story) => (
            <ShelfStoryCard
              key={story.story_id}
              story={story}
              shelfName={shelfName?.(story)}
              onFavorite={onFavorite}
              onActions={onActions}
            />
          ))}
        </ul>
      ) : (
        <p className="py-6 text-center text-tzipur-muted">{t('library.results.none')}</p>
      )}
    </>
  );
}
