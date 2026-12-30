import { useTranslation } from 'react-i18next';
import type { AgeGroup } from '../../../api/stories';

interface StoryLengthPickerProps {
  chapterCounts: number[];
  /** The group the story is written for: the child's, or the chosen one for a general story. */
  ageGroup: AgeGroup;
  chapterCount: number;
  setChapterCount: (count: number) => void;
}

const chip = (pressed: boolean) =>
  `min-w-[3rem] px-3 py-1.5 rounded-full border-2 text-sm font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-tzipur-sky/40 ${
    pressed
      ? 'bg-tzipur-sky/20 border-tzipur-sky text-tzipur-sky'
      : 'bg-transparent border-tzipur-sky/20 text-tzipur-brown hover:border-tzipur-sky'
  }`;

/**
 * GEN 3.1: the story's length, 5, 7 or 10 chapters, preset by the age group,
 * with the group's recommendation under its label. The parent can pick another.
 * Every button is at least 48px tall (index.css), so this stays one row.
 */
export function StoryLengthPicker({ chapterCounts, ageGroup, chapterCount, setChapterCount }: StoryLengthPickerProps) {
  const { t } = useTranslation();

  return (
    <div role="group" aria-labelledby="creation-length-title" className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <span id="creation-length-title" className="block font-bold text-tzipur-sky text-base">{t('creation.length.title')}</span>
        <p className="text-xs leading-tight text-tzipur-brown/80">
          {t('creation.length.recommended', { group: ageGroup.id, chapters: ageGroup.chapters })}
        </p>
      </div>
      <div className="flex gap-2 shrink-0">
        {chapterCounts.map((count) => (
          <button
            key={count}
            type="button"
            aria-pressed={count === chapterCount}
            aria-label={t('creation.length.chapters', { chapters: count })}
            onClick={() => setChapterCount(count)}
            className={chip(count === chapterCount)}
          >
            {count}
          </button>
        ))}
      </div>
    </div>
  );
}
