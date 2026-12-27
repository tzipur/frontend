import { useQuery } from '@tanstack/react-query';
import { storyRequests } from './stories';
import { profileRequests } from './profile';
import { registrationRequests } from './registration';

// Story Queries
/** LIB 2.6: opening 18 or 05 fetches the list again once the cached copy is older than this. */
export const LIBRARY_STALE_MS = 30_000;

/**
 * The one cached library list (LIB 4.1, 2.6) behind 18, 05 and 06: saved
 * stories and the parent's ready ones. Keyed by user so another account on the
 * device never sees it. No toast: 18 shows its card without counts and 05
 * shows E-50 in place of the shelves.
 */
export const useLibraryStories = (userId: string | null) => {
  return useQuery({
    queryKey: ['libraryStories', userId],
    queryFn: storyRequests.getLibrary,
    enabled: !!userId,
    staleTime: LIBRARY_STALE_MS,
    meta: { suppressErrorToast: true },
  });
};

/** KIDS 4.1, shared by the hook below and code that must wait for the list (the save flow). */
export const familyChildrenQuery = {
  queryKey: ['familyChildren'],
  queryFn: registrationRequests.listChildren,
};

/**
 * KIDS 4.1: the family's active children, fetched again once older than 30
 * seconds (KIDS 2.6). A failure shows no error; screens leave the figures out (LIB 3.1).
 */
export const useFamilyChildren = (enabled: boolean = true) => {
  return useQuery({
    ...familyChildrenQuery,
    enabled,
    staleTime: LIBRARY_STALE_MS,
    meta: { suppressErrorToast: true },
  });
};

export const useStory = (storyId: string | null) => {
  return useQuery({
    queryKey: ['story', storyId],
    queryFn: () => storyRequests.getStory(storyId!),
    enabled: !!storyId,
    meta: { errorMessage: 'reading.fetchError', suppressErrorToast: true },
  });
};

// Profile Queries
export const useProfile = (userId: string | null, enabled: boolean = true) => {
  return useQuery({
    queryKey: ['profile', userId],
    queryFn: profileRequests.getProfile,
    enabled: enabled && !!userId,
    meta: { errorMessage: 'profile.fetchError' },
  });
};
