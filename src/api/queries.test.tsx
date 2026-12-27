import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LIBRARY_LINKS_MS, useLibraryStories } from './queries';

const mocks = vi.hoisted(() => ({ getLibrary: vi.fn() }));
vi.mock('./stories', () => ({ storyRequests: { getLibrary: mocks.getLibrary } }));

const old = { stories: [{ story_id: 'a', cover_image_url: 'https://s/old' }], ready: [] };
const fresh = { stories: [{ story_id: 'a', cover_image_url: 'https://s/new' }], ready: [] };

function renderList(cachedAgoMs: number) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(['libraryStories', 'u-1'], old, { updatedAt: Date.now() - cachedAgoMs });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useLibraryStories('u-1'), { wrapper });
}

// LIB 2.5: the list's covers are signed for an hour.
describe('useLibraryStories', () => {
  beforeEach(() => {
    mocks.getLibrary.mockReset().mockResolvedValue(fresh);
  });

  it('a copy older than 50 minutes is fetched again before it shows', async () => {
    const { result } = renderList(LIBRARY_LINKS_MS + 60_000);

    expect(result.current.data).toBeUndefined();   // not the links about to expire
    await waitFor(() => expect(result.current.data).toEqual(fresh));
    expect(mocks.getLibrary).toHaveBeenCalledTimes(1);
  });

  it('a younger copy shows while it is fetched again', async () => {
    const { result } = renderList(60_000);

    expect(result.current.data).toEqual(old);
    await waitFor(() => expect(result.current.data).toEqual(fresh));
  });

  it('if that fetch fails, the old copy shows', async () => {
    mocks.getLibrary.mockRejectedValue(new Error('offline'));
    const { result } = renderList(LIBRARY_LINKS_MS + 60_000);

    await waitFor(() => expect(result.current.isFetching).toBe(false));
    expect(result.current.data).toEqual(old);
  });
});
