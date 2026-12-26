import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { t } from '../../../test/renderPage';
import type { ErrorId } from '../lib/errors';
import Step2Code, { RESEND_AFTER_MS } from './Step2Code';

const EMAIL = 'dana@example.com';

const actions = {
  verify: vi.fn<(code: string) => Promise<ErrorId | null>>(),
  resend: vi.fn<() => Promise<ErrorId | null>>(),
  backToEmail: vi.fn(),
  report: vi.fn<(error: ErrorId, retry?: () => void) => void>(),
};

function Probe() {
  const location = useLocation();
  return <div data-testid="location" data-state={JSON.stringify(location.state)}>{location.pathname}</div>;
}

function Router({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/register" element={children} />
        <Route path="*" element={<Probe />} />
      </Routes>
    </MemoryRouter>
  );
}

function renderStep({ sentAt = Date.now() as number | null, online = true } = {}) {
  const view = render(<Step2Code email={EMAIL} sentAt={sentAt} online={online} actions={actions} />, { wrapper: Router });
  return {
    ...view,
    setOnline: (next: boolean) =>
      view.rerender(<Step2Code email={EMAIL} sentAt={sentAt} online={next} actions={actions} />),
  };
}

const codeInput = () => screen.getByLabelText(t('register.step2.code'));
const verifyButton = () => screen.getByRole('button', { name: t('register.step2.submit') });
const resendButton = () => screen.queryByRole('button', { name: t('register.step2.resend') });
const timer = () => screen.queryByRole('timer');
const typeCode = (code: string) => fireEvent.change(codeInput(), { target: { value: code } });
const flush = () => act(async () => {});
const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('Step2Code', () => {
  beforeEach(() => {
    actions.verify.mockReset().mockResolvedValue(null);
    actions.resend.mockReset().mockResolvedValue(null);
    actions.backToEmail.mockReset();
    actions.report.mockReset();
  });

  it('says where the code went and focuses the heading', () => {
    renderStep();
    expect(screen.getByRole('heading', { name: t('register.step2.title') })).toHaveFocus();
    expect(screen.getByText(EMAIL)).toHaveAttribute('dir', 'ltr');
  });

  describe('verifying', () => {
    it('verifies as soon as the sixth digit is in', async () => {
      renderStep();
      typeCode('123456');
      await flush();
      expect(actions.verify).toHaveBeenCalledExactlyOnceWith('123456');
    });

    it('keeps the button disabled until the code is complete', () => {
      renderStep();
      expect(verifyButton()).toBeDisabled();
      typeCode('12345');
      expect(verifyButton()).toBeDisabled();
      expect(actions.verify).not.toHaveBeenCalled();
    });

    it('verifies once even when the button is pressed during the check', async () => {
      let finish: (value: null) => void = () => {};
      actions.verify.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      renderStep();
      typeCode('123456');
      expect(codeInput()).toHaveAttribute('readonly');
      fireEvent.submit(verifyButton().closest('form')!);
      expect(actions.verify).toHaveBeenCalledOnce();
      await act(async () => finish(null));
    });

    it('shows a wrong code in place, clears it and focuses the input', async () => {
      actions.verify.mockResolvedValue('E20');
      renderStep();
      typeCode('123456');
      await flush();
      expect(codeInput()).toHaveValue('');
      expect(codeInput()).toHaveFocus();
      expect(codeInput()).toHaveAttribute('aria-invalid', 'true');
      expect(codeInput()).toHaveAccessibleDescription(t('register.errors.E20'));
      expect(actions.report).not.toHaveBeenCalled();

      typeCode('1');
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('reports other errors with a retry that sends the same code', async () => {
      actions.verify.mockResolvedValueOnce('E01');
      renderStep();
      typeCode('123456');
      await flush();
      expect(actions.report).toHaveBeenCalledWith('E01', expect.any(Function));
      await act(async () => actions.report.mock.calls[0][1]!());
      expect(actions.verify).toHaveBeenLastCalledWith('123456');
    });

    it('holds a code typed offline and sends it once back online', async () => {
      const view = renderStep({ online: false });
      expect(verifyButton()).toBeDisabled();
      typeCode('123456');
      await flush();
      expect(actions.verify).not.toHaveBeenCalled();
      view.setOnline(true);
      await flush();
      expect(actions.verify).toHaveBeenCalledExactlyOnceWith('123456');
    });

    it('does not send anything on reconnect when no complete code is waiting', async () => {
      const view = renderStep({ online: false });
      typeCode('123');
      view.setOnline(true);
      await flush();
      expect(actions.verify).not.toHaveBeenCalled();
    });

    it('locks the code for a minute after too many attempts', async () => {
      vi.useFakeTimers();
      actions.verify.mockResolvedValue('E03');
      renderStep();
      typeCode('123456');
      await flush();
      expect(actions.report).toHaveBeenCalledWith('E03', expect.any(Function));
      expect(codeInput()).toBeDisabled();
      expect(verifyButton()).toBeDisabled();
      tick(60_000);
      expect(codeInput()).toBeEnabled();
      expect(verifyButton()).toBeEnabled();
    });
  });

  describe('resending', () => {
    it('counts down before a new code can be asked for', () => {
      vi.useFakeTimers();
      renderStep();
      expect(timer()).toHaveTextContent(t('register.errors.E21', { n: 60 }));
      expect(resendButton()).toBeNull();
      tick(1000);
      expect(timer()).toHaveTextContent(t('register.errors.E21', { n: 59 }));
      tick(RESEND_AFTER_MS - 1000);
      expect(timer()).toBeNull();
      expect(resendButton()).toBeEnabled();
    });

    it('never shows more than 60 seconds, even with a clock that jumped back', () => {
      renderStep({ sentAt: Date.now() + 10 * 60_000 });
      expect(timer()).toHaveTextContent(t('register.errors.E21', { n: 60 }));
    });

    it('offers a login link with the email once the countdown ends (E-13)', () => {
      renderStep({ sentAt: null });
      expect(screen.getByText(t('register.errors.E13'), { exact: false })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('link', { name: t('register.step2.login') }));
      expect(screen.getByTestId('location')).toHaveTextContent('/login');
      expect(JSON.parse(screen.getByTestId('location').dataset.state!)).toEqual({ email: EMAIL });
    });

    it('hides the login hint during the countdown', () => {
      renderStep();
      expect(screen.queryByRole('link', { name: t('register.step2.login') })).toBeNull();
    });

    it('keeps the login hint when a new code restarts the countdown', () => {
      vi.useFakeTimers();
      const loginLink = () => screen.queryByRole('link', { name: t('register.step2.login') });
      const view = renderStep();
      tick(RESEND_AFTER_MS);
      expect(loginLink()).not.toBeNull();
      view.rerender(<Step2Code email={EMAIL} sentAt={Date.now()} online actions={actions} />);
      expect(timer()).toHaveTextContent(t('register.errors.E21', { n: 60 }));
      expect(loginLink()).not.toBeNull();
    });

    it('shows the login hint under the code boxes, above the button', () => {
      renderStep({ sentAt: null });
      const hint = screen.getByText(t('register.errors.E13'), { exact: false });
      expect(hint.compareDocumentPosition(verifyButton()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(codeInput().compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('shows no login hint when resetting a password', () => {
      render(<Step2Code variant="recovery" email={EMAIL} sentAt={null} online actions={actions} />, { wrapper: Router });
      expect(screen.queryByText(t('register.errors.E13'), { exact: false })).toBeNull();
    });

    it('clears the typed code after a new one is sent', async () => {
      renderStep({ sentAt: null });
      typeCode('12');
      fireEvent.click(resendButton()!);
      await flush();
      expect(actions.resend).toHaveBeenCalledOnce();
      expect(codeInput()).toHaveValue('');
    });

    it('reports nothing when asked too soon, since the countdown restarts', async () => {
      actions.resend.mockResolvedValue('E21');
      renderStep({ sentAt: null });
      fireEvent.click(resendButton()!);
      await flush();
      expect(actions.report).not.toHaveBeenCalled();
    });

    it('disables resending for a minute after too many attempts', async () => {
      actions.resend.mockResolvedValue('E03');
      renderStep({ sentAt: null });
      fireEvent.click(resendButton()!);
      await flush();
      expect(actions.report).toHaveBeenCalledWith('E03', expect.any(Function));
      expect(resendButton()).toBeDisabled();
    });

    it('cannot resend offline', () => {
      renderStep({ sentAt: null, online: false });
      expect(resendButton()).toBeDisabled();
    });
  });

  it('goes back to the email on הכתובת שגויה?', () => {
    renderStep();
    fireEvent.click(screen.getByRole('button', { name: t('register.step2.wrongEmail') }));
    expect(actions.backToEmail).toHaveBeenCalledOnce();
  });
});
