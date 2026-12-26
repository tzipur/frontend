import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { StorySummary } from '../../api/stories';
import { shelfDate } from '../../lib/shelves';
import CoverThumb from './CoverThumb';

/** A saved story on a shelf (06, LIB 3.3): cover, title, date and read count. Opens the reader. */
export default function ShelfStoryCard({ story }: { story: StorySummary }) {
  const { t, i18n } = useTranslation();
  const reads = t('library.card.reads', { count: story.read_count ?? 0 });
  return (
    <li>
      <Link
        to={`/read/${story.story_id}`}
        className="flex flex-col gap-1.5 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tzipur-sky"
      >
        <CoverThumb story={story} className="aspect-[3/4] w-full rounded-2xl border border-tzipur-border shadow-sm" />
        <span className="px-1 text-start font-serif font-bold leading-tight text-tzipur-sky">{story.title}</span>
        <span className="px-1 text-start text-xs text-tzipur-muted">
          {shelfDate(story.created_at, i18n.language === 'he' ? 'he-IL' : 'en-US')} · {reads}
        </span>
      </Link>
    </li>
  );
}
