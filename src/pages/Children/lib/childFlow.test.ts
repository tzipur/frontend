import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { AxiosError, type AxiosResponse } from 'axios';
import type { FamilyChild } from '../../../api/registration';
import type { LibraryList } from '../../../api/stories';
import { addChild, dropChild, keepChild, removeChild, storiesOf, toDraft, toFields, updateChild } from './childFlow';

const requests = vi.hoisted(() => ({ updateChild: vi.fn(), addChild: vi.fn(), removeChild: vi.fn(), listChildren: vi.fn() }));
vi.mock('../../../api/account', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/account')>()),
  accountRequests: requests,
}));
vi.mock('../../../api/registration', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/registration')>()),
  registrationRequests: { listChildren: requests.listChildren },
}));

const httpError = (status: number, detail?: string) =>
  new AxiosError('failed', 'ERR', undefined, null, { status, data: { detail } } as AxiosResponse);

const NOA: FamilyChild = { child_user_id: 'c-1', child_nickname: 'נועה', birth_year: 2019, gender: 'girl', avatar_id: 'fox', interests: ['ציור'] };
const FIELDS = { child_nickname: 'נועה', birth_year: 2019, gender: 'girl' as const, avatar_id: 'fox', interests: ['ציור'] };

beforeEach(() => {
  Object.values(requests).forEach((request) => request.mockReset());
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('toFields and toDraft', () => {
  it('trims the nickname and drops empty interests', () => {
    const fields = toFields({ avatar_id: 'fox', nickname: '  נועה ', birth_year: 2019, gender: 'girl', interests: [' ציור ', '  '] });
    expect(fields).toEqual(FIELDS);
  });

  it('gives a child with no figure the fallback one', () => {
    expect(toDraft({ ...NOA, avatar_id: null }, 'owl').avatar_id).toBe('owl');
  });
});

describe('updateChild (KIDS 4.2)', () => {
  it('answers with the saved child', async () => {
    requests.updateChild.mockResolvedValue(NOA);
    expect(await updateChild('c-1', FIELDS)).toEqual({ ok: true, child: NOA });
  });

  it.each([
    [409, 'E41'],
    [404, 'KIDS_E73'],
    [429, 'E03'],
    [422, 'E02'],
    [500, 'KIDS_E70'],
  ])('maps %s to %s', async (status, error) => {
    requests.updateChild.mockRejectedValue(httpError(status));
    expect(await updateChild('c-1', FIELDS)).toEqual({ ok: false, error });
  });
});

describe('addChild (KIDS 4.4)', () => {
  it('answers with the new id', async () => {
    requests.addChild.mockResolvedValue('c-9');
    expect(await addChild(FIELDS)).toEqual({ ok: true, child: { child_user_id: 'c-9', ...FIELDS } });
  });

  it('takes a 409 for a child saved by a lost answer when the list has it', async () => {
    requests.addChild.mockRejectedValue(httpError(409));
    requests.listChildren.mockResolvedValue({ children: [{ ...NOA, child_nickname: 'Noa' }] });
    expect(await addChild({ ...FIELDS, child_nickname: 'noa ' })).toEqual({ ok: true, child: { ...NOA, child_nickname: 'Noa' } });
  });

  it('is E-41 for a 409 with no such child', async () => {
    requests.addChild.mockRejectedValue(httpError(409));
    requests.listChildren.mockResolvedValue({ children: [] });
    expect(await addChild(FIELDS)).toEqual({ ok: false, error: 'E41' });
  });

  it('is E-44 at the children limit', async () => {
    requests.addChild.mockRejectedValue(httpError(400));
    expect(await addChild(FIELDS)).toEqual({ ok: false, error: 'E44' });
  });
});

describe('removeChild (KIDS 4.3)', () => {
  it('removes, and takes a 404 as already gone', async () => {
    requests.removeChild.mockResolvedValueOnce(undefined).mockRejectedValueOnce(httpError(404));
    expect(await removeChild('c-1', 'move')).toEqual({ ok: true, gone: false });
    expect(await removeChild('c-1', 'move')).toEqual({ ok: true, gone: true });
    expect(requests.removeChild).toHaveBeenCalledWith('c-1', 'move');
  });

  it('is KIDS E-71 for any other failure', async () => {
    requests.removeChild.mockRejectedValue(httpError(500));
    expect(await removeChild('c-1', 'delete')).toEqual({ ok: false, error: 'KIDS_E71' });
  });
});

describe('the cached lists (KIDS 2.6)', () => {
  const saved = (story_id: string, created_for: string | null): LibraryList['stories'][number] =>
    ({ story_id, created_for, created_at: '2026-12-01T00:00:00Z', read_count: 0, is_favorite: false, labels: [] });
  const ready = (story_id: string, created_for: string | null): LibraryList['ready'][number] =>
    ({ story_id, created_for, created_at: '2026-12-01T00:00:00Z', expires_at: '2026-12-31T00:00:00Z', read_count: 0 });
  const list = (): LibraryList => ({ stories: [saved('s-1', 'c-1'), saved('s-2', null)], ready: [ready('r-1', 'c-1')] });

  it('counts a child\'s saved and ready stories', () => {
    expect(storiesOf(list(), 'c-1')).toBe(2);
  });

  it('adds or replaces a saved child', () => {
    const client = new QueryClient();
    client.setQueryData(['familyChildren'], { children: [NOA] });
    keepChild(client, { ...NOA, child_nickname: 'נוני' });
    keepChild(client, { ...NOA, child_user_id: 'c-2' });
    expect(client.getQueryData<{ children: FamilyChild[] }>(['familyChildren'])?.children.map((c) => c.child_nickname))
      .toEqual(['נוני', 'נועה']);
  });

  it('moves a removed child\'s stories to the general shelf, or drops them', () => {
    const client = new QueryClient();
    client.setQueryData(['familyChildren'], { children: [NOA] });
    client.setQueryData(['libraryStories', 'u-1'], list());
    dropChild(client, 'u-1', 'c-1', 'move');
    const kept = client.getQueryData<LibraryList>(['libraryStories', 'u-1'])!;
    expect(kept.stories.map((s) => s.created_for)).toEqual([null, null]);
    expect(kept.ready[0].created_for).toBeNull();
    expect(client.getQueryData<{ children: FamilyChild[] }>(['familyChildren'])?.children).toEqual([]);

    client.setQueryData(['libraryStories', 'u-1'], list());
    dropChild(client, 'u-1', 'c-1', 'delete');
    const dropped = client.getQueryData<LibraryList>(['libraryStories', 'u-1'])!;
    expect(dropped.stories.map((s) => s.story_id)).toEqual(['s-2']);
    expect(dropped.ready).toEqual([]);
  });
});
