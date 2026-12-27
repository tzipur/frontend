import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, Check } from 'lucide-react';
import { Button } from './Button';
import Sheet from './Sheet';
import { figureArt } from '../lib/children';
import { GENERAL_SHELF, type ShelfChild } from '../lib/shelves';

export type PickerMode = 'save' | 'move' | 'duplicate';

const TEXT: Record<PickerMode, { title: string; button: string }> = {
  save: { title: 'library.picker.saveTitle', button: 'library.picker.save' },
  move: { title: 'library.picker.moveTitle', button: 'library.picker.move' },
  duplicate: { title: 'library.picker.duplicateTitle', button: 'library.picker.duplicate' },
};

interface Props {
  /**
   * save: a ready story gets its first shelf (LIB 4.2). move: a saved story
   * changes shelves (4.3). duplicate: a copy goes on a shelf (4.4).
   */
  mode: PickerMode;
  storyTitle?: string | null;
  /** The family's active children: one shelf each, then the general shelf. */
  shelves: ShelfChild[];
  /** Moving or duplicating, the story's shelf now: a child id, or null for the general shelf. Disabled, marked המדף הנוכחי. */
  current?: string | null;
  busy?: boolean;
  /** The chosen shelf: a child id, or null for the general shelf. */
  onPick: (createdFor: string | null) => void;
  onClose: () => void;
}

/**
 * The shelf picker (22, LIB 3.7): a bottom sheet listing every active child's
 * shelf, then the general one.
 */
export default function ShelfPicker({ mode, storyTitle, shelves, current, busy = false, onPick, onClose }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const [chosen, setChosen] = useState<string | null>(null);
  const currentKey = current === undefined ? undefined : (current ?? GENERAL_SHELF);

  // With no children the general shelf is the only one, and the story is on it already (3.7).
  const onlyGeneral = shelves.length === 0 && mode !== 'save';
  const options = [
    ...shelves.map((child) => ({
      key: child.child_user_id,
      label: t('library.shelf.childTitle', { name: child.child_nickname ?? '' }),
      icon: <span className="text-base">{figureArt(child.avatar_id)}</span>,
    })),
    { key: GENERAL_SHELF, label: t('library.shelf.generalTitle'), icon: <BookOpen className="h-4 w-4 text-tzipur-sky" /> },
  ];

  return (
    <Sheet labelledBy={titleId} onClose={onClose} busy={busy} testId="shelf-picker-backdrop">
      <div className="flex flex-col text-start">
        <h2 id={titleId} className="text-[1.05rem] font-bold text-tzipur-brown">
          {t(TEXT[mode].title)}
        </h2>
        {storyTitle && <p className="text-sm text-tzipur-muted">{storyTitle}</p>}
      </div>

      {onlyGeneral ? (
        <Link to="/children?new=1" className="flex min-h-12 items-center font-bold text-tzipur-sky underline">
          {t('library.addChild')}
        </Link>
      ) : (
        <>
          <fieldset className="flex flex-col gap-2" aria-labelledby={titleId} disabled={busy}>
            {options.map((option) => {
              const isCurrent = option.key === currentKey;
              const isChosen = option.key === chosen;
              return (
                <label
                  key={option.key}
                  className={`flex min-h-12 items-center gap-3 rounded-2xl border px-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-tzipur-sky ${
                    isChosen ? 'border-tzipur-sky bg-tzipur-sky/10' : 'border-tzipur-border'
                  } ${isCurrent ? 'opacity-50' : 'cursor-pointer'}`}
                >
                  <input
                    type="radio"
                    name={titleId}
                    value={option.key}
                    className="sr-only"
                    checked={isChosen}
                    disabled={isCurrent}
                    onChange={() => setChosen(option.key)}
                  />
                  <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-tzipur-sand">
                    {option.icon}
                  </span>
                  <span className="flex-1 text-start text-tzipur-brown">{option.label}</span>
                  {isCurrent && <span className="text-xs text-tzipur-muted">{t('library.picker.current')}</span>}
                  {isChosen && <Check aria-hidden="true" className="h-5 w-5 text-tzipur-sky" />}
                </label>
              );
            })}
          </fieldset>
          <Button
            type="button"
            fullWidth
            disabled={chosen === null || busy}
            onClick={() => chosen !== null && onPick(chosen === GENERAL_SHELF ? null : chosen)}
          >
            {t(TEXT[mode].button)}
          </Button>
        </>
      )}
    </Sheet>
  );
}
