import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, Copy, Star, Tag, Trash2 } from 'lucide-react';
import type { StorySummary } from '../../api/stories';
import { shelfDate } from '../../lib/shelves';
import Sheet from '../Sheet';
import CoverThumb from './CoverThumb';

interface Props {
  story: StorySummary;
  shelfName: string;
  onFavorite: () => void;
  onTags: () => void;
  onMove: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

function Row({ icon, label, end, red = false, onClick }: { icon: ReactNode; label: string; end?: string; red?: boolean; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        className={`flex min-h-12 w-full items-center gap-3 border-b border-tzipur-border px-3.5 text-start text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tzipur-sky ${
          red ? 'text-tzipur-error' : 'text-tzipur-brown'
        }`}
        onClick={onClick}
      >
        <span aria-hidden="true" className={red ? 'text-tzipur-error' : 'text-tzipur-sky'}>{icon}</span>
        <span className="flex-1">{label}</span>
        {end && <span className="text-xs text-tzipur-muted">{end}</span>}
      </button>
    </li>
  );
}

/** Story actions (20, LIB 3.5): a bottom sheet from the ⋯ on a saved story's card. */
export default function StoryActionsSheet({ story, shelfName, onFavorite, onTags, onMove, onDuplicate, onDelete, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const date = shelfDate(story.created_at, i18n.language === 'he' ? 'he-IL' : 'en-US');
  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <div className="flex items-center gap-2.5">
        <CoverThumb story={story} className="h-[46px] w-[34px] shrink-0 rounded-[7px]" />
        <div className="flex min-w-0 flex-col text-start">
          <h2 id={titleId} className="font-serif font-bold text-tzipur-sky">{story.title}</h2>
          <p className="text-xs text-tzipur-muted">{t('library.actions.meta', { shelf: shelfName, date })}</p>
        </div>
      </div>
      <ul className="overflow-hidden rounded-2xl border border-b-0 border-tzipur-border">
        <Row
          icon={<Star size={18} />}
          label={t(story.is_favorite ? 'library.actions.favoriteRemove' : 'library.actions.favoriteAdd')}
          onClick={onFavorite}
        />
        <Row
          icon={<Tag size={18} />}
          label={t('library.actions.editTags')}
          end={t('library.actions.tagCount', { count: story.labels?.length ?? 0 })}
          onClick={onTags}
        />
        <Row icon={<ArrowLeftRight size={18} />} label={t('library.actions.move')} onClick={onMove} />
        <Row icon={<Copy size={18} />} label={t('library.actions.duplicate')} onClick={onDuplicate} />
        <Row icon={<Trash2 size={18} />} label={t('library.actions.delete')} red onClick={onDelete} />
      </ul>
    </Sheet>
  );
}
