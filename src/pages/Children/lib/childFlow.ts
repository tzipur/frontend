import type { QueryClient } from '@tanstack/react-query';
import { accountRequests, type ChildFields, type StoriesChoice } from '../../../api/account';
import { registrationRequests, type ChildrenList, type FamilyChild } from '../../../api/registration';
import type { LibraryList } from '../../../api/stories';
import { familyChildrenQuery } from '../../../api/queries';
import { sendWithRefresh, type Sent } from '../../../lib/apiCall';
import { reportError, type AnyErrorId } from '../../Register/lib/errors';
import { nicknameKey, normalizeInterest, normalizeNickname, type ChildDraft } from '../../Register/lib/validation';

/**
 * The children screens' calls (KIDS 4.2–4.4) and how each failure maps to
 * the error catalog (3.1–3.3). Nothing here touches the screen.
 */

export type ChildError = Extract<AnyErrorId, 'E02' | 'E03' | 'E05' | 'E41' | 'E44' | 'KIDS_E70' | 'KIDS_E71' | 'KIDS_E73'>;
export type SaveChildOutcome = { ok: true; child: FamilyChild } | { ok: false; error: ChildError };
export type RemoveChildOutcome = { ok: true; gone: boolean } | { ok: false; error: ChildError };

/** The 4.2 or 4.4 body for a form that passed validation. */
export const toFields = (form: ChildDraft): ChildFields => ({
  child_nickname: normalizeNickname(form.nickname),
  birth_year: form.birth_year as number,
  gender: form.gender,
  avatar_id: form.avatar_id,
  interests: form.interests.map(normalizeInterest).filter(Boolean),
});

/** A stored child as a form. */
export const toDraft = (child: FamilyChild, fallbackFigure: string): ChildDraft => ({
  avatar_id: child.avatar_id ?? fallbackFigure,
  nickname: child.child_nickname,
  birth_year: child.birth_year,
  gender: child.gender,
  interests: child.interests,
});

/** Failures every call maps the same way. */
function common(failed: Extract<Sent<never>, { ok: false }>): ChildError | null {
  const { status } = failed;
  if (status === 401) return 'E05';
  if (status === 429) return 'E03';
  if (status === 403 || status === 422) {
    reportError('E02', status);
    return 'E02';
  }
  return null;
}

/** After a lost answer the child may exist: one with the same nickname and birth year is it. */
async function findSaved(fields: ChildFields): Promise<FamilyChild | null> {
  try {
    const { children } = await registrationRequests.listChildren();
    const key = nicknameKey(fields.child_nickname);
    return children.find((child) => nicknameKey(child.child_nickname) === key && child.birth_year === fields.birth_year) ?? null;
  } catch {
    return null;
  }
}

/** KIDS 4.2. A 409 is a nickname another child has (E-41); a 404 is a child removed elsewhere (E-73). */
export async function updateChild(childId: string, fields: ChildFields): Promise<SaveChildOutcome> {
  const sent = await sendWithRefresh(() => accountRequests.updateChild(childId, fields));
  if (sent.ok) return { ok: true, child: sent.data };
  if (sent.status === 409) return { ok: false, error: 'E41' };
  if (sent.status === 404) return { ok: false, error: 'KIDS_E73' };
  const error = common(sent);
  if (error) return { ok: false, error };
  reportError('KIDS_E70', sent.status);
  return { ok: false, error: 'KIDS_E70' };
}

/** KIDS 4.4 from 14: one child per call. A 409 may follow a lost answer, so the list says whether it was saved. */
export async function addChild(fields: ChildFields): Promise<SaveChildOutcome> {
  const sent = await sendWithRefresh(() => accountRequests.addChild(fields));
  if (sent.ok) {
    if (sent.data) return { ok: true, child: { child_user_id: sent.data, ...fields } };
    const found = await findSaved(fields);
    return found ? { ok: true, child: found } : { ok: false, error: 'KIDS_E70' };
  }
  if (sent.status === 409) {
    const found = await findSaved(fields);
    return found ? { ok: true, child: found } : { ok: false, error: 'E41' };
  }
  if (sent.status === 400) return { ok: false, error: 'E44' };
  const error = common(sent);
  if (error) return { ok: false, error };
  reportError('KIDS_E70', sent.status);
  return { ok: false, error: 'KIDS_E70' };
}

/** KIDS 4.3. A 404 means the child is already gone, which is what the parent wanted. */
export async function removeChild(childId: string, stories: StoriesChoice): Promise<RemoveChildOutcome> {
  const sent = await sendWithRefresh(() => accountRequests.removeChild(childId, stories));
  if (sent.ok) return { ok: true, gone: false };
  if (sent.status === 404) return { ok: true, gone: true };
  const error = common(sent);
  if (error) return { ok: false, error };
  reportError('KIDS_E71', sent.status);
  return { ok: false, error: 'KIDS_E71' };
}

/** The child's stories in a library list (KIDS 2.3 step 1): saved ones for the child, and the ready ones. */
export const storiesOf = (list: LibraryList, childId: string) =>
  list.stories.filter((story) => story.created_for === childId).length
  + list.ready.filter((story) => story.created_for === childId).length;

/** The cached copies take a saved child (KIDS 2.6). */
export function keepChild(queryClient: QueryClient, child: FamilyChild) {
  queryClient.setQueryData<ChildrenList>(familyChildrenQuery.queryKey, (list) => {
    if (!list) return list;
    const known = list.children.some((each) => each.child_user_id === child.child_user_id);
    return {
      ...list,
      children: known
        ? list.children.map((each) => (each.child_user_id === child.child_user_id ? child : each))
        : [...list.children, child],
    };
  });
}

/** The cached copies lose a removed child; the library moves or drops their stories (KIDS 2.3 step 4). */
export function dropChild(queryClient: QueryClient, userId: string | null, childId: string, stories: StoriesChoice) {
  queryClient.setQueryData<ChildrenList>(familyChildrenQuery.queryKey, (list) =>
    list && { ...list, children: list.children.filter((each) => each.child_user_id !== childId) });
  queryClient.setQueryData<LibraryList>(['libraryStories', userId], (list) => {
    if (!list) return list;
    if (stories === 'delete') {
      return {
        ...list,
        stories: list.stories.filter((story) => story.created_for !== childId),
        ready: list.ready.filter((story) => story.created_for !== childId),
      };
    }
    const move = <T extends { created_for?: string | null }>(story: T): T =>
      story.created_for === childId ? { ...story, created_for: null } : story;
    return { ...list, stories: list.stories.map(move), ready: list.ready.map(move) };
  });
}

/** Re-reads the children list after a 404 or a 409 (KIDS 2.6). */
export const refetchChildren = (queryClient: QueryClient) =>
  void queryClient.invalidateQueries({ queryKey: familyChildrenQuery.queryKey });
