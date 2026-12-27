import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Link } from 'react-router-dom';
import ContactPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { SUPPORT_EMAIL } from './lib/contactFlow';

const mocks = vi.hoisted(() => ({ sendContact: vi.fn() }));
vi.mock('./lib/contactFlow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/contactFlow')>()),
  sendContact: mocks.sendContact,
}));

const parent = { isLoggedIn: true, userId: 'u-1', session: { user: { email: 'parent@example.com' } } as never };

function renderContact(auth: object = {}) {
  return renderPage(
    <>
      <ContactPage />
      <Link to="/faq">away</Link>
    </>,
    { path: '/contact', auth, dataRouter: true, withToaster: true },
  );
}
const sendButton = () => screen.getByRole('button', { name: t('contact.send') });
const fill = (message = 'האפליקציה נתקעת') => {
  fireEvent.change(screen.getByLabelText(t('contact.topic')), { target: { value: 'technical' } });
  fireEvent.change(screen.getByLabelText(t('contact.message')), { target: { value: message } });
};

describe('Contact (13c)', () => {
  beforeEach(() => {
    mocks.sendContact.mockReset().mockResolvedValue({ ok: true });
  });

  it('sends only with a topic and a message', () => {
    renderContact();
    expect(sendButton()).toBeDisabled();
    fireEvent.change(screen.getByLabelText(t('contact.topic')), { target: { value: 'question' } });
    expect(sendButton()).toBeDisabled();
    fireEvent.change(screen.getByLabelText(t('contact.message')), { target: { value: '   ' } });
    expect(sendButton()).toBeDisabled();
    fireEvent.change(screen.getByLabelText(t('contact.message')), { target: { value: 'שלום' } });
    expect(sendButton()).toBeEnabled();
  });

  it('sends a guest\'s message with the typed address and a CAPTCHA', async () => {
    renderContact();
    fill();
    fireEvent.change(screen.getByLabelText(t('contact.replyEmail')), { target: { value: ' Dana@Example.com ' } });
    fireEvent.click(sendButton());
    expect(await screen.findByRole('status')).toHaveTextContent(t('contact.sent.title'));
    expect(screen.getByText('dana@example.com')).toBeInTheDocument();
    const [message, getToken] = mocks.sendContact.mock.calls[0];
    expect(message).toMatchObject({ topic: 'technical', message: 'האפליקציה נתקעת', reply: false, reply_email: 'dana@example.com', platform: 'web' });
    expect(getToken).toBeTypeOf('function');
  });

  it('says no answer can come when a guest leaves no address', async () => {
    renderContact();
    fill();
    fireEvent.click(sendButton());
    expect(await screen.findByText(t('contact.sent.noReply'))).toBeInTheDocument();
    expect(mocks.sendContact.mock.calls[0][0]).toMatchObject({ reply_email: null });
  });

  it('stops at a malformed address', () => {
    renderContact();
    fill();
    const email = screen.getByLabelText(t('contact.replyEmail'));
    fireEvent.change(email, { target: { value: 'dana@' } });
    fireEvent.click(sendButton());
    expect(screen.getByText(t('register.errors.E10'))).toBeInTheDocument();
    expect(email).toHaveFocus();
    expect(mocks.sendContact).not.toHaveBeenCalled();
  });

  it('asks a registered parent whether to answer the account\'s address, without a CAPTCHA', async () => {
    renderContact(parent);
    expect(screen.queryByLabelText(t('contact.replyEmail'))).not.toBeInTheDocument();
    const replyToMe = screen.getByRole('checkbox');
    expect(replyToMe).toBeChecked();
    expect(replyToMe.parentElement).toHaveTextContent('parent@example.com');
    fireEvent.click(replyToMe);
    fill();
    fireEvent.click(sendButton());
    expect(await screen.findByText(t('contact.sent.noReply'))).toBeInTheDocument();
    expect(mocks.sendContact).toHaveBeenCalledWith(expect.objectContaining({ reply: false, reply_email: null }), null);
  });

  it('sends the same message id on a retry', async () => {
    mocks.sendContact.mockResolvedValueOnce({ ok: false, error: 'PROF_E80' });
    renderContact(parent);
    fill();
    fireEvent.click(sendButton());
    const toast = await screen.findByText(t('contact.errors.E80', { email: SUPPORT_EMAIL }));
    fireEvent.click(within(toast.closest('[role="status"]') ?? document.body).getByRole('button', { name: t('register.retry') }));
    await screen.findByText(t('contact.sent.title'));
    const [first, second] = mocks.sendContact.mock.calls.map(([message]) => message.client_message_id);
    expect(second).toBe(first);
  });

  it('stops sending for the day at E-81', async () => {
    mocks.sendContact.mockResolvedValue({ ok: false, error: 'PROF_E81' });
    renderContact(parent);
    fill();
    fireEvent.click(sendButton());
    expect(await screen.findByText(t('contact.errors.E81', { email: SUPPORT_EMAIL }))).toBeInTheDocument();
    expect(sendButton()).toBeDisabled();
  });

  it('counts the letters near the limit', () => {
    renderContact();
    fill('א'.repeat(1799));
    expect(screen.queryByText('1799/2000')).not.toBeInTheDocument();
    fill('א'.repeat(1800));
    expect(screen.getByText('1800/2000')).toBeInTheDocument();
  });

  it('asks before leaving a typed message', async () => {
    renderContact();
    fill();
    fireEvent.click(screen.getByRole('link', { name: 'away' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: t('common.leave.confirm') }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/faq'));
  });
});
