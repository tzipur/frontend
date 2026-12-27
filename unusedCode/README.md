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
| `src/pages/Library/components/CreateBanner.tsx`, `EmptyState.tsx`, `GuestWarningModal.tsx`, `LibraryHeader.tsx`, `StoryCard.tsx`, `hooks/useLibrary.ts` | The old flat grid of all stories, with a guest warning | Replaced by the library with shelves (05) and a shelf (06), LIB 3.2–3.3; guests no longer reach the library |
| `src/locales/library.oldGrid.json` | The old grid's strings (`library.empty`, `guestWarning`, `createBanner`, `meta`, `dates`, `defaultChild`), plus `shareBanner` and `fetchError`, which nothing used before | Replaced by the new `library.*` strings |
