import { useRef, useState, type ReactNode } from 'react';
import { Pencil, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Gender } from '../../../api/registration';
import { figureArt, figureNameKey, type ChildRules } from '../../../lib/children';
import { addInterests } from '../lib/childDraft';
import { errorKey } from '../lib/errors';
import { normalizeNickname, type ChildDraft, type ChildErrors } from '../lib/validation';
import FigurePicker from './FigurePicker';
import { fieldErrorClass, inputClass, labelClass } from './styles';

const GENDERS: Gender[] = ['boy', 'girl', 'other'];

interface Props {
  index: number;
  child: ChildDraft;
  rules: ChildRules;
  avatarIds: string[];
  years: number[];
  /** The errors to show now; the parent decides when each one is due. */
  errors: ChildErrors;
  disabled?: boolean;
  onChange: (child: ChildDraft) => void;
  onNicknameBlur: () => void;
  /** The ids of the fields start with this; `child-{index}` unless set. */
  idBase?: string;
  /** Buttons at the end of the first row, such as the trash (14). */
  actions?: ReactNode;
  /** A line above the fields, such as "טיוטה מההרשמה" (KIDS 2.5). */
  note?: ReactNode;
  /** Under the fields, such as שמירה (14). */
  footer?: ReactNode;
  /**
   * A saved child's figure is saved as soon as it is picked (KIDS 3.2). The
   * picker waits, and stays open when this answers false.
   */
  onFigureSave?: (avatarId: string) => Promise<boolean>;
}

/** One child on screen 03d and 14: figure, nickname, birth year, gender and interests. */
export default function ChildForm({
  index,
  child,
  rules,
  avatarIds,
  years,
  errors,
  disabled,
  onChange,
  onNicknameBlur,
  idBase,
  actions,
  note,
  footer,
  onFigureSave,
}: Props) {
  const { t } = useTranslation();
  const id = idBase ?? `child-${index}`;
  const figureButton = useRef<HTMLButtonElement>(null);
  const [picking, setPicking] = useState(false);
  const [savingFigure, setSavingFigure] = useState(false);
  const [interest, setInterest] = useState('');
  const name = normalizeNickname(child.nickname);
  const interestsFull = child.interests.length >= rules.max_interests;

  const closePicker = () => {
    setPicking(false);
    figureButton.current?.focus();
  };

  const add = (raws: string[]) => {
    const interests = addInterests(child.interests, raws, rules);
    if (interests !== child.interests) onChange({ ...child, interests });
  };

  const onInterestChange = (raw: string) => {
    // A comma ends an interest, since they are stored comma-joined.
    if (!raw.includes(',')) {
      setInterest(raw);
      return;
    }
    const parts = raw.split(',');
    const rest = parts.pop() ?? '';
    add(parts);
    setInterest(rest);
  };

  const commitInterest = () => {
    if (interest.trim()) add([interest]);
    setInterest('');
  };

  const nicknameError = errors.nickname
    ? t(errorKey(errors.nickname), { min: rules.nickname_min, max: rules.nickname_max })
    : null;
  const yearError = errors.birth_year
    ? t(errorKey(errors.birth_year), { from: rules.birth_year_min, to: rules.birth_year_max })
    : null;
  const interestsNote = interestsFull
    ? t(errorKey('E43'), { n: rules.max_interests })
    : t('register.child.interestsHint', { n: rules.max_interests });

  return (
    <fieldset
      className="flex flex-col gap-4 rounded-3xl border border-tzipur-border bg-tzipur-surface p-4"
      disabled={disabled}
    >
      {note}
      <div className="flex items-start gap-3">
        <button
          ref={figureButton}
          type="button"
          className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-tzipur-sand text-4xl"
          aria-label={
            name ? t('register.child.changeFigureFor', { name }) : t('register.child.changeFigure')
          }
          aria-haspopup="dialog"
          aria-describedby={`${id}-figure`}
          onClick={() => setPicking(true)}
        >
          <span aria-hidden="true">{figureArt(child.avatar_id)}</span>
          <span id={`${id}-figure`} className="sr-only">
            {t(figureNameKey(child.avatar_id))}
          </span>
          <span
            aria-hidden="true"
            className="absolute -bottom-1 -end-1 flex h-6 w-6 items-center justify-center rounded-full bg-tzipur-sky text-white"
          >
            <Pencil className="h-3.5 w-3.5" />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <label htmlFor={`${id}-nickname`} className={labelClass}>
            {t('register.child.nickname')}
          </label>
          <input
            id={`${id}-nickname`}
            className={inputClass}
            value={child.nickname}
            maxLength={rules.nickname_max}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(event) => onChange({ ...child, nickname: event.target.value })}
            onBlur={onNicknameBlur}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
            aria-invalid={nicknameError ? true : undefined}
            aria-describedby={nicknameError ? `${id}-nickname-error` : undefined}
          />
          {nicknameError && (
            <p id={`${id}-nickname-error`} role="alert" className={fieldErrorClass}>
              {nicknameError}
            </p>
          )}
        </div>
        {actions}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-28 flex-1">
          <label htmlFor={`${id}-year`} className={labelClass}>
            {t('register.child.birthYear')}
          </label>
          <select
            id={`${id}-year`}
            className={inputClass}
            value={child.birth_year ?? ''}
            onChange={(event) =>
              onChange({ ...child, birth_year: event.target.value ? Number(event.target.value) : null })
            }
            aria-invalid={yearError ? true : undefined}
            aria-describedby={yearError ? `${id}-year-error` : undefined}
          >
            <option value="" disabled>
              {t('register.child.choose')}
            </option>
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>
        <div role="group" aria-labelledby={`${id}-gender`} className="flex flex-1 gap-1 rounded-2xl bg-tzipur-sand p-1">
          <span id={`${id}-gender`} className="sr-only">
            {t('register.child.gender')}
          </span>
          {GENDERS.map((gender) => {
            const pressed = child.gender === gender;
            return (
              <button
                key={gender}
                type="button"
                aria-pressed={pressed}
                className={`min-h-10 flex-1 rounded-xl px-2 text-sm font-bold ${
                  pressed ? 'bg-tzipur-sky text-white shadow-sm' : 'text-tzipur-brown'
                }`}
                onClick={() => onChange({ ...child, gender: pressed ? null : gender })}
              >
                {t(`register.child.${gender}`)}
              </button>
            );
          })}
        </div>
      </div>
      {yearError && (
        <p id={`${id}-year-error`} role="alert" className={`${fieldErrorClass} -mt-2`}>
          {yearError}
        </p>
      )}

      <div>
        <span id={`${id}-interests`} className={labelClass}>
          {t('register.child.interests')}
        </span>
        <ul aria-labelledby={`${id}-interests`} className="mb-2 flex flex-wrap gap-2 empty:hidden">
          {child.interests.map((item) => (
            <li
              key={item}
              className="flex items-center gap-1 rounded-full bg-tzipur-sky/10 ps-3 text-sm font-bold text-tzipur-sky-dark"
            >
              <span>{item}</span>
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-full"
                aria-label={t('register.child.removeInterest', { name: item })}
                onClick={() => onChange({ ...child, interests: child.interests.filter((i) => i !== item) })}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <input
            className={inputClass}
            aria-label={t('register.child.interest')}
            aria-describedby={`${id}-interests-note`}
            value={interest}
            maxLength={rules.interest_max_len}
            autoComplete="off"
            enterKeyHint="enter"
            disabled={interestsFull}
            onChange={(event) => onInterestChange(event.target.value)}
            onBlur={commitInterest}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                commitInterest();
              }
            }}
          />
          <button
            type="button"
            className="min-h-12 shrink-0 rounded-2xl border-2 border-tzipur-sky/30 px-3 text-sm font-bold text-tzipur-sky disabled:opacity-50"
            disabled={interestsFull || !interest.trim()}
            onClick={commitInterest}
          >
            {t('register.child.addInterest')}
          </button>
        </div>
        <p id={`${id}-interests-note`} aria-live="polite" className="mt-1 text-xs text-tzipur-muted">
          {interestsNote}
        </p>
      </div>

      {footer}

      {picking && (
        <FigurePicker
          ids={avatarIds}
          value={child.avatar_id}
          name={name}
          busy={savingFigure}
          onClose={closePicker}
          onSave={async (avatar_id) => {
            if (!onFigureSave) {
              onChange({ ...child, avatar_id });
              closePicker();
              return;
            }
            setSavingFigure(true);
            const saved = await onFigureSave(avatar_id);
            setSavingFigure(false);
            if (saved) closePicker();
          }}
        />
      )}
    </fieldset>
  );
}
