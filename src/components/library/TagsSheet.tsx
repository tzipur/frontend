import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cleanTag, MAX_TAG_LENGTH, MAX_TAGS, normalizeText, sameTag, tagLength } from '../../lib/libraryView';
import { errorKey } from '../../pages/Register/lib/errors';
import { Button } from '../Button';
import Sheet from '../Sheet';

interface Props {
  /** The story's tags now. */
  tags: string[];
  /** The family's tags on its other stories, most used first. */
  familyTags: string[];
  onSave: (tags: string[]) => void;
  onClose: () => void;
}

type TagError = 'LIB_E56' | 'LIB_E57' | 'LIB_E58';

/** Why a typed tag can't be added, if it can't (LIB 3.6). */
function check(tag: string, tags: string[]): TagError | null {
  if (tags.length >= MAX_TAGS) return 'LIB_E58';
  if (tagLength(tag) > MAX_TAG_LENGTH) return 'LIB_E56';
  if (tags.some((each) => sameTag(each, tag))) return 'LIB_E57';
  return null;
}

/**
 * Tags (21, LIB 3.6): a bottom sheet to edit one story's tags. Nothing is sent
 * until שמירה; the server checks the same rules again (4.3).
 */
export default function TagsSheet({ tags: initial, familyTags, onSave, onClose }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const fieldId = useId();
  const errorId = useId();
  const [tags, setTags] = useState(initial);
  const [text, setText] = useState('');
  const [error, setError] = useState<TagError | null>(null);

  const full = tags.length >= MAX_TAGS;
  const typed = cleanTag(text);
  // E-58 while full; E-56 once the field holds 20 characters; else what the last add found.
  const shown: TagError | null = full ? 'LIB_E58' : tagLength(typed) >= MAX_TAG_LENGTH ? 'LIB_E56' : error;
  const suggestions = familyTags.filter(
    (tag) => !tags.some((each) => sameTag(each, tag)) && normalizeText(tag).includes(normalizeText(text)),
  );

  const add = (tag: string): string[] | null => {
    const clean = cleanTag(tag);
    if (!clean) return tags;
    const problem = check(clean, tags);
    if (problem) {
      setError(problem);
      return null;
    }
    const next = [...tags, clean];
    setTags(next);
    setText('');
    setError(null);
    return next;
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    add(text);
  };

  const save = () => {
    // A tag still in the field goes too, when it can.
    const final = typed ? add(typed) : tags;
    if (!final) return;
    const unchanged = final.length === initial.length && final.every((tag, index) => tag === initial[index]);
    if (unchanged) onClose();
    else onSave(final);
  };

  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <div className="flex items-center gap-2">
        <h2 id={titleId} className="flex-1 text-start text-[1.05rem] font-bold text-tzipur-brown">{t('library.tags.title')}</h2>
        <span className="text-xs text-tzipur-muted">{t('library.tags.count', { count: tags.length })}</span>
      </div>

      {tags.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li key={tag}>
              <button
                type="button"
                aria-label={t('library.tags.remove', { tag })}
                className="flex min-h-12 items-center focus-visible:outline-none group"
                onClick={() => {
                  setTags(tags.filter((each) => each !== tag));
                  setError(null);
                }}
              >
                <span className="inline-flex h-7 items-center gap-1 rounded-full bg-tzipur-sky/12 px-2.5 text-[0.8rem] font-bold text-tzipur-sky-dark group-focus-visible:outline-2 group-focus-visible:outline-tzipur-sky">
                  {tag}
                  <X aria-hidden="true" size={12} strokeWidth={3} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className="flex flex-col gap-1" onSubmit={submit} noValidate>
        <label htmlFor={fieldId} className="sr-only">{t('library.tags.field')}</label>
        <div className="flex h-12 items-center gap-2 rounded-2xl border border-tzipur-border bg-tzipur-cream px-3 focus-within:border-tzipur-sky has-[:disabled]:opacity-60">
          <input
            id={fieldId}
            type="text"
            maxLength={MAX_TAG_LENGTH}
            enterKeyHint="done"
            autoComplete="off"
            disabled={full}
            value={text}
            aria-invalid={shown !== null && !full}
            aria-describedby={shown ? errorId : undefined}
            placeholder={t('library.tags.field')}
            className="min-w-0 flex-1 bg-transparent text-tzipur-brown outline-none placeholder:text-tzipur-muted"
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
          />
          <button type="submit" disabled={full || !typed} className="min-h-12 px-1 text-sm font-bold text-tzipur-sky disabled:opacity-40">
            {t('library.tags.add')}
          </button>
        </div>
        <p id={errorId} aria-live="polite" className="min-h-5 text-start text-xs text-tzipur-error">
          {shown && t(errorKey(shown))}
        </p>
      </form>

      {suggestions.length > 0 && !full && (
        <section aria-labelledby={`${titleId}-yours`} className="flex flex-col">
          <h3 id={`${titleId}-yours`} className="text-start text-sm font-bold text-tzipur-muted">{t('library.tags.yours')}</h3>
          <ul className="flex flex-wrap gap-x-1.5">
            {suggestions.map((tag) => (
              <li key={tag}>
                <button type="button" className="flex min-h-12 items-center focus-visible:outline-none group" onClick={() => add(tag)}>
                  <span className="inline-flex h-7 items-center rounded-full border-[1.5px] border-tzipur-border px-2.5 text-[0.8rem] text-tzipur-brown group-focus-visible:outline-2 group-focus-visible:outline-tzipur-sky">
                    {tag}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Button type="button" fullWidth onClick={save}>{t('library.tags.save')}</Button>
    </Sheet>
  );
}
