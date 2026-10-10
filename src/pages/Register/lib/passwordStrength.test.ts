import { describe, expect, it } from 'vitest';
import { emailInputs, loadScorer, MIN_SCORE, passwordScore } from './passwordStrength';

const EMAIL = 'dana.levi@example.com';

describe('passwordScore with the real checker', () => {
  it.each(['Password1!', 'P@ssw0rd', 'Qwerty123!', 'Abcd1234!', 'Welcome1!', 'Zz9~Zz9~Zz9~Zz9~'])(
    'blocks %s: it meets the rules but is easy to guess',
    async (password) => {
      const score = await passwordScore(password, []);
      expect(score).not.toBeNull();
      expect(score).toBeLessThan(MIN_SCORE);
    },
  );

  it.each(['Tq8#vLz2!mWp', 'Sunset-Harbor-42!', 'Bird!Tree7Lamp'])('rates %s as strong', async (password) => {
    await expect(passwordScore(password, [])).resolves.toBeGreaterThanOrEqual(3);
  });

  it('lowers a password built from the email', async () => {
    await expect(passwordScore('Dana.levi1!', [])).resolves.toBe(4);
    await expect(passwordScore('Dana.levi1!', emailInputs(EMAIL))).resolves.toBeLessThan(MIN_SCORE);
  });

  it('loads the checker once', async () => {
    expect(loadScorer()).toBe(loadScorer());
    const scorer = await loadScorer();
    expect(scorer('Password1!', [])).toBe(await passwordScore('Password1!', []));
  });
});

describe('emailInputs', () => {
  it('gives the email and its name part', () => {
    expect(emailInputs(EMAIL)).toEqual([EMAIL, 'dana.levi']);
  });

  it('gives nothing for no email', () => {
    expect(emailInputs('')).toEqual([]);
  });
});
