import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { t } from '../../../test/renderPage';
import type { ErrorId } from '../lib/errors';
import type { Score } from '../lib/passwordStrength';
import type { Step3Mode } from '../hooks/useRegistration';
import Step3Password from './Step3Password';

// The checker's answer for every password; null when it can't load. The real one is tested in its own file.
const strength = vi.hoisted(() => ({
  score: 3 as Score | null,
  scorer: vi.fn<(password: string, userInputs: string[]) => Score>(),
  passwordScore: vi.fn<(password: string, userInputs: string[]) => Promise<Score | null>>(),
}));

vi.mock('../lib/passwordStrength', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/passwordStrength')>()),
  loadScorer: () =>
    strength.score === null ? Promise.reject(new Error('offline')) : Promise.resolve(strength.scorer),
  passwordScore: strength.passwordScore,
}));

const EMAIL = 'dana@example.com';
const STRONG = 'Bird!Tree7Lamp';

const actions = {
  submitPassword: vi.fn<(password: string) => Promise<ErrorId | null>>(),
  retryRegistration: vi.fn<() => Promise<ErrorId | null>>(),
  report: vi.fn<(error: ErrorId, retry?: () => void) => void>(),
};

async function renderStep({ mode = 'password' as Step3Mode, online = true } = {}) {
  const view = render(<Step3Password email={EMAIL} mode={mode} online={online} actions={actions} />);
  await act(async () => {}); // the checker loads
  return view;
}

const passwordInput = () => screen.getByLabelText(t('register.step3.password'));
const submitButton = () => screen.getByRole('button', { name: t('register.step3.submit') });
const fieldError = () => screen.queryByRole('alert');
const meterText = (score: Score) =>
  t('register.step3.strength', { level: t(`register.step3.levels.${score}`) });
const meterLabel = () => screen.queryByText(t('register.step3.strength', { level: '' }).trim(), { exact: false });
const typePassword = (password: string) => fireEvent.change(passwordInput(), { target: { value: password } });

async function submit(password: string) {
  typePassword(password);
  await act(async () => {
    fireEvent.click(submitButton());
  });
}

describe('Step3Password', () => {
  beforeEach(() => {
    strength.score = 3;
    strength.scorer.mockReset().mockImplementation(() => strength.score ?? 0);
    strength.passwordScore.mockReset().mockImplementation(async () => strength.score);
    actions.submitPassword.mockReset().mockResolvedValue(null);
    actions.retryRegistration.mockReset().mockResolvedValue(null);
    actions.report.mockReset();
  });

  describe('the field', () => {
    it('describes the rules in the hint', async () => {
      await renderStep();
      expect(passwordInput()).toHaveAccessibleDescription(t('register.step3.hint'));
      expect(t('register.step3.hint')).toContain('8');
    });

    it('tells password managers the same rules, listing every symbol but the space', async () => {
      await renderStep();
      const rules = passwordInput().getAttribute('passwordrules') ?? '';
      expect(rules).toContain('minlength: 8;');
      for (const kind of ['upper', 'lower', 'digit']) expect(rules).toContain(`required: ${kind};`);
      const symbols = rules.slice(rules.indexOf('[') + 1, rules.lastIndexOf(']'));
      expect([...symbols].sort().join('')).toBe([...'!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'].sort().join(''));
      expect(passwordInput()).toHaveAttribute('autocomplete', 'new-password');
    });
  });

  describe('the meter', () => {
    it('shows nothing until something is typed', async () => {
      await renderStep();
      expect(meterLabel()).toBeNull();
    });

    it.each([0, 1, 2, 3, 4] as Score[])('names score %i and scores against the email', async (score) => {
      strength.score = score;
      await renderStep();
      typePassword('Tzipur#2026');
      expect(await screen.findByText(meterText(score))).toBeInTheDocument();
      expect(strength.scorer).toHaveBeenLastCalledWith('Tzipur#2026', [EMAIL, 'dana']);
    });

    it('hides while the password holds characters it would refuse', async () => {
      await renderStep();
      typePassword('Tzipur#2026');
      expect(await screen.findByText(meterText(3))).toBeInTheDocument();
      typePassword('Tzipur#2026ש');
      expect(meterLabel()).toBeNull();
    });

    it('stays hidden when the checker fails to load', async () => {
      strength.score = null;
      await renderStep();
      typePassword(STRONG);
      expect(meterLabel()).toBeNull();
    });
  });

  describe('the rules', () => {
    it('shows E32 as soon as a Hebrew letter is typed, before submitting', async () => {
      await renderStep();
      typePassword('Tzipur#ש');
      expect(fieldError()).toHaveTextContent(t('register.errors.E32'));
      expect(passwordInput()).toHaveAttribute('aria-invalid', 'true');
      typePassword('Tzipur#');
      expect(fieldError()).toBeNull();
    });

    it.each([
      ['a space', 'Tzipur #2026', 'E32'],
      ['under 8 characters', 'Tz#2026', 'E30'],
      ['no uppercase letter', 'tzipur#2026', 'E33'],
      ['no lowercase letter', 'TZIPUR#2026', 'E33'],
      ['no digit', 'Tzipur#Bird', 'E33'],
      ['no symbol', 'Tzipur2026', 'E33'],
    ])('refuses a password with %s', async (_, password, id) => {
      await renderStep();
      await submit(password);
      expect(fieldError()).toHaveTextContent(t(`register.errors.${id}`));
      expect(passwordInput()).toHaveFocus();
      expect(passwordInput()).toHaveAccessibleDescription(`${t('register.step3.hint')} ${t(`register.errors.${id}`)}`);
      expect(strength.passwordScore).not.toHaveBeenCalled();
      expect(actions.submitPassword).not.toHaveBeenCalled();
    });

    it('clears the error once the password changes', async () => {
      await renderStep();
      await submit('Tzipur2026');
      expect(fieldError()).not.toBeNull();
      typePassword('Tzipur2026!');
      expect(fieldError()).toBeNull();
    });
  });

  describe('submitting', () => {
    it.each([0, 1] as Score[])('blocks score %i with E34', async (score) => {
      strength.score = score;
      await renderStep();
      await submit('Password1!');
      expect(fieldError()).toHaveTextContent(t('register.errors.E34'));
      expect(passwordInput()).toHaveFocus();
      expect(submitButton()).toBeEnabled();
      expect(actions.submitPassword).not.toHaveBeenCalled();
    });

    it.each([2, 3, 4] as Score[])('sends a password with score %i', async (score) => {
      strength.score = score;
      await renderStep();
      await submit(STRONG);
      expect(strength.passwordScore).toHaveBeenCalledExactlyOnceWith(STRONG, [EMAIL, 'dana']);
      expect(actions.submitPassword).toHaveBeenCalledExactlyOnceWith(STRONG);
      expect(fieldError()).toBeNull();
    });

    it('lets the rules alone decide when the checker is unavailable', async () => {
      strength.score = null;
      await renderStep();
      await submit('Password1!');
      expect(actions.submitPassword).toHaveBeenCalledExactlyOnceWith('Password1!');
    });

    it('shows busy and ignores a second tap while the checker answers', async () => {
      let answer: (score: Score) => void = () => {};
      strength.passwordScore.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
      await renderStep();
      typePassword(STRONG);
      fireEvent.click(submitButton());
      expect(submitButton()).toHaveAttribute('aria-busy', 'true');
      fireEvent.click(submitButton());
      await act(async () => answer(4));
      expect(actions.submitPassword).toHaveBeenCalledOnce();
    });

    it.each(['E30', 'E31', 'E33'] as ErrorId[])('shows %s from Supabase under the field', async (id) => {
      actions.submitPassword.mockResolvedValue(id);
      await renderStep();
      await submit(STRONG);
      expect(fieldError()).toHaveTextContent(t(`register.errors.${id}`));
      expect(passwordInput()).toHaveFocus();
      expect(actions.report).not.toHaveBeenCalled();
    });

    it('reports other errors and cools down after E03', async () => {
      actions.submitPassword.mockResolvedValue('E03');
      await renderStep();
      await submit(STRONG);
      expect(actions.report).toHaveBeenCalledWith('E03', expect.any(Function));
      expect(submitButton()).toBeDisabled();
      expect(fieldError()).toBeNull();
    });

    it('does nothing offline', async () => {
      await renderStep({ online: false });
      typePassword(STRONG);
      expect(submitButton()).toBeDisabled();
      fireEvent.submit(submitButton().closest('form')!);
      await act(async () => {});
      expect(actions.submitPassword).not.toHaveBeenCalled();
    });
  });

  describe('retry mode (E22)', () => {
    it('asks for no password and calls 4.6 again without scoring', async () => {
      await renderStep({ mode: 'retry' });
      expect(screen.queryByLabelText(t('register.step3.password'))).toBeNull();
      expect(meterLabel()).toBeNull();
      expect(screen.getByRole('alert')).toHaveTextContent(t('register.errors.E22'));
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: t('register.retry') }));
      });
      expect(actions.retryRegistration).toHaveBeenCalledOnce();
      expect(strength.passwordScore).not.toHaveBeenCalled();
      expect(actions.submitPassword).not.toHaveBeenCalled();
    });
  });
});
