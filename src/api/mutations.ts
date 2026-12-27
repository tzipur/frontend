import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { authRequests, type AuthRequest } from './auth';
import {
  storyRequests, type GenerateStoryPayload, type EditStoryPayload, type FetchedStory, type LibraryList,
  type StoryChanges, type StorySummary,
} from './stories';
import { addToList, changeInList, countInList, removeFromList, replaceInList, saveInList } from './libraryCache';

// Auth Mutations
export const useLogin = () => {
  return useMutation({
    mutationFn: (data: AuthRequest) => authRequests.login(data),
    meta: { errorMessage: 'auth.loginError' },
  });
};

// Story Mutations
export const useGenerateStory = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: GenerateStoryPayload) => storyRequests.generateStory(data),
    meta: { errorMessage: 'creation.generateError' },
    onSuccess: () => {
      // Invalidate library queries to refetch after generation
      queryClient.invalidateQueries({ queryKey: ['libraryStories'] });
    },
  });
};

export const useEditStory = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ storyId, data }: { storyId: string; data: EditStoryPayload }) =>
      storyRequests.editStory({ storyId, data }),
    meta: { errorMessage: 'preview.editError' },
    onSuccess: (_, variables) => {
      // Invalidate the specific story query after edit
      queryClient.invalidateQueries({ queryKey: ['story', variables.storyId] });
      queryClient.invalidateQueries({ queryKey: ['libraryStories'] });
    },
  });
};

// Approve (finalize) a story for reading + illustration. Distinct from saving to
// a shelf (useSaveStory, registered-only): the story stays unsaved, under "ready
// to read". On success the story query is invalidated so the reader fetches the
// finalized, illustrated version.
export const useApproveStory = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (storyId: string) => storyRequests.approveStory(storyId),
    meta: { errorMessage: 'reading.approveError' },
    onSuccess: (_, storyId) => {
      queryClient.invalidateQueries({ queryKey: ['story', storyId] });
      queryClient.invalidateQueries({ queryKey: ['libraryStories'] });
    },
  });
};

const LIBRARY_KEY = ['libraryStories'];

/** Every cached copy of the library list (one per user key) takes the change. */
const updateLists = (queryClient: QueryClient, change: (list: LibraryList) => LibraryList) =>
  queryClient.setQueriesData<LibraryList>({ queryKey: LIBRARY_KEY }, (list) => (list ? change(list) : list));

const updateStory = (queryClient: QueryClient, storyId: string, change: (story: FetchedStory) => FetchedStory) =>
  queryClient.setQueryData<FetchedStory>(['story', storyId], (story) => (story ? change(story) : story));

/**
 * Save a ready story to a shelf (LIB 4.2). On success the card moves from
 * "ready to read" to its shelf in the cached list, with no new fetch (2.3 step
 * 4). The caller shows the toasts: they depend on the screen (LIB 4.2 cases).
 */
export const useSaveStory = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: storyRequests.saveStory,
    meta: { suppressErrorToast: true },
    onSuccess: (answer, { storyId }) => {
      const createdFor = answer.created_for ?? null;
      updateLists(queryClient, (list) => saveInList(list, storyId, createdFor));
      updateStory(queryClient, storyId, (story) => ({
        ...story, status: 'approved', created_for: createdFor, expires_at: null, edits_left: null,
      }));
    },
  });
};

/** The cached lists as they were before an optimistic change, to put back if the call fails. */
interface ListsBefore {
  lists: [readonly unknown[], LibraryList | undefined][];
}

/** Change every cached list at once, and keep what they were (LIB 2.6). */
async function changeLists(queryClient: QueryClient, change: (list: LibraryList) => LibraryList): Promise<ListsBefore> {
  await queryClient.cancelQueries({ queryKey: LIBRARY_KEY });
  const lists = queryClient.getQueriesData<LibraryList>({ queryKey: LIBRARY_KEY });
  updateLists(queryClient, change);
  return { lists };
}

const restoreLists = (queryClient: QueryClient, before: ListsBefore | undefined) => {
  for (const [key, list] of before?.lists ?? []) queryClient.setQueryData(key, list);
};

/**
 * Change a saved story's favorite, tags or shelf (LIB 4.3). The cached list
 * changes at once and goes back if the call fails (2.6); the caller shows the
 * toasts.
 */
export const useUpdateStory = () => {
  const queryClient = useQueryClient();
  return useMutation<StorySummary, unknown, { storyId: string; changes: StoryChanges }, ListsBefore>({
    mutationFn: storyRequests.updateStory,
    meta: { suppressErrorToast: true },
    onMutate: ({ storyId, changes }) => changeLists(queryClient, (list) => changeInList(list, storyId, changes)),
    onError: (_error, _variables, before) => restoreLists(queryClient, before),
    onSuccess: (summary, { storyId }) => {
      updateLists(queryClient, (list) => replaceInList(list, summary));
      updateStory(queryClient, storyId, (story) => ({ ...story, created_for: summary.created_for ?? null }));
    },
  });
};

/**
 * Copy a saved story onto a shelf (LIB 4.4). Not optimistic: the copy joins
 * the cached list from the answer. The caller shows the toasts.
 */
export const useDuplicateStory = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: storyRequests.duplicateStory,
    meta: { suppressErrorToast: true },
    onSuccess: (copy) => updateLists(queryClient, (list) => addToList(list, copy)),
  });
};

/**
 * Count one read to the end (LIB 4.6): never retried, never shows an error.
 * The cached list and story take the new count, so a ready card offers שמירה.
 */
export const useCountRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: storyRequests.countRead,
    retry: false,
    meta: { suppressErrorToast: true },
    onSuccess: (readCount, storyId) => {
      updateLists(queryClient, (list) => countInList(list, storyId, readCount));
      updateStory(queryClient, storyId, (story) => ({ ...story, read_count: readCount }));
    },
  });
};

/**
 * Delete a story (LIB 4.5). The card leaves the cached list at once and comes
 * back if the call fails (2.6, E-55); the caller shows the toasts.
 */
export const useDeleteStory = () => {
  const queryClient = useQueryClient();
  return useMutation<void, unknown, string, ListsBefore>({
    mutationFn: storyRequests.deleteStory,
    meta: { suppressErrorToast: true },
    onMutate: (storyId) => changeLists(queryClient, (list) => removeFromList(list, storyId)),
    onError: (_error, _storyId, before) => restoreLists(queryClient, before),
    onSuccess: (_answer, storyId) => queryClient.removeQueries({ queryKey: ['story', storyId] }),
  });
};
