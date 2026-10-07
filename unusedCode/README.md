# unusedCode

Code that nothing in `src` imports any more, kept here instead of deleted.
Paths mirror where each file lived under `src`. Nothing here is built, type-checked or linted.

| Path | What it was | Why it's here |
|---|---|---|
| `src/lib/api.ts` | Mock `regenerateStoryWithEdits` | Never imported; edits go through `src/api/stories.ts` |
| `src/hooks/useAdaptiveScale.ts` | Scale hook | Never imported |
| `src/hooks/useStorySubscription.ts` | Story realtime subscription hook | Never imported |
| `src/pages/Preview/components/ChapterStep.tsx`, `SummaryStep.tsx`, `WarningDialog.tsx` | Old chapter-by-chapter preview | Never imported; Preview uses `StoryViewer` and `EditStoryAccordion` |
