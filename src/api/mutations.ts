import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { authRequests, type AuthRequest } from './auth';
import {
  storyRequests, type GenerateStoryPayload, type EditStoryPayload, type FetchedStory, type LibraryList,
} from './stories';
import { countInList, moveInList, replaceInList, saveInList } from './libraryCache';
import { profileRequests, type ProfileData } from './profile';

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

interface MoveContext {
  lists: [readonly unknown[], LibraryList | undefined][];
}

/**
 * Move a saved story to another shelf (LIB 4.3). The cached list changes at
 * once and goes back if the call fails (2.6); the caller shows the toasts.
 */
export const useMoveStory = () => {
  const queryClient = useQueryClient();
  return useMutation<Awaited<ReturnType<typeof storyRequests.moveStory>>, unknown,
    { storyId: string; createdFor: string | null }, MoveContext>({
    mutationFn: storyRequests.moveStory,
    meta: { suppressErrorToast: true },
    onMutate: async ({ storyId, createdFor }) => {
      await queryClient.cancelQueries({ queryKey: LIBRARY_KEY });
      const lists = queryClient.getQueriesData<LibraryList>({ queryKey: LIBRARY_KEY });
      updateLists(queryClient, (list) => moveInList(list, storyId, createdFor));
      return { lists };
    },
    onError: (_error, _variables, context) => {
      for (const [key, list] of context?.lists ?? []) queryClient.setQueryData(key, list);
    },
    onSuccess: (summary, { storyId }) => {
      updateLists(queryClient, (list) => replaceInList(list, summary));
      updateStory(queryClient, storyId, (story) => ({ ...story, created_for: summary.created_for ?? null }));
    },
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

export const useDeleteStory = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (storyId: string) => storyRequests.deleteStory(storyId),
    meta: { errorMessage: 'library.deleteError' },
    onSuccess: () => {
      // Invalidate library queries to reflect deletion
      queryClient.invalidateQueries({ queryKey: ['libraryStories'] });
    },
  });
};

// Profile Mutations
export const useUpdateProfile = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ProfileData) => profileRequests.updateProfile(data),
    meta: { errorMessage: 'profile.updateError' },
    onSuccess: () => {
      // Invalidate profile query to refetch updated data
      queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
  });
};
