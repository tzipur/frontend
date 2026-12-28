import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { familyChildrenQuery, useUpdateStory } from '../../api';
import type { LibraryList } from '../../api/stories';
import ShelfPicker from '../../components/ShelfPicker';
import { useHistoryOverlay } from '../../hooks/useHistoryOverlay';
import { notifyShelf, useSaveFlow } from '../../hooks/useSaveFlow';
import { deviceStore } from '../../lib/deviceStore';
import type { ShelfChild } from '../../lib/shelves';
import { notifyError } from '../Register/lib/notify';

type HttpError = { response?: { status?: number } };

interface Target {
  story_id: string;
  title?: string | null;
}

/**
 * The end of a guest's Save (LIB 2.3, screensDesign's Save rules): Save sent
 * them to register or log in, and that moved their story to the general shelf
 * (REG 2.4, SIGN). Back on the main page, a family with children is asked
 * which shelf it belongs on. A story still under ready to read takes the normal
 * save flow. The wish is forgotten once the list has loaded, whatever it holds.
 */
export function useSaveIntent(list: LibraryList | undefined, children: ShelfChild[] | undefined) {
  const queryClient = useQueryClient();
  const move = useUpdateStory();
  const saveFlow = useSaveFlow();
  const [intent] = useState(() => deviceStore.getSaveIntent());
  // Decided once, from the first list: ask, or not.
  const [decision, setDecision] = useState<'pending' | 'ask' | 'done'>(intent ? 'pending' : 'done');
  if (decision === 'pending' && list && children) {
    const saved = list.stories.find((story) => story.story_id === intent);
    setDecision(saved && !saved.created_for && children.length > 0 ? 'ask' : 'done');
  }
  // The question is a history entry, so back closes it (LIB 3.4). It opens once.
  const [askingId, openAsk, closeAsk] = useHistoryOverlay<string>('shelfQuestion');
  const asked = useRef(false);
  useEffect(() => {
    if (decision !== 'ask' || !intent || asked.current) return;
    asked.current = true;
    openAsk(intent);
  }, [decision, intent, openAsk]);
  const asking: Target | null = askingId
    ? list?.stories.find((story) => story.story_id === askingId) ?? null
    : null;

  // Forget the wish on the device; a story still under ready to read takes the save flow.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !intent || !list || !children) return;
    started.current = true;
    deviceStore.clearSaveIntent();
    const ready = list.ready.find((story) => story.story_id === intent);
    if (ready) void saveFlow.start(ready);
  }, [intent, list, children, saveFlow]);

  const refetch = (withChildren: boolean) => {
    void queryClient.invalidateQueries({ queryKey: ['libraryStories'] });
    if (withChildren) void queryClient.invalidateQueries({ queryKey: familyChildrenQuery.queryKey });
  };

  const pick = (story: Target, createdFor: string | null) => {
    if (createdFor === null) {
      // It is on the general shelf already.
      closeAsk();
      notifyShelf('saved', null, children ?? []);
      return;
    }
    move.mutate(
      { storyId: story.story_id, changes: { created_for: createdFor } },
      {
        onSuccess: () => {
          closeAsk();
          notifyShelf('saved', createdFor, children ?? []);
        },
        onError: (error) => {
          closeAsk();
          const status = (error as HttpError)?.response?.status;
          if (status === 401) {
            window.dispatchEvent(new Event('auth_error'));
          } else if (status === 403) {
            notifyError('LIB_E60');
            refetch(true);
          } else if (status === 404) {
            notifyError('LIB_E52');
            refetch(false);
          } else {
            // The card went back to the general shelf (the optimistic move rolled back).
            notifyError('LIB_E53');
          }
        },
      },
    );
  };

  const picker = asking ? (
    <ShelfPicker
      mode="save"
      storyTitle={asking.title}
      shelves={children ?? []}
      busy={move.isPending}
      onPick={(createdFor) => pick(asking, createdFor)}
      onClose={closeAsk}
    />
  ) : (
    saveFlow.picker
  );

  return { picker };
}
