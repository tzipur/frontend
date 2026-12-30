import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { supabase } from '../test/supabaseMock';
import { defaultChildRules, FIGURE_IDS } from '../lib/children';
import { api } from './api';
import { parseChildrenList, registrationRequests } from './registration';

const NOW = new Date('2026-06-01T12:00:00Z');
const defaults = defaultChildRules(NOW);

describe('parseChildrenList', () => {
  it('keeps a well-formed answer', () => {
    const raw = {
      children: [
        {
          child_user_id: 'c1',
          child_nickname: 'נועה',
          birth_year: 2020,
          gender: 'girl',
          avatar_id: 'fox',
          interests: ['ציור'],
        },
      ],
      rules: { ...defaults, max_children: 4 },
      avatar_ids: ['fox', 'owl'],
    };
    expect(parseChildrenList(raw, NOW)).toEqual(raw);
  });

  it.each([[null], [undefined], ['oops'], [[]], [42]])('falls back to the built-in values for %j', (raw) => {
    expect(parseChildrenList(raw, NOW)).toEqual({ children: [], rules: defaults, avatar_ids: [...FIGURE_IDS] });
  });

  it('replaces each odd rule with the built-in one, so a bad answer cannot loosen a limit', () => {
    const { rules } = parseChildrenList(
      { rules: { max_children: 0, nickname_min: -1, nickname_max: 2.5, max_interests: '9', interest_max_len: null, birth_year_min: 2018 } },
      NOW,
    );
    expect(rules).toEqual({ ...defaults, birth_year_min: 2018 });
  });

  it('falls back to the built-in years when the range is upside down', () => {
    const { rules } = parseChildrenList({ rules: { birth_year_min: 2022, birth_year_max: 2017 } }, NOW);
    expect(rules.birth_year_min).toBe(defaults.birth_year_min);
    expect(rules.birth_year_max).toBe(defaults.birth_year_max);
  });

  it('drops children without a nickname and cleans the fields of the rest', () => {
    const { children } = parseChildrenList(
      {
        children: [
          null,
          'x',
          { child_user_id: 'c0' },
          { child_nickname: 'איתי', birth_year: '2019', gender: 'robot', avatar_id: 5, interests: ['חלל', 3, null] },
        ],
      },
      NOW,
    );
    expect(children).toEqual([
      { child_user_id: '', child_nickname: 'איתי', birth_year: 0, gender: null, avatar_id: null, interests: ['חלל'] },
    ]);
  });

  it('reads a child stored with the retired gender "other" as no gender chosen', () => {
    const { children } = parseChildrenList(
      { children: [{ child_user_id: 'c1', child_nickname: 'נועה', birth_year: 2020, gender: 'other', avatar_id: 'owl', interests: [] }] },
      NOW,
    );
    expect(children[0].gender).toBeNull();
  });

  it('keeps only non-empty, unique figure ids', () => {
    expect(parseChildrenList({ avatar_ids: ['fox', '', 3, 'fox', 'owl'] }, NOW).avatar_ids).toEqual(['fox', 'owl']);
  });

  it('uses the shipped figures when no id is usable', () => {
    expect(parseChildrenList({ avatar_ids: ['', null] }, NOW).avatar_ids).toEqual([...FIGURE_IDS]);
  });
});

describe('the API client', () => {
  const adapter = vi.fn<AxiosAdapter>();
  const original = api.defaults.adapter;

  const answer = (config: InternalAxiosRequestConfig, data: unknown): AxiosResponse => ({
    data,
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  });
  const fail = (status: number) => (config: InternalAxiosRequestConfig) =>
    Promise.reject(
      new AxiosError('failed', 'ERR_BAD_RESPONSE', config, null, {
        data: {},
        status,
        statusText: '',
        headers: {},
        config,
      }),
    );

  beforeEach(() => {
    api.defaults.adapter = adapter;
    adapter.mockReset();
  });
  afterEach(() => {
    api.defaults.adapter = original;
  });

  describe('registrationRequests', () => {
    it('posts the consent to 4.6 with the 15-second limit and returns the answer', async () => {
      const result = { user_id: 'u1', is_registered: true, saved_story_id: null };
      adapter.mockImplementation(async (config) => answer(config, result));

      await expect(
        registrationRequests.register({ terms_version: '2026-10-01', marketing_opt_in: true }),
      ).resolves.toEqual(result);

      const config = adapter.mock.calls[0][0];
      expect(config.method).toBe('post');
      expect(config.url).toBe('/users/me/registration');
      expect(JSON.parse(config.data)).toEqual({ terms_version: '2026-10-01', marketing_opt_in: true });
      expect(config.timeout).toBe(15_000);
      expect(config.handlesAuthErrors).toBe(true);
    });

    it('posts the address to 4.8 and expects no body back', async () => {
      adapter.mockImplementation(async (config) => ({ ...answer(config, ''), status: 202 }));

      await expect(registrationRequests.noticeExistingAccount('dana@example.com')).resolves.toBeUndefined();

      const config = adapter.mock.calls[0][0];
      expect(config.method).toBe('post');
      expect(config.url).toBe('/users/me/registration/existing-account');
      expect(JSON.parse(config.data)).toEqual({ email: 'dana@example.com' });
      expect(config.handlesAuthErrors).toBe(true);
    });

    it('posts all the children in one 4.7 request', async () => {
      adapter.mockImplementation(async (config) => answer(config, null));
      const child = { child_nickname: 'נועה', birth_year: 2020, avatar_id: 'fox', interests: [] };

      await registrationRequests.addChildren([child]);

      const config = adapter.mock.calls[0][0];
      expect(config.method).toBe('post');
      expect(config.url).toBe('/users/me/children');
      expect(JSON.parse(config.data)).toEqual({ children: [child] });
      expect(config.handlesAuthErrors).toBe(true);
    });

    it('parses the children list', async () => {
      adapter.mockImplementation(async (config) => answer(config, { children: 'nope', avatar_ids: ['owl'] }));

      const list = await registrationRequests.listChildren();

      expect(adapter.mock.calls[0][0].method).toBe('get');
      expect(list.children).toEqual([]);
      expect(list.avatar_ids).toEqual(['owl']);
    });

    it('rejects with the HTTP error', async () => {
      adapter.mockImplementation(fail(409));
      await expect(registrationRequests.register({ terms_version: 'v', marketing_opt_in: false })).rejects.toMatchObject({
        response: { status: 409 },
      });
    });
  });

  describe('interceptors', () => {
    let authErrors: number;
    const onAuthError = () => authErrors++;

    beforeEach(() => {
      authErrors = 0;
      window.addEventListener('auth_error', onAuthError);
    });
    afterEach(() => {
      window.removeEventListener('auth_error', onAuthError);
    });

    it('attaches the session token', async () => {
      supabase.auth.getSession.mockResolvedValue({ data: { session: { access_token: 'jwt' } }, error: null });
      adapter.mockImplementation(async (config) => answer(config, {}));

      await api.get('/stories');

      expect(adapter.mock.calls[0][0].headers.Authorization).toBe('Bearer jwt');
    });

    it('sends no token without a session', async () => {
      adapter.mockImplementation(async (config) => answer(config, {}));
      await api.get('/stories');
      expect(adapter.mock.calls[0][0].headers.Authorization).toBeUndefined();
    });

    it.each([401, 403])('logs the app out on %i from an ordinary request', async (status) => {
      adapter.mockImplementation(fail(status));
      await expect(api.get('/stories')).rejects.toBeInstanceOf(AxiosError);
      expect(authErrors).toBe(1);
    });

    it.each([401, 403])('leaves %i to registration requests', async (status) => {
      adapter.mockImplementation(fail(status));
      await expect(registrationRequests.addChildren([])).rejects.toBeInstanceOf(AxiosError);
      expect(authErrors).toBe(0);
    });

    it('does not log out on other errors', async () => {
      adapter.mockImplementation(fail(500));
      await expect(api.get('/stories')).rejects.toBeInstanceOf(AxiosError);
      expect(authErrors).toBe(0);
    });
  });
});
