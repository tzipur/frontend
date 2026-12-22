import { useQuery } from '@tanstack/react-query';
import { storyRequests } from './stories';
import { profileRequests } from './profile';
import { registrationRequests } from './registration';

// Story Queries
/** `quiet` skips the error toast: the main page (18) shows its library card without counts instead (LIB E-50). */
export const useLibraryStories = (userId: string | null, { quiet = false } = {}) => {
  return useQuery({
    queryKey: ['libraryStories', userId],
    queryFn: () => storyRequests.getLibrary(userId!),
    enabled: !!userId,
    meta: { errorMessage: 'library.fetchError', suppressErrorToast: quiet },
  });
};

/** KIDS 4.1: the family's active children. A failure shows no error; screens leave the figures out (LIB 3.1). */
export const useFamilyChildren = (enabled: boolean = true) => {
  return useQuery({
    queryKey: ['familyChildren'],
    queryFn: registrationRequests.listChildren,
    enabled,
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
