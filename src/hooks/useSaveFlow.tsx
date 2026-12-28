import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { familyChildrenQuery, useFamilyChildren, useSaveStory } from '../api';
import type { ChildrenList } from '../api/registration';
import { useAuth } from './useAuth';
import { useHistoryOverlay } from './useHistoryOverlay';
import ShelfPicker from '../components/ShelfPicker';
import { deviceStore } from '../lib/deviceStore';
import { shelfChildOf, type ShelfChild } from '../lib/shelves';
import { notifyError, notifyInfo } from '../pages/Register/lib/notify';

/** The story being saved: what the flow and the picker need of it. */
export interface SaveTarget {
  story_id: string;
  title?: string | null;
  created_for?: string | null;
}

interface Options {
  /** After E-52: the story is gone. The end page leaves for the main page. */
  onGone?: () => void;
  /** The story is on a shelf now: a child id, or null for the general shelf. */
  onSaved?: (storyId: string, createdFor: string | null) => void;
}

type HttpError = { response?: { status?: number; data?: { detail?: unknown } } };

/** The toast that names the shelf a story went to (LIB 2.3 step 4). */
export function notifyShelf(kind: 'saved' | 'moved' | 'duplicated', createdFor: string | null, children: ShelfChild[]) {
  const child = shelfChildOf(createdFor, children);
  if (child) notifyInfo(`library.toast.${kind}ToChild`, { name: child.child_nickname ?? '' });
  else if (createdFor === null) notifyInfo(`library.toast.${kind}ToGeneral`);
  // A child the cached list doesn't know yet: say it was saved, not where.
  else notifyInfo(`library.toast.${kind}`);
}

/**
 * Saving a story to a shelf (LIB 2.3, 4.2), the same from the end page (35)
 * and a ready card (05):
 *  - no registered parent signed in: the wish is kept on the device, and they
 *    go to registration, or to login on a device that had an account; the main
 *    page asks for the shelf afterwards (useSaveIntent);
 *  - the story was made for an active child: straight to that child's shelf;
 *  - no child, and the family has children: the picker (22) asks which shelf;
 *  - no children: the general shelf.
 * Render `picker` where the sheet should open.
 */
export function useSaveFlow({ onGone, onSaved }: Options = {}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isLoggedIn } = useAuth();
  const save = useSaveStory();
  const family = useFamilyChildren(isLoggedIn);
  // The picker is a history entry, so back closes it (LIB 3.4).
  const [picking, openPicker, closePicker] = useHistoryOverlay<SaveTarget>('savePicker');
  const children = family.data?.children ?? [];

  const refetch = (withChildren: boolean) => {
    void queryClient.invalidateQueries({ queryKey: ['libraryStories'] });
    if (withChildren) void queryClient.invalidateQueries({ queryKey: familyChildrenQuery.queryKey });
  };

  /** LIB 4.2 cases 3–7, branching on the status and code only (LIB 9.1). */
  const failed = (error: unknown, story: SaveTarget, createdFor: string | null | undefined) => {
    const status = (error as HttpError)?.response?.status;
    const detail = (error as HttpError)?.response?.data?.detail;
    if (status === 401) {
      // The session is gone: the app-wide sign-out, as for any other call.
      closePicker();
      window.dispatchEvent(new Event('auth_error'));
    } else if (status === 404) {
      notifyError('LIB_E52');
      refetch(false);
      // The end page leaves for the main page, in place of the picker's entry.
      if (onGone) onGone();
      else closePicker();
    } else if (status === 409 && detail === 'library_full') {
      closePicker();
      notifyError('LIB_E59');
    } else if (status === 403 && createdFor) {
      // The chosen child was removed on another device.
      closePicker();
      notifyError('LIB_E60');
      refetch(true);
    } else if (status !== undefined && status < 500) {
      closePicker();
      notifyError('E02');
    } else {
      // No connection, no answer or a server error: the button (or the picker) stays.
      notifyError('LIB_E51', { retry: () => submit(story, createdFor) });
    }
  };

  /** `createdFor` undefined: the shelf the story was made for. A string or null: the parent's choice. */
  const submit = (story: SaveTarget, createdFor?: string | null) => {
    save.mutate(
      { storyId: story.story_id, createdFor },
      {
        onSuccess: (answer) => {
          closePicker();
          const shelf = answer.created_for ?? null;
          // The children as cached now: start() may have just loaded them.
          const known = queryClient.getQueryData<ChildrenList>(familyChildrenQuery.queryKey)?.children ?? [];
          notifyShelf('saved', shelf, known);
          onSaved?.(story.story_id, shelf);
        },
        onError: (error) => failed(error, story, createdFor),
      },
    );
  };

  const start = async (story: SaveTarget) => {
    if (save.isPending) return;
    if (!isLoggedIn) {
      deviceStore.setSaveIntent(story.story_id);
      navigate(deviceStore.isKnownUser() ? '/login' : '/register');
      return;
    }
    let known: ShelfChild[];
    try {
      known = (await queryClient.ensureQueryData(familyChildrenQuery)).children;
    } catch {
      // The children didn't load: the server puts the story where it belongs.
      known = [];
    }
    if (shelfChildOf(story.created_for, known) || known.length === 0) submit(story);
    else openPicker({ story_id: story.story_id, title: story.title ?? null, created_for: story.created_for ?? null });
  };

  const picker = picking && (
    <ShelfPicker
      mode="save"
      storyTitle={picking.title}
      shelves={children}
      busy={save.isPending}
      onPick={(createdFor) => submit(picking, createdFor)}
      onClose={closePicker}
    />
  );

  return { start, picker, isSaving: save.isPending, children, childrenLoaded: family.isSuccess };
}
