import { describe, expect, it, vi } from 'vitest';

/** How the dictionary download behaves: as normal, failing (no connection) or never finishing. */
const network = { mode: 'ok' as 'ok' | 'fail' | 'hang' };

/** A fresh copy of the module, so nothing is cached from an earlier test. */
async function freshModule(mode: typeof network.mode) {
  network.mode = mode;
  vi.resetModules();
  vi.doMock('@zxcvbn-ts/language-common', async (importOriginal) => {
    if (network.mode === 'fail') throw new Error('Failed to fetch dynamically imported module');
    if (network.mode === 'hang') await new Promise(() => {});
    return importOriginal();
  });
  return import('./passwordStrength');
}

describe("passwordScore when the checker can't load", () => {
  it('gives null when the download fails, so the rules alone decide', async () => {
    const { passwordScore } = await freshModule('fail');
    await expect(passwordScore('Password1!', [])).resolves.toBeNull();
  });

  it('tries the download again after a failure', async () => {
    const { loadScorer, passwordScore } = await freshModule('fail');
    await expect(loadScorer()).rejects.toThrow();
    network.mode = 'ok';
    await expect(passwordScore('Password1!', [])).resolves.toBe(1);
  });

  it('gives null when the download takes longer than the timeout', async () => {
    const { passwordScore } = await freshModule('hang');
    await expect(passwordScore('Password1!', [], 20)).resolves.toBeNull();
  });
});
