# unusedCode

Code that nothing in `src` imports any more, kept here instead of deleted.
Paths mirror where each file lived under `src`. Nothing here is built, type-checked or linted.

| Path | What it was | Why it's here |
|---|---|---|
| `src/lib/api.ts` | Mock `regenerateStoryWithEdits` | Never imported; edits go through `src/api/stories.ts` |
| `src/hooks/useAdaptiveScale.ts` | Scale hook | Never imported |
| `src/hooks/useStorySubscription.ts` | Story realtime subscription hook | Never imported |
| `src/pages/Preview/components/ChapterStep.tsx`, `SummaryStep.tsx`, `WarningDialog.tsx` | Old chapter-by-chapter preview | Never imported; Preview uses `StoryViewer` and `EditStoryAccordion` |
| `src/pages/Library/components/DemoThankYouModal.tsx` | "Thanks for trying the demo" modal | Demo mode removed; the app is production only |
| `src/pages/Library/demoMockStory.snippet.ts` | Placeholder story for an empty library | Demo mode removed |
| `src/locales/library.demoModal.he.json` | The modal's Hebrew strings (`library.demoModal`) | Demo mode removed |
| `src/pages/Register/index.tsx`, `hooks/useRegisterScreen.ts` | Nickname-and-PIN registration screen | Replaced by the email registration (REG v3, screens 03a–03d) |
| `src/api/register.snippet.ts` | `authRequests.register` and `useRegister` (POST `/users/register`) | Replaced by `registrationRequests.register` (REG 4.6) |
| `src/locales/auth.register.json` | The old screen's strings (`auth.registerTitle`, `auth.registerError`, `auth.haveAccount`) | Replaced by `register.*` |
| `src/hooks/useAuth.snippet.ts` | `loginAsGuest`, `login` and `logout`, returned by `useAuth` | Never called; sign-in and sign-out go through Supabase and `deviceStore` |
| `src/pages/Library/components/CreateBanner.tsx`, `EmptyState.tsx`, `GuestWarningModal.tsx`, `LibraryHeader.tsx`, `StoryCard.tsx`, `hooks/useLibrary.ts` | The old flat grid of all stories, with a guest warning | Replaced by the library with shelves (05) and a shelf (06), LIB 3.2–3.3; guests no longer reach the library |
| `src/pages/ProfileSetup/` (`index.tsx`, `ProfileSetup.test.tsx`, `components/ChildFormAccordion.tsx`, `DeleteModals.tsx`, `ProfileHeader.tsx`, `hooks/useProfileSetup.ts`) | The V1 family profile page (`/profile`): all children in one form, with theme, logout and delete buttons in its header | Replaced by My account (08) and My children (14, 23, 15), PROF 3.3 and KIDS 3.1; `/profile` now redirects to `/account` |
| `src/api/updateProfile.snippet.ts` | `useUpdateProfile` (POST `/users/profile`) | Only the old profile page used it; children are saved one at a time (KIDS 4.2) |
| `src/locales/library.oldGrid.json` | The old grid's strings (`library.empty`, `guestWarning`, `createBanner`, `meta`, `dates`, `defaultChild`), plus `shareBanner` and `fetchError`, which nothing used before | Replaced by the new `library.*` strings |
