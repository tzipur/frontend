import { afterEach, describe, expect, it, vi } from 'vitest';
import { deviceStore, DRAFT_MAX_AGE_MS, SAVE_INTENT_MAX_AGE_MS } from './deviceStore';

const DRAFT = 'tzipur_children_draft';
const CONSENT = 'tzipur_reg_consent';
const NOW = 1_800_000_000_000;

describe('deviceStore', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('known user', () => {
    it('is false until set, then true', () => {
      expect(deviceStore.isKnownUser()).toBe(false);
      deviceStore.setKnownUser();
      expect(deviceStore.isKnownUser()).toBe(true);
    });

    it('ignores values it did not write', () => {
      localStorage.setItem('tzipur_known_user', 'true');
      expect(deviceStore.isKnownUser()).toBe(false);
    });
  });

  describe('consent', () => {
    it('round-trips the choices', () => {
      deviceStore.setConsent({ terms_version: '2026-10-01', marketing_opt_in: true });
      expect(deviceStore.getConsent()).toEqual({ terms_version: '2026-10-01', marketing_opt_in: true });
    });

    it('keeps only the known fields', () => {
      localStorage.setItem(CONSENT, JSON.stringify({ terms_version: 'v1', marketing_opt_in: false, extra: 1 }));
      expect(deviceStore.getConsent()).toEqual({ terms_version: 'v1', marketing_opt_in: false });
    });

    it.each([
      ['missing', null],
      ['not JSON', '{oops'],
      ['an array', '[]'],
      ['an empty version', JSON.stringify({ terms_version: '', marketing_opt_in: false })],
      ['a non-string version', JSON.stringify({ terms_version: 1, marketing_opt_in: false })],
      ['a non-boolean opt-in', JSON.stringify({ terms_version: 'v1', marketing_opt_in: 'yes' })],
    ])('returns null when the value is %s', (_, raw) => {
      if (raw !== null) localStorage.setItem(CONSENT, raw);
      expect(deviceStore.getConsent()).toBeNull();
    });

    it('clears', () => {
      deviceStore.setConsent({ terms_version: 'v1', marketing_opt_in: false });
      deviceStore.clearConsent();
      expect(deviceStore.getConsent()).toBeNull();
    });
  });

  describe('children draft', () => {
    it('returns the children saved within 7 days', () => {
      deviceStore.setChildrenDraft([{ nickname: 'נועה' }], NOW);
      expect(deviceStore.getChildrenDraft(NOW + DRAFT_MAX_AGE_MS - 1)).toEqual([{ nickname: 'נועה' }]);
    });

    it('drops a draft that is 7 days old', () => {
      deviceStore.setChildrenDraft([{ nickname: 'נועה' }], NOW);
      expect(deviceStore.getChildrenDraft(NOW + DRAFT_MAX_AGE_MS)).toBeNull();
      expect(localStorage.getItem(DRAFT)).toBeNull();
    });

    it('drops a draft dated in the future', () => {
      deviceStore.setChildrenDraft([], NOW + 1000);
      expect(deviceStore.getChildrenDraft(NOW)).toBeNull();
      expect(localStorage.getItem(DRAFT)).toBeNull();
    });

    it.each([
      ['not JSON', '{oops'],
      ['an array', '[]'],
      ['a string', '"x"'],
      ['without a date', JSON.stringify({ children: [] })],
      ['without children', JSON.stringify({ savedAt: NOW })],
      ['with children that are not a list', JSON.stringify({ savedAt: NOW, children: {} })],
    ])('removes a draft that is %s', (_, raw) => {
      localStorage.setItem(DRAFT, raw);
      expect(deviceStore.getChildrenDraft(NOW)).toBeNull();
      expect(localStorage.getItem(DRAFT)).toBeNull();
    });

    it('returns null when there is no draft', () => {
      expect(deviceStore.getChildrenDraft(NOW)).toBeNull();
    });

    it('clears', () => {
      deviceStore.setChildrenDraft([{}], NOW);
      deviceStore.clearChildrenDraft();
      expect(localStorage.getItem(DRAFT)).toBeNull();
    });
  });

  it('forgets the consent and the draft on logout, but not the known-user flag', () => {
    deviceStore.setKnownUser();
    deviceStore.setConsent({ terms_version: 'v1', marketing_opt_in: true });
    deviceStore.setChildrenDraft([{}]);
    deviceStore.clearOnLogout();
    expect(deviceStore.getConsent()).toBeNull();
    expect(localStorage.getItem(DRAFT)).toBeNull();
    expect(deviceStore.isKnownUser()).toBe(true);
  });

  describe('clearing for sign-out', () => {
    const seed = () => {
      deviceStore.setKnownUser();
      deviceStore.setConsent({ terms_version: 'v1', marketing_opt_in: true });
      localStorage.setItem('has_seen_onboarding', 'true');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('language', 'en');
      localStorage.setItem('user_id', 'u1');
      localStorage.setItem('nickname', 'דנה');
      localStorage.setItem('sb-project-auth-token', '{}');
      localStorage.setItem('some_new_key', 'x');
      sessionStorage.setItem('active_user_id', 'u1');
      sessionStorage.setItem('guest_mode', 'true');
    };

    it('keeps only the allowlist on logout (PROF 2.5)', () => {
      seed();
      deviceStore.clearForSignOut();
      expect(Object.keys(localStorage).sort()).toEqual(
        ['has_seen_onboarding', 'language', 'theme', 'tzipur_known_user'],
      );
      expect(sessionStorage.length).toBe(0);
    });

    it('also forgets the known user and the old identity after a deletion (ACC 2.6)', () => {
      seed();
      deviceStore.clearForSignOut({ accountDeleted: true });
      expect(Object.keys(localStorage).sort()).toEqual(['has_seen_onboarding', 'language', 'theme']);
      expect(sessionStorage.length).toBe(0);
    });
  });

  it('never throws when storage is blocked', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);

    expect(() => deviceStore.setKnownUser()).not.toThrow();
    expect(deviceStore.isKnownUser()).toBe(false);
    expect(() => deviceStore.setConsent({ terms_version: 'v1', marketing_opt_in: false })).not.toThrow();
    expect(deviceStore.getConsent()).toBeNull();
    expect(() => deviceStore.setChildrenDraft([])).not.toThrow();
    expect(deviceStore.getChildrenDraft()).toBeNull();
    expect(() => deviceStore.clearOnLogout()).not.toThrow();
    expect(() => deviceStore.clearForSignOut()).not.toThrow();
  });

  describe('save intent', () => {
    const INTENT = 'tzipur_save_intent';

    it('returns the story within 7 days', () => {
      deviceStore.setSaveIntent('s-1', NOW);
      expect(deviceStore.getSaveIntent(NOW + SAVE_INTENT_MAX_AGE_MS - 1)).toBe('s-1');
    });

    it('drops a wish that is 7 days old', () => {
      deviceStore.setSaveIntent('s-1', NOW);
      expect(deviceStore.getSaveIntent(NOW + SAVE_INTENT_MAX_AGE_MS)).toBeNull();
      expect(localStorage.getItem(INTENT)).toBeNull();
    });

    it('drops a wish dated in the future', () => {
      deviceStore.setSaveIntent('s-1', NOW + 1000);
      expect(deviceStore.getSaveIntent(NOW)).toBeNull();
      expect(localStorage.getItem(INTENT)).toBeNull();
    });

    it.each([
      ['not JSON', '{oops'],
      ['an array', '[]'],
      ['without a date', JSON.stringify({ storyId: 's-1' })],
      ['without a story', JSON.stringify({ savedAt: NOW })],
      ['with an empty story', JSON.stringify({ savedAt: NOW, storyId: '' })],
    ])('drops a value that is %s', (_, raw) => {
      localStorage.setItem(INTENT, raw);
      expect(deviceStore.getSaveIntent(NOW)).toBeNull();
      expect(localStorage.getItem(INTENT)).toBeNull();
    });

    it('clears, and logging out forgets it', () => {
      deviceStore.setSaveIntent('s-1');
      deviceStore.clearSaveIntent();
      expect(deviceStore.getSaveIntent()).toBeNull();
      deviceStore.setSaveIntent('s-2');
      deviceStore.clearOnLogout();
      expect(deviceStore.getSaveIntent()).toBeNull();
    });
  });
});
