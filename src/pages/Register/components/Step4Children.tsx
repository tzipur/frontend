import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/Button';
import { registrationRequests, type ChildrenList } from '../../../api/registration';
import { defaultChildRules, FIGURE_IDS, firstFreeFigure } from '../../../lib/children';
import { deviceStore } from '../../../lib/deviceStore';
import type { RegistrationActions } from '../hooks/useRegistration';
import { useCooldown } from '../hooks/useCooldown';
import { useHeadingFocus } from '../hooks/useHeadingFocus';
import { emptyChild, freeSlots, restoreDraft, toNewChild } from '../lib/childDraft';
import { errorKey } from '../lib/errors';
import { notifyError } from '../lib/notify';
import {
  birthYearOptions,
  hasErrors,
  isPristine,
  nicknameKey,
  validateChildren,
  type ChildDraft,
  type ChildErrors,
} from '../lib/validation';
import ChildForm from './ChildForm';
import { headingClass, subtitleClass } from './styles';

interface Props {
  online: boolean;
  actions: Pick<RegistrationActions, 'saveChildren' | 'skip' | 'finish' | 'report'>;
}

/** Used when GET /users/me/children fails: the built-in rules and no known children. */
const fallbackList = (): ChildrenList => ({ children: [], rules: defaultChildRules(), avatar_ids: [...FIGURE_IDS] });

/** Screen 03d: the children, all optional. The account already exists here. */
export default function Step4Children({ online, actions }: Props) {
  const { t } = useTranslation();
  const heading = useHeadingFocus();
  const listRef = useRef<HTMLDivElement>(null);
  const [years] = useState(() => birthYearOptions());
  const [list, setList] = useState<ChildrenList | null>(null);
  const [forms, setForms] = useState<ChildDraft[]>([]);
  const [touched, setTouched] = useState<boolean[]>([]);
  const [submitted, setSubmitted] = useState(false);
  // Nicknames the server said the family already has (409), as nickname keys.
  const [duplicates, setDuplicates] = useState<string[]>([]);
  const [limitError, setLimitError] = useState(false);
  const [busy, setBusy] = useState(false);
  const { coolingDown, start: startCooldown } = useCooldown();
  // What to focus after the next render: a field id, or the first invalid field.
  const [focusRequest, setFocusRequest] = useState<{ target: string } | null>(null);

  useEffect(() => {
    let active = true;
    const load = (data: ChildrenList) => {
      if (!active) return;
      setList(data);
      setForms(restoreDraft(deviceStore.getChildrenDraft(), data, years));
    };
    registrationRequests.listChildren().then(load, () => load(fallbackList()));
    return () => {
      active = false;
    };
  }, [years]);

  useEffect(() => {
    if (!focusRequest || !listRef.current) return;
    const element =
      focusRequest.target === 'invalid'
        ? listRef.current.querySelector<HTMLElement>('[aria-invalid="true"]')
        : document.getElementById(focusRequest.target);
    element?.focus();
  }, [focusRequest]);

  const family = list?.children ?? [];
  const rules = list?.rules ?? defaultChildRules();
  const errors = validateChildren(forms, family.map((child) => child.child_nickname), rules);
  const isDuplicate = (form: ChildDraft) => !isPristine(form) && duplicates.includes(nicknameKey(form.nickname));
  const shown: ChildErrors[] = forms.map((form, i) => {
    const { nickname, birth_year } = errors[i] ?? {};
    return {
      nickname: nickname && (touched[i] || submitted) ? nickname : isDuplicate(form) ? 'E41' : undefined,
      // E-42 shows as soon as an unsupported year is picked.
      birth_year: birth_year && (form.birth_year !== null || submitted) ? birth_year : undefined,
    };
  });
  const slots = list ? freeSlots(list) : 0;

  /** Every change is kept as the draft, so leaving and coming back loses nothing (REG 3.1.4). */
  const update = (next: ChildDraft[]) => {
    setForms(next);
    if (next.every(isPristine)) deviceStore.clearChildrenDraft();
    else deviceStore.setChildrenDraft(next);
  };

  const addChild = () => {
    if (!list || forms.length >= slots) return;
    const taken = [...family.map((child) => child.avatar_id), ...forms.map((form) => form.avatar_id)];
    update([...forms, emptyChild(firstFreeFigure(list.avatar_ids, taken))]);
    setFocusRequest({ target: `child-${forms.length}-nickname` });
  };

  const submit = async () => {
    if (!list || busy || coolingDown || !online) return;
    if (forms.every(isPristine)) {
      actions.finish();
      return;
    }
    setSubmitted(true);
    if (hasErrors(errors) || forms.some(isDuplicate)) {
      setFocusRequest({ target: 'invalid' });
      return;
    }
    setLimitError(false);
    setBusy(true);
    const outcome = await actions.saveChildren(forms.filter((form) => !isPristine(form)).map(toNewChild));
    setBusy(false);
    if (outcome.ok) return;
    const { error } = outcome;
    if (error === 'E41') {
      const keys = (outcome.duplicates ?? []).map(nicknameKey);
      if (forms.some((form) => !isPristine(form) && keys.includes(nicknameKey(form.nickname)))) {
        setDuplicates(keys);
        setFocusRequest({ target: 'invalid' });
      } else {
        notifyError('E41');
      }
      return;
    }
    if (error === 'E44') {
      setLimitError(true);
      return;
    }
    if (error === 'E03') startCooldown();
    actions.report(error, () => void submit());
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex flex-col gap-1">
        <h1 ref={heading} tabIndex={-1} className={headingClass}>
          {t('register.step4.title')}
        </h1>
        <p className={subtitleClass}>{t('register.step4.subtitle')}</p>
      </div>

      {!list ? (
        <div role="status" className="flex justify-center py-8">
          <Loader2 className="h-8 w-8 animate-spin text-tzipur-sky" aria-hidden="true" />
          <span className="sr-only">{t('register.loading')}</span>
        </div>
      ) : (
        <div ref={listRef} className="flex flex-col gap-4">
          {forms.map((form, i) => (
            <ChildForm
              key={i}
              index={i}
              child={form}
              rules={rules}
              avatarIds={list.avatar_ids}
              years={years}
              errors={shown[i]}
              disabled={busy}
              onChange={(child) => update(forms.map((current, j) => (j === i ? child : current)))}
              onNicknameBlur={() =>
                setTouched((before) => {
                  const next = [...before];
                  next[i] = true;
                  return next;
                })
              }
            />
          ))}
          <div aria-live="polite">
            {forms.length < slots && !limitError ? (
              <button
                type="button"
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-tzipur-border font-bold text-tzipur-sky disabled:opacity-50"
                disabled={busy}
                onClick={addChild}
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
                {t('register.step4.addChild')}
              </button>
            ) : (
              <p className="text-center text-sm text-tzipur-muted">
                {t(errorKey('E44'), { n: rules.max_children })}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Button type="submit" fullWidth disabled={!list || !online || busy || coolingDown} aria-busy={busy || undefined}>
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
          {t('register.step4.finish')}
        </Button>
        <Button type="button" variant="ghost" fullWidth disabled={busy} onClick={actions.skip}>
          {t('register.step4.skip')}
        </Button>
      </div>
    </form>
  );
}
