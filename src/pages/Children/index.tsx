import { useEffect, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronUp, Loader2, Plus, Trash2 } from 'lucide-react';
import { familyChildrenQuery, LIBRARY_STALE_MS } from '../../api/queries';
import { storyRequests, type LibraryList } from '../../api/stories';
import type { FamilyChild } from '../../api/registration';
import type { StoriesChoice } from '../../api/account';
import { Button } from '../../components/Button';
import LeaveDialog from '../../components/LeaveDialog';
import Page from '../../components/Page';
import { useAuth } from '../../hooks/useAuth';
import { useOnline } from '../../hooks/useOnline';
import { sessionLost } from '../../lib/apiCall';
import { FIGURE_IDS, defaultChildRules, firstFreeFigure } from '../../lib/children';
import { deviceStore } from '../../lib/deviceStore';
import { useLeaveGuard } from '../../lib/unsavedChanges';
import ChildForm from '../Register/components/ChildForm';
import OfflineBanner from '../Register/components/OfflineBanner';
import { textButtonClass } from '../Register/components/styles';
import { useCooldown } from '../Register/hooks/useCooldown';
import { emptyChild, restoreDraft } from '../Register/lib/childDraft';
import { errorKey } from '../Register/lib/errors';
import { notifyError, notifyInfo } from '../Register/lib/notify';
import {
  birthYearOptions, isPristine, nicknameKey, normalizeNickname, validateChildren,
  type ChildDraft, type ChildErrors,
} from '../Register/lib/validation';
import ChildRow from './components/ChildRow';
import RemoveChildDialog from './components/RemoveChildDialog';
import {
  addChild, dropChild, keepChild, refetchChildren, removeChild, storiesOf, toDraft, toFields, updateChild,
  type ChildError,
} from './lib/childFlow';
import { ageText } from './lib/childText';

/** An open form: a saved child's, or a new one. */
interface Form {
  key: string;
  childId: string | null;
  draft: ChildDraft;
  /** A child left in the registration draft (KIDS 2.5). */
  fromDraft: boolean;
  open: boolean;
  /** The nickname field was left, so its errors show. */
  touched: boolean;
  /** A nickname the server refused (409 → E-41), as a nickname key, until it changes. */
  refused: string | null;
}

interface Removing {
  child: FamilyChild;
  stories: number | null;
}

const sameDraft = (a: ChildDraft, b: ChildDraft) =>
  normalizeNickname(a.nickname) === normalizeNickname(b.nickname)
  && a.birth_year === b.birth_year
  && a.gender === b.gender
  && a.avatar_id === b.avatar_id
  && a.interests.join('\n') === b.interests.join('\n');

const newForm = (key: string, draft: ChildDraft, fromDraft: boolean): Form => ({
  key, childId: null, draft, fromDraft, open: true, touched: false, refused: null,
});

const iconButton =
  'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl disabled:opacity-50';

/**
 * Children (14, KIDS 3.1): the family's children, oldest first. A row opens
 * the shared child form; each form saves on its own (4.2 or 4.4), and the
 * trash opens Remove (15). Children left in the registration draft open as
 * new forms (2.5).
 */
export default function ChildrenPage() {
  const { t } = useTranslation();
  const { isLoggedIn, userId } = useAuth();
  const queryClient = useQueryClient();
  const online = useOnline();
  const { coolingDown, start: startCooldown } = useCooldown();
  const [searchParams, setSearchParams] = useSearchParams();
  const [years] = useState(() => birthYearOptions());
  const query = useQuery({
    ...familyChildrenQuery,
    enabled: isLoggedIn,
    refetchOnMount: 'always',
    meta: { suppressErrorToast: true },
  });
  const [forms, setForms] = useState<Form[]>([]);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [counting, setCounting] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Removing | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeFailed, setRemoveFailed] = useState(false);
  const initialized = useRef(false);
  const nextKey = useRef(0);
  const formsRef = useRef(forms);
  const focusNext = useRef<string | null>(null);

  const list = query.data;
  const children = list?.children ?? [];
  const rules = list?.rules ?? defaultChildRules();
  const avatarIds = list?.avatar_ids ?? [...FIGURE_IDS];
  const fallbackFigure = avatarIds[0] ?? FIGURE_IDS[0];
  const byId = new Map(children.map((child) => [child.child_user_id, child]));
  const sorted = [...children].sort((a, b) => a.birth_year - b.birth_year);
  const newForms = forms.filter((form) => !form.childId);
  const savedForm = (childId: string) => forms.find((form) => form.childId === childId);

  const stored = (form: Form) => (form.childId ? byId.get(form.childId) : undefined);
  const changed = (form: Form) => {
    const child = stored(form);
    if (form.childId) return !!child && !sameDraft(form.draft, toDraft(child, fallbackFigure));
    return !isPristine(form.draft);
  };
  // Draft forms don't count: the draft keeps them (3.1.1).
  const dirty = forms.some((form) => !form.fromDraft && changed(form));
  const blocker = useLeaveGuard(dirty);

  useEffect(() => {
    formsRef.current = forms;
    if (focusNext.current) {
      document.getElementById(focusNext.current)?.focus();
      focusNext.current = null;
    }
  });

  // Forms open only after this visit's 4.1 answer (2.6).
  useEffect(() => {
    if (initialized.current || !query.isFetchedAfterMount || !query.isSuccess) return;
    initialized.current = true;
    const data = query.data;
    const slots = Math.max(0, data.rules.max_children - data.children.length);
    const unlimited = { ...data, rules: { ...data.rules, max_children: Number.MAX_SAFE_INTEGER } };
    const restored = restoreDraft(deviceStore.getChildrenDraft(), unlimited, years).filter((draft) => !isPristine(draft));
    const kept = restored.slice(0, slots);
    if (kept.length < restored.length) notifyError('E44', { values: { n: data.rules.max_children } });
    const next = kept.map((draft) => newForm(`new-${nextKey.current++}`, draft, true));
    const wantsNew = searchParams.get('new') === '1';
    if ((wantsNew || (data.children.length === 0 && next.length === 0)) && next.length < slots) {
      const used = [...data.children.map((child) => child.avatar_id), ...next.map((form) => form.draft.avatar_id)];
      const form = newForm(`new-${nextKey.current++}`, emptyChild(firstFreeFigure(data.avatar_ids, used)), false);
      next.push(form);
      if (wantsNew) focusNext.current = `${form.key}-nickname`;
    }
    if (wantsNew) setSearchParams({}, { replace: true });
    setForms(next);
    setReady(true);
  }, [query.isFetchedAfterMount, query.isSuccess, query.data, searchParams, setSearchParams, years]);

  // Draft forms keep writing to the draft; it is cleared when none is left (2.5).
  useEffect(() => {
    if (!ready) return;
    const drafts = forms.filter((form) => form.fromDraft).map((form) => form.draft);
    if (drafts.length > 0) deviceStore.setChildrenDraft(drafts);
    else deviceStore.clearChildrenDraft();
  }, [forms, ready]);

  if (!isLoggedIn) return <Navigate to="/" replace />;

  const editForm = (key: string, change: (form: Form) => Form) =>
    setForms((before) => before.map((form) => (form.key === key ? change(form) : form)));
  const dropForm = (key: string) => setForms((before) => before.filter((form) => form.key !== key));

  const toggle = (child: FamilyChild) => {
    const form = savedForm(child.child_user_id);
    if (!form) {
      setForms((before) => [
        ...before,
        { ...newForm(`child-${child.child_user_id}`, toDraft(child, fallbackFigure), false), childId: child.child_user_id },
      ]);
      return;
    }
    // Closing keeps unsaved changes, so opening again shows them.
    if (form.open && !changed(form)) dropForm(form.key);
    else editForm(form.key, (current) => ({ ...current, open: !current.open }));
    focusNext.current = `child-row-${child.child_user_id}`;
  };

  const addForm = () => {
    const used = [...children.map((child) => child.avatar_id), ...forms.map((form) => form.draft.avatar_id)];
    const form = newForm(`new-${nextKey.current++}`, emptyChild(firstFreeFigure(avatarIds, used)), false);
    focusNext.current = `${form.key}-nickname`;
    setForms((before) => [...before, form]);
  };

  /** What every screen does with a failure that isn't about a field (3.4). */
  const fail = (error: ChildError, key: string | null, retry?: () => void) => {
    switch (error) {
      case 'E05':
        sessionLost();
        return;
      case 'E03':
        startCooldown();
        notifyError('E03');
        return;
      case 'E41':
        if (key) {
          editForm(key, (form) => ({ ...form, touched: true, refused: nicknameKey(form.draft.nickname) }));
          focusNext.current = `${key}-nickname`;
        }
        refetchChildren(queryClient);
        return;
      case 'KIDS_E73':
        notifyError('KIDS_E73');
        if (key) dropForm(key);
        refetchChildren(queryClient);
        return;
      case 'E44':
        notifyError('E44', { values: { n: rules.max_children } });
        refetchChildren(queryClient);
        return;
      default:
        notifyError(error, { retry });
    }
  };

  const save = async (key: string) => {
    const form = formsRef.current.find((each) => each.key === key);
    if (!form || saving) return;
    setSaving(key);
    const fields = toFields(form.draft);
    const outcome = form.childId ? await updateChild(form.childId, fields) : await addChild(fields);
    setSaving(null);
    if (outcome.ok) {
      keepChild(queryClient, outcome.child);
      dropForm(key);
      notifyInfo('children.saved', { name: outcome.child.child_nickname });
      focusNext.current = `child-row-${outcome.child.child_user_id}`;
      return;
    }
    fail(outcome.error, key, () => void save(key));
  };

  /** 23 on a saved child: the figure is saved at once with the stored other fields (3.2). */
  const saveFigure = async (key: string, childId: string, avatarId: string): Promise<boolean> => {
    const child = byId.get(childId);
    if (!child) return true;
    const outcome = await updateChild(childId, { ...toFields(toDraft(child, fallbackFigure)), avatar_id: avatarId });
    if (outcome.ok) {
      keepChild(queryClient, outcome.child);
      editForm(key, (form) => ({ ...form, draft: { ...form.draft, avatar_id: avatarId } }));
      return true;
    }
    // The sheet's own שמירה is the retry, so the toast has none.
    fail(outcome.error, outcome.error === 'E41' ? null : key);
    return outcome.error === 'E05' || outcome.error === 'KIDS_E73' || outcome.error === 'E41';
  };

  /** The child's stories in the cached library list, fetched when there is none (2.3 step 1). */
  const countStories = async (childId: string) => {
    const queryKey = ['libraryStories', userId];
    try {
      const library =
        queryClient.getQueryData<LibraryList>(queryKey)
        ?? (await queryClient.fetchQuery({ queryKey, queryFn: storyRequests.getLibrary, staleTime: LIBRARY_STALE_MS }));
      return library ? storiesOf(library, childId) : null;
    } catch {
      return null;
    }
  };

  const askRemove = async (child: FamilyChild) => {
    setCounting(child.child_user_id);
    const stories = await countStories(child.child_user_id);
    setCounting(null);
    setRemoveFailed(false);
    setRemoving({ child, stories });
  };

  const confirmRemove = async (stories: StoriesChoice) => {
    if (!removing) return;
    const { child } = removing;
    const childId = child.child_user_id;
    setRemoveBusy(true);
    setRemoveFailed(false);
    const outcome = await removeChild(childId, stories);
    setRemoveBusy(false);
    if (outcome.ok) {
      if (outcome.gone) {
        // Removed elsewhere: what happened to the stories is the server's to say.
        refetchChildren(queryClient);
        void queryClient.invalidateQueries({ queryKey: ['libraryStories'] });
      } else {
        dropChild(queryClient, userId, childId, stories);
      }
      setForms((before) => before.filter((form) => form.childId !== childId));
      setRemoving(null);
      notifyInfo('children.removed', { name: child.child_nickname });
      return;
    }
    if (outcome.error === 'KIDS_E71') {
      setRemoveFailed(true);
      return;
    }
    setRemoving(null);
    fail(outcome.error, null, () => setRemoving(removing));
  };

  /** Errors for one form, against the family and the other open forms. */
  const errorsOf = (form: Form): ChildErrors => {
    const others = form.childId
      ? [
          ...children.filter((child) => child.child_user_id !== form.childId).map((child) => child.child_nickname),
          ...newForms.map((each) => each.draft.nickname),
        ]
      : [
          ...children.map((child) => child.child_nickname),
          ...newForms.slice(0, newForms.indexOf(form)).map((each) => each.draft.nickname),
        ];
    const [errors = {}] = validateChildren([form.draft], others, rules);
    const child = stored(form);
    return {
      nickname:
        errors.nickname ?? (form.refused && form.refused === nicknameKey(form.draft.nickname) ? 'E41' : undefined),
      // A stored year outside the range is kept and never blocks saving (2.1).
      birth_year: child && form.draft.birth_year === child.birth_year ? undefined : errors.birth_year,
    };
  };

  const yearsOf = (form: Form) => {
    const year = stored(form)?.birth_year;
    return year === undefined || years.includes(year) ? years : [...years, year].sort((a, b) => b - a);
  };

  const renderForm = (form: Form, index: number) => {
    const child = stored(form);
    const errors = errorsOf(form);
    const shown: ChildErrors = {
      nickname: errors.nickname && (form.touched || errors.nickname === 'E41') ? errors.nickname : undefined,
      birth_year: form.draft.birth_year !== null ? errors.birth_year : undefined,
    };
    const valid = !errors.nickname && !errors.birth_year;
    const isSaving = saving === form.key;
    const typedName = normalizeNickname(form.draft.nickname);
    const trashName = child?.child_nickname ?? typedName;
    const childId = form.childId;
    return (
      <ChildForm
        index={index}
        idBase={form.key}
        child={form.draft}
        rules={rules}
        avatarIds={avatarIds}
        years={yearsOf(form)}
        errors={shown}
        disabled={isSaving}
        onChange={(draft) => editForm(form.key, (current) => ({ ...current, draft }))}
        onNicknameBlur={() => editForm(form.key, (current) => ({ ...current, touched: true }))}
        onFigureSave={childId ? (avatarId) => saveFigure(form.key, childId, avatarId) : undefined}
        note={
          form.fromDraft && (
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-tzipur-sand px-3 py-1 text-xs font-bold text-tzipur-muted">
                {t('children.draft')}
              </span>
              <button type="button" className={textButtonClass} onClick={() => dropForm(form.key)}>
                {t('children.draftRemove')}
              </button>
            </div>
          )
        }
        actions={
          <div className="-me-2 -mt-1 flex shrink-0 items-center">
            {child && (
              <button
                id={`child-row-${child.child_user_id}`}
                type="button"
                aria-expanded="true"
                aria-label={t('children.rowName', { name: child.child_nickname, age: ageText(t, child) })}
                className={`${iconButton} text-tzipur-muted`}
                onClick={() => toggle(child)}
              >
                <ChevronUp className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
            {!form.fromDraft && (
              <button
                type="button"
                aria-label={trashName ? t('children.removeChild', { name: trashName }) : t('children.removeForm')}
                className={`${iconButton} text-tzipur-error`}
                disabled={counting === childId && childId !== null}
                onClick={() => (child ? void askRemove(child) : dropForm(form.key))}
              >
                {counting === childId && childId !== null ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        }
        footer={
          <Button
            type="button"
            fullWidth
            disabled={!changed(form) || !valid || saving !== null || coolingDown || !online}
            aria-busy={isSaving || undefined}
            onClick={() => void save(form.key)}
          >
            {isSaving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
            {t('children.save')}
          </Button>
        }
      />
    );
  };

  const room = rules.max_children - children.length - newForms.length;

  return (
    <Page title={t('children.title')} count={list ? `${children.length}/${rules.max_children}` : undefined}>
      {!online && <OfflineBanner />}

      {query.isError ? (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-3xl bg-tzipur-surface p-6 text-center">
          <p className="font-bold text-tzipur-brown">{t(errorKey('KIDS_E72'))}</p>
          <Button type="button" variant="secondary" disabled={query.isFetching} onClick={() => void query.refetch()}>
            {query.isFetching && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
            {t('register.retry')}
          </Button>
        </div>
      ) : !list ? (
        <div role="status" className="flex justify-center py-10">
          <Loader2 className="h-8 w-8 animate-spin text-tzipur-sky" aria-hidden="true" />
          <span className="sr-only">{t('register.loading')}</span>
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {sorted.map((child, i) => {
              const form = savedForm(child.child_user_id);
              return (
                <li key={child.child_user_id}>
                  {form?.open ? (
                    renderForm(form, i)
                  ) : (
                    <ChildRow child={child} expanded={false} disabled={!ready} onToggle={() => toggle(child)} />
                  )}
                </li>
              );
            })}
            {newForms.map((form, i) => (
              <li key={form.key}>{renderForm(form, sorted.length + i)}</li>
            ))}
          </ul>
          <div aria-live="polite">
            {room > 0 ? (
              <button
                type="button"
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-tzipur-border font-bold text-tzipur-sky disabled:opacity-50"
                disabled={!ready}
                onClick={addForm}
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
                {t('children.add')}
              </button>
            ) : (
              <p className="text-center text-sm text-tzipur-muted">{t(errorKey('E44'), { n: rules.max_children })}</p>
            )}
          </div>
        </>
      )}

      {removing && (
        <RemoveChildDialog
          child={removing.child}
          stories={removing.stories}
          busy={removeBusy}
          failed={removeFailed}
          onConfirm={(stories) => void confirmRemove(stories)}
          onCancel={() => setRemoving(null)}
        />
      )}
      <LeaveDialog blocker={blocker} />
    </Page>
  );
}
