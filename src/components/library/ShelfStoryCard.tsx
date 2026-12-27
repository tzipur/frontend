import { useId } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Ellipsis, Star } from 'lucide-react';
import type { StorySummary } from '../../api/stories';
import { shelfDate } from '../../lib/shelves';
import CoverThumb from './CoverThumb';

/** How many tag chips a card shows before "+{n}" (LIB 3.3). */
const TAGS = 2;

interface Props {
  story: StorySummary;
  /** In the library's results (05), the shelf the story is on. */
  shelfName?: string;
  onFavorite: (story: StorySummary) => void;
  onActions: (story: StorySummary) => void;
}

/** Round buttons on the cover, 48 px to tap, 26 px to see (LIB 3.8). */
const coverButton = 'absolute top-0 flex h-12 w-12 items-start p-1.5 focus-visible:outline-none group';
const coverDot = 'flex h-[26px] w-[26px] items-center justify-center rounded-full bg-tzipur-surface/90 text-[#7A7168] shadow-sm group-focus-visible:outline-2 group-focus-visible:outline-tzipur-sky';

/**
 * A saved story on a shelf (06, LIB 3.3) or in the library's results (05):
 * cover, title, date, read count and up to two tags. The card opens the
 * reader; the star and ⋯ are their own buttons (3.8).
 */
export default function ShelfStoryCard({ story, shelfName, onFavorite, onActions }: Props) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const metaId = useId();
  const reads = t('library.card.reads', { count: story.read_count ?? 0 });
  const labels = story.labels ?? [];
  const title = story.title ?? '';
  return (
    <li className="relative">
      <Link
        to={`/read/${story.story_id}`}
        aria-labelledby={titleId}
        aria-describedby={metaId}
        className="flex flex-col gap-1.5 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tzipur-sky"
      >
        <CoverThumb story={story} className="aspect-[3/4] w-full rounded-2xl border border-tzipur-border shadow-sm" />
        <span id={titleId} className="px-1 text-start font-serif font-bold leading-tight text-tzipur-sky">{title}</span>
        <span id={metaId} className="flex flex-col gap-1 px-1 text-start text-xs text-tzipur-muted">
          {shelfName && <span className="font-bold text-tzipur-sky-dark">{shelfName}</span>}
          <span>{shelfDate(story.created_at, i18n.language === 'he' ? 'he-IL' : 'en-US')} · {reads}</span>
          {labels.length > 0 && (
            <span className="flex flex-wrap gap-1">
              {labels.slice(0, TAGS).map((label) => (
                <span key={label} className="rounded-full bg-tzipur-sand px-1.5 py-px text-[10px] text-tzipur-brown">{label}</span>
              ))}
              {labels.length > TAGS && (
                // dir: a count reads "+1", not "1+", inside Hebrew.
                <span dir="ltr" className="rounded-full bg-tzipur-sand px-1.5 py-px text-[10px] text-tzipur-brown">
                  {t('library.card.moreTags', { count: labels.length - TAGS })}
                </span>
              )}
            </span>
          )}
        </span>
      </Link>
      <button
        type="button"
        aria-label={t('library.card.favorite')}
        aria-pressed={story.is_favorite}
        className={`${coverButton} start-0 justify-start`}
        onClick={() => onFavorite(story)}
      >
        <span className={`${coverDot} ${story.is_favorite ? '!text-tzipur-warn' : ''}`}>
          <Star aria-hidden="true" size={15} fill={story.is_favorite ? 'currentColor' : 'none'} />
        </span>
      </button>
      <button
        type="button"
        aria-label={t('library.card.actions', { title })}
        aria-haspopup="dialog"
        className={`${coverButton} end-0 justify-end`}
        onClick={() => onActions(story)}
      >
        <span className={coverDot}>
          <Ellipsis aria-hidden="true" size={15} />
        </span>
      </button>
    </li>
  );
}
