// The V1 family profile's save (POST /users/profile), used only by the
// ProfileSetup page. My children (14, KIDS 4.2) saves each child with
// accountRequests.updateChild / addChild instead. profileRequests.updateProfile
// in src/api/profile.ts is still there, unused.
//
// Was in src/api/mutations.ts:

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
