// The nickname-and-PIN registration, replaced by the email registration
// (REG 4.6 POST /users/me/registration). The backend route is removed (REG 10).
//
// Was in src/api/auth.ts, inside authRequests:
//
//   register: async (data: AuthRequest): Promise<AuthResponse> => {
//     if (isOffline) {
//       return { user_id: getUserId() || crypto.randomUUID() };
//     }
//     const response = await api.post<AuthResponse>('/users/register', data);
//     return response.data;
//   },
//
// Was in src/api/mutations.ts:
//
//   export const useRegister = () => {
//     return useMutation({
//       mutationFn: (data: AuthRequest) => authRequests.register(data),
//       meta: { errorMessage: 'auth.registerError' },
//     });
//   };
export {};
