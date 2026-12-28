import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { familyChildrenQuery, useDeleteStory, useDuplicateStory, useUpdateStory } from '../api';
import type { StoryChanges, StorySummary } from '../api/stories';
import ConfirmDialog from '../components/ConfirmDialog';
import ShelfPicker from '../components/ShelfPicker';
import StoryActionsSheet from '../components/library/StoryActionsSheet';
import TagsSheet from '../components/library/TagsSheet';
import { sameTag, tagCounts } from '../lib/libraryView';
import { shelfChildOf, type ShelfChild } from '../lib/shelves';
import { notifyError, notifyInfo } from '../pages/Register/lib/notify';
import type { LibErrorId } from '../pages/Register/lib/errors';
import { useHistoryOverlay } from './useHistoryOverlay';
import { notifyShelf } from './useSaveFlow';

type Open = { sheet: 'actions' | 'tags' | 'move' | 'duplicate' | 'delete'; storyId: string };
type HttpError = { response?: { status?: number; data?: { detail?: unknown } } };

interface Options {
  /** Every saved story: a sheet finds its story here, so it always shows the latest. */
  stories: StorySummary[];
  children: ShelfChild[];
}

/**
 * What a saved story's card can do (LIB 3.3, 3.5–3.7): the star, and the ⋯
 * sheet (20) with tags (21), move and duplicate (22) and delete (3.5.1).
 * Favorite, tags, move and delete change the card at once and undo on failure
 * (2.6); a duplicate waits for its answer. Render `sheets` once on the page.
 * The open sheet is a history entry, so back closes it (3.4); going from one
 * sheet to the next replaces it.
 */
export function useStoryActions({ stories, children }: Options) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const update = useUpdateStory();
  const duplicate = useDuplicateStory();
  const remove = useDeleteStory();
  const [open, openSheet, close] = useHistoryOverlay<Open>('storySheet');
  // The story went away (deleted, or gone on another device): its sheet closes.
  const story = open ? stories.find((each) => each.story_id === open.storyId) : undefined;

  const refetch = (withChildren: boolean) => {
    void queryClient.invalidateQueries({ queryKey: ['libraryStories'] });
    if (withChildren) void queryClient.invalidateQueries({ queryKey: familyChildrenQuery.queryKey });
  };

  /** LIB 4.3–4.5's failures, by status and code only (9.1). `otherwise` is the network or server error. */
  const failed = (error: unknown, otherwise: LibErrorId, shelfChosen = false) => {
    const status = (error as HttpError)?.response?.status;
    const detail = (error as HttpError)?.response?.data?.detail;
    if (status === 403 && shelfChosen) {
      // The chosen child was removed on another device.
      close();
      notifyError('LIB_E60');
      refetch(true);
    } else if (status === 401 || status === 403) {
      close();
      window.dispatchEvent(new Event('auth_error'));
    } else if (status === 404) {
      close();
      notifyError('LIB_E52');
      refetch(false);
    } else if (status === 409 && detail === 'library_full') {
      close();
      notifyError('LIB_E59');
    } else if (status !== undefined && status < 500) {
      close();
      notifyError('E02');
    } else {
      notifyError(otherwise);
    }
  };

  const change = (target: StorySummary, changes: StoryChanges, onSuccess?: (summary: StorySummary) => void) =>
    update.mutate(
      { storyId: target.story_id, changes },
      { onSuccess, onError: (error) => failed(error, 'LIB_E53', changes.created_for !== undefined && changes.created_for !== null) },
    );

  const toggleFavorite = (target: StorySummary) => change(target, { is_favorite: !target.is_favorite });

  const openActions = (target: StorySummary) => openSheet({ sheet: 'actions', storyId: target.story_id });

  /** The shelf a story is on: its child's, or the general one when that child isn't active. */
  const shelfOf = (target: StorySummary) => shelfChildOf(target.created_for, children)?.child_user_id ?? null;
  const shelfName = (target: StorySummary) => {
    const child = shelfChildOf(target.created_for, children);
    return child ? t('library.shelf.childTitle', { name: child.child_nickname ?? '' }) : t('library.shelf.generalTitle');
  };

  let sheets = null;
  if (open && story) {
    const go = (sheet: Open['sheet']) => openSheet({ sheet, storyId: story.story_id });
    if (open.sheet === 'actions') {
      sheets = (
        <StoryActionsSheet
          story={story}
          shelfName={shelfName(story)}
          onFavorite={() => {
            close();
            toggleFavorite(story);
          }}
          onTags={() => go('tags')}
          onMove={() => go('move')}
          onDuplicate={() => go('duplicate')}
          onDelete={() => go('delete')}
          onClose={close}
        />
      );
    } else if (open.sheet === 'tags') {
      const own = story.labels ?? [];
      const familyTags = tagCounts(stories).map(({ tag }) => tag).filter((tag) => !own.some((each) => sameTag(each, tag)));
      sheets = (
        <TagsSheet
          tags={own}
          familyTags={familyTags}
          onSave={(labels) => {
            close();
            change(story, { labels });
          }}
          onClose={close}
        />
      );
    } else if (open.sheet === 'move') {
      sheets = (
        <ShelfPicker
          mode="move"
          storyTitle={story.title}
          shelves={children}
          current={shelfOf(story)}
          onPick={(createdFor) => {
            close();
            change(story, { created_for: createdFor }, (summary) => notifyShelf('moved', summary.created_for ?? null, children));
          }}
          onClose={close}
        />
      );
    } else if (open.sheet === 'duplicate') {
      sheets = (
        <ShelfPicker
          mode="duplicate"
          storyTitle={story.title}
          shelves={children}
          current={shelfOf(story)}
          busy={duplicate.isPending}
          onPick={(createdFor) =>
            duplicate.mutate(
              { storyId: story.story_id, createdFor },
              {
                onSuccess: (copy) => {
                  close();
                  notifyShelf('duplicated', copy.created_for ?? null, children);
                },
                // E-54 keeps the picker open, for another try.
                onError: (error) => failed(error, 'LIB_E54', createdFor !== null),
              },
            )
          }
          onClose={close}
        />
      );
    } else {
      sheets = (
        <ConfirmDialog
          title={t('library.delete.title')}
          body={t('library.delete.body', { title: story.title ?? '' })}
          icon={<Trash2 size={24} />}
          confirmLabel={t('library.delete.confirm')}
          destructive
          onConfirm={() => {
            close();
            remove.mutate(story.story_id, {
              onSuccess: () => notifyInfo('library.toast.deleted'),
              onError: (error) => failed(error, 'LIB_E55'),
            });
          }}
          onCancel={close}
        />
      );
    }
  }

  return { toggleFavorite, openActions, shelfName, sheets };
}
