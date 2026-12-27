import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CoverThumb from './CoverThumb';

// LIB 2.5: covers are signed for an hour. A failed cover fetches the list once
// for fresh links; a second failure shows the gradient.
function renderCover(url: string | null) {
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();
  const view = (cover: string | null) => (
    <QueryClientProvider client={queryClient}>
      <CoverThumb story={{ story_id: 's-1', cover_image_url: cover }} className="h-10 w-10" />
    </QueryClientProvider>
  );
  const result = render(view(url));
  return { ...result, invalidate, rerenderWith: (cover: string | null) => result.rerender(view(cover)) };
}

describe('CoverThumb', () => {
  it('a failed cover fetches the list again, then shows the fresh link', () => {
    const { container, invalidate, rerenderWith } = renderCover('https://s/old');

    fireEvent.error(container.querySelector('img')!);

    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate.mock.calls[0][0]).toEqual({ queryKey: ['libraryStories'] });
    expect(container.querySelector('img')).toBeNull();   // the gradient while it waits

    rerenderWith('https://s/new');
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://s/new');
  });

  it('a second failure shows the gradient and asks no more', () => {
    const { container, invalidate, rerenderWith } = renderCover('https://s/old');
    fireEvent.error(container.querySelector('img')!);
    rerenderWith('https://s/new');

    fireEvent.error(container.querySelector('img')!);

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('span[aria-hidden="true"]')).not.toBeNull();
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('no cover shows the gradient', () => {
    const { container, invalidate } = renderCover(null);
    expect(container.querySelector('img')).toBeNull();
    expect(invalidate).not.toHaveBeenCalled();
  });
});
