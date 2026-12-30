import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { Button } from '../../../components/Button';
import Sheet from '../../../components/Sheet';
import type { AgeGroup } from '../../../api/stories';

interface ButtonProps {
  ageGroup: AgeGroup;
  onOpen: () => void;
}

/**
 * The general story's age group, shown beside the general choice on 26; it
 * opens the age picker (27).
 */
export function AgeGroupButton({ ageGroup, onOpen }: ButtonProps) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="shrink-0 rounded-2xl border border-tzipur-border bg-tzipur-surface px-4 text-base font-bold text-tzipur-sky shadow-sm transition focus:border-tzipur-sky focus:outline-none focus:ring-2 focus:ring-tzipur-sky/20"
    >
      {t('creation.age.group', { group: ageGroup.id })}
    </button>
  );
}

interface SheetProps {
  ageGroups: AgeGroup[];
  /** The group the general story is for now. */
  current: AgeGroup;
  /** The length chosen now, to tell when a new group changes it. */
  chapterCount: number;
  /** The group was preset from the children's average age: the sheet says so. */
  fromFamily: boolean;
  onConfirm: (groupId: string) => void;
  onClose: () => void;
}

/**
 * The age picker (27, GEN 3.2): a bottom sheet with the age groups as a radio
 * group. אישור sets the group, and with it the group's length. Closing it any
 * other way keeps the earlier choice.
 */
export function AgeGroupSheet({ ageGroups, current, chapterCount, fromFamily, onConfirm, onClose }: SheetProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const lineId = useId();
  const [picked, setPicked] = useState(current.id);
  const pickedGroup = ageGroups.find((group) => group.id === picked) ?? current;

  return (
    <Sheet labelledBy={titleId} describedBy={fromFamily ? lineId : undefined} onClose={onClose} testId="age-sheet-backdrop">
      <div className="flex flex-col gap-1 text-start">
        <h2 id={titleId} className="text-[1.05rem] font-bold text-tzipur-brown">
          {t('creation.age.sheetTitle')}
        </h2>
        {fromFamily && <p id={lineId} className="text-sm text-tzipur-muted">{t('creation.age.fromFamily')}</p>}
      </div>

      <div role="radiogroup" aria-labelledby={titleId} className="flex flex-col gap-2">
        {ageGroups.map((group) => {
          const isPicked = group.id === picked;
          return (
            <label
              key={group.id}
              className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border px-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-tzipur-sky ${
                isPicked ? 'border-tzipur-sky bg-tzipur-sky/10' : 'border-tzipur-border'
              }`}
            >
              <input
                type="radio"
                name={titleId}
                value={group.id}
                className="sr-only"
                checked={isPicked}
                onChange={() => setPicked(group.id)}
                {...(isPicked && { 'data-autofocus': true })}
              />
              <span className="flex-1 text-start font-bold text-tzipur-brown">{t('creation.age.group', { group: group.id })}</span>
              {isPicked && <Check aria-hidden="true" className="h-5 w-5 text-tzipur-sky" />}
            </label>
          );
        })}
      </div>

      <p aria-live="polite" className="min-h-5 text-sm text-tzipur-brown/80">
        {pickedGroup.chapters !== chapterCount && t('creation.age.lengthWillChange', { chapters: pickedGroup.chapters })}
      </p>

      <Button type="button" fullWidth onClick={() => onConfirm(picked)}>
        {t('creation.age.confirm')}
      </Button>
    </Sheet>
  );
}
