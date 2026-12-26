import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ReadyStory } from '../../api/stories';
import { canSave, daysLeft, readyStoryPath } from '../../lib/shelves';
import CoverThumb from './CoverThumb';

interface Props {
  story: ReadyStory;
  /** The child it was made for, when still active. */
  childName?: string | null;
  saving: boolean;
  onSave: () => void;
}

/**
 * A ready-to-read card (05, LIB 3.2): cover, title, who it is for and the days
 * left. שמירה once it was read to the end; before that a muted לקריאה that
 * opens it like the card.
 */
export default function ReadyCard({ story, childName, saving, onSave }: Props) {
  const { t } = useTranslation();
  const path = readyStoryPath(story);
  const days = t('library.ready.daysLeft', { count: daysLeft(story) });
  const meta = childName ? `${t('library.ready.forChild', { name: childName })} · ${days}` : days;
  const pill = 'flex min-h-12 shrink-0 items-center rounded-xl border px-4 text-sm font-bold';

  return (
    <li className="flex items-center gap-3 rounded-2xl border border-tzipur-border bg-tzipur-surface p-2.5">
      <Link to={path} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-tzipur-sky">
        <CoverThumb story={story} className="h-14 w-10 shrink-0 rounded-lg" />
        <span className="flex min-w-0 flex-col text-start">
          <span className="truncate font-bold text-tzipur-brown">{story.title}</span>
          <span className="text-xs text-tzipur-muted">{meta}</span>
        </span>
      </Link>
      {canSave(story) ? (
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          aria-busy={saving}
          className={`${pill} border-tzipur-sky/30 bg-tzipur-sky/10 text-tzipur-sky disabled:opacity-60`}
        >
          {t('library.ready.save')}
        </button>
      ) : (
        <Link to={path} tabIndex={-1} aria-hidden="true" className={`${pill} border-tzipur-border bg-tzipur-surface text-tzipur-muted`}>
          {t('library.ready.read')}
        </Link>
      )}
    </li>
  );
}
