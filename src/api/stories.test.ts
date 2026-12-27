import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { api } from './api';
import { storyRequests } from './stories';

describe('storyRequests (LIB 4.2–4.6)', () => {
  const adapter = vi.fn<AxiosAdapter>();
  const original = api.defaults.adapter;
  const answer = (config: InternalAxiosRequestConfig, data: unknown): AxiosResponse => ({
    data, status: 200, statusText: 'OK', headers: {}, config,
  });
  const lastConfig = () => adapter.mock.calls.at(-1)![0];

  beforeEach(() => {
    api.defaults.adapter = adapter;
    adapter.mockReset();
  });
  afterEach(() => {
    api.defaults.adapter = original;
  });

  it('lists the library', async () => {
    const list = { stories: [], ready: [] };
    adapter.mockImplementation(async (config) => answer(config, list));
    await expect(storyRequests.getLibrary()).resolves.toEqual(list);
    expect(lastConfig().url).toBe('/users/me/stories');
  });

  it.each([
    ['the shelf the story was made for: no body', undefined, undefined],
    ['a child', 'c1', { created_for: 'c1' }],
    ['the general shelf', null, { created_for: null }],
  ])('saves to %s', async (_, createdFor, body) => {
    const result = { message: 'ok', story_id: 's-1', created_for: 'c1' };
    adapter.mockImplementation(async (config) => answer(config, result));
    await expect(storyRequests.saveStory({ storyId: 's-1', createdFor })).resolves.toEqual(result);
    const config = lastConfig();
    expect(config.method).toBe('post');
    expect(config.url).toBe('/users/me/stories/s-1/save');
    expect(config.data === undefined ? undefined : JSON.parse(config.data)).toEqual(body);
    expect(config.handlesAuthErrors).toBe(true);
  });

  it.each([
    ['the shelf', { created_for: null }],
    ['the favorite', { is_favorite: true }],
    ['the tags', { labels: ['שינה', 'פחד'] }],
  ])('changes %s with a PATCH that sends only what changed', async (_, changes) => {
    adapter.mockImplementation(async (config) => answer(config, { story_id: 's-1' }));
    await storyRequests.updateStory({ storyId: 's-1', changes });
    const config = lastConfig();
    expect(config.method).toBe('patch');
    expect(config.url).toBe('/users/me/stories/s-1');
    expect(JSON.parse(config.data)).toEqual(changes);
    expect(config.handlesAuthErrors).toBe(true);
  });

  it('duplicates a story onto a shelf and returns the copy', async () => {
    const copy = { story_id: 's-2' };
    adapter.mockImplementation(async (config) => answer(config, copy));
    await expect(storyRequests.duplicateStory({ storyId: 's-1', createdFor: 'c1' })).resolves.toEqual(copy);
    const config = lastConfig();
    expect(config.method).toBe('post');
    expect(config.url).toBe('/users/me/stories/s-1/duplicate');
    expect(JSON.parse(config.data)).toEqual({ created_for: 'c1' });
    expect(config.handlesAuthErrors).toBe(true);
  });

  it('deletes a story', async () => {
    adapter.mockImplementation(async (config) => ({ ...answer(config, ''), status: 204 }));
    await storyRequests.deleteStory('s-1');
    expect(lastConfig().method).toBe('delete');
    expect(lastConfig().url).toBe('/users/me/stories/s-1');
    // The library shows its own message for a 401 or 403 (LIB 3.6).
    expect(lastConfig().handlesAuthErrors).toBe(true);
  });

  it('counts a read and returns the new count', async () => {
    adapter.mockImplementation(async (config) => answer(config, { read_count: 3 }));
    await expect(storyRequests.countRead('s-1')).resolves.toBe(3);
    expect(lastConfig().method).toBe('post');
    expect(lastConfig().url).toBe('/users/me/stories/s-1/reads');
  });

  it('a 403 on save is left to the save flow: no app-wide sign-out (E-60)', async () => {
    const authError = vi.fn();
    window.addEventListener('auth_error', authError);
    adapter.mockImplementation((config) =>
      Promise.reject(new AxiosError('forbidden', 'ERR_BAD_REQUEST', config, null, {
        data: {}, status: 403, statusText: 'Forbidden', headers: {}, config,
      })),
    );
    await expect(storyRequests.saveStory({ storyId: 's-1', createdFor: 'c9' })).rejects.toMatchObject({ response: { status: 403 } });
    expect(authError).not.toHaveBeenCalled();
    window.removeEventListener('auth_error', authError);
  });
});
