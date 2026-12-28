import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import UserPage from './UserPage';
import { renderPage, t } from '../../test/renderPage';
import { inShell } from '../../test/adminShell';
import type * as AdminApi from '../../api/admin';

const api = vi.hoisted(() => ({
  getUser: vi.fn<typeof AdminApi.getUser>(),
  blockUser: vi.fn<typeof AdminApi.blockUser>(),
  unblockUser: vi.fn<typeof AdminApi.unblockUser>(),
  deleteUser: vi.fn<typeof AdminApi.deleteUser>(),
}));
vi.mock('../../api/admin', async (importOriginal) => ({ ...(await importOriginal<typeof AdminApi>()), ...api }));

const ID = 'a1b2c3d4-0000-4000-8000-00000000e5f6';
const EMAIL = 'Dana@Example.com';

const user = (overrides: Partial<AdminApi.AdminUser> = {}): AdminApi.AdminUser => ({
  user_id: ID,
  email: EMAIL,
  created_at: '2026-08-12T06:12:00Z',
  last_active_at: '2026-08-12T06:12:00Z',
  blocked_until: null,
  counts: { active_children: 2, stories_created: 17, stories_saved: 9, safety_blocks_90d: 1 },
  actions: [
    { at: '2026-09-01T07:00:00Z', admin_email: 'staff@example.com', action: 'block', detail: { duration: '7d' } },
    { at: '2026-09-02T07:00:00Z', admin_email: null, action: 'unblock', detail: null },
  ],
  ...overrides,
});

async function renderUser(state: unknown = undefined, overrides = {}) {
  const { element, shell } = inShell(<UserPage />, overrides);
  const view = renderPage(element, { path: '/admin/users/:userId', url: `/admin/users/${ID}`, state, withToaster: true });
  await act(async () => {});
  return { ...view, shell };
}

const button = (key: string) => screen.getByRole('button', { name: t(key) });
const press = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const dialog = () => screen.getByRole('alertdialog');

describe('UserPage (39, ADM 3.3)', () => {
  beforeEach(() => {
    api.getUser.mockReset().mockResolvedValue({ ok: true, data: user() });
    api.blockUser.mockReset().mockResolvedValue({ ok: true, data: { blocked_until: '2026-09-10T07:00:00Z' } });
    api.unblockUser.mockReset().mockResolvedValue({ ok: true, data: { blocked_until: null } });
    api.deleteUser.mockReset().mockResolvedValue({ ok: true, data: { status: 'deleted' } });
  });

  it('shows the details, the status and the action log', async () => {
    await renderUser();
    expect(api.getUser).toHaveBeenCalledWith(ID);
    expect(screen.getByRole('heading', { level: 1, name: EMAIL })).toBeInTheDocument();
    expect(screen.getByText(t('admin.users.active'))).toBeInTheDocument();
    const details = screen.getByRole('region', { name: t('admin.user.details') });
    expect(details).toHaveTextContent('12.08.2026');
    expect(details).toHaveTextContent('17');
    const log = screen.getByRole('region', { name: new RegExp(t('admin.user.log')) });
    expect(within(log).getByText(t('admin.user.action.block', { duration: t('admin.user.durations.7d') }))).toBeInTheDocument();
    expect(within(log).getByText(t('admin.user.removedAdmin'))).toBeInTheDocument();
    expect(within(log).getByText('01.09.2026 10:00')).toBeInTheDocument();
  });

  it('goes back to the list it came from, or to the faults', async () => {
    await renderUser({ back: '/admin/faults?period=24h' });
    expect(screen.getByRole('link', { name: t('admin.user.backToFaults') })).toHaveAttribute('href', '/admin/faults?period=24h');
  });

  it('ignores a way back that is not an admin list', async () => {
    await renderUser({ back: 'https://evil.example' });
    expect(screen.getByRole('link', { name: t('admin.user.back') })).toHaveAttribute('href', '/admin/users');
  });

  it('blocks for the chosen length after the confirmation, then loads again', async () => {
    await renderUser();
    await press(screen.getByRole('radio', { name: t('admin.user.durations.7d') }));
    await press(button('admin.user.block'));
    expect(within(dialog()).getByText(EMAIL)).toBeInTheDocument();
    await press(within(dialog()).getByRole('button', { name: t('admin.user.blockConfirm.confirm') }));
    expect(api.blockUser).toHaveBeenCalledExactlyOnceWith(ID, '7d');
    expect(await screen.findByText(t('admin.user.blocked', { date: '10.09.2026 10:00' }))).toBeInTheDocument();
    expect(api.getUser).toHaveBeenCalledTimes(2);
  });

  it('does not block when the confirmation is cancelled', async () => {
    await renderUser();
    await press(button('admin.user.block'));
    await press(within(dialog()).getByRole('button', { name: t('common.cancel') }));
    expect(api.blockUser).not.toHaveBeenCalled();
  });

  it('unblocks a blocked parent without asking', async () => {
    api.getUser.mockResolvedValue({ ok: true, data: user({ blocked_until: '2026-09-10T07:00:00Z' }) });
    await renderUser();
    expect(screen.getByText(t('admin.user.blockedUntil', { date: '10.09.2026 10:00' }))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('admin.user.block') })).not.toBeInTheDocument();
    await press(button('admin.user.unblock'));
    expect(api.unblockUser).toHaveBeenCalledExactlyOnceWith(ID);
    expect(await screen.findByText(t('admin.user.unblocked'))).toBeInTheDocument();
  });

  it('turns on delete only for the parent\'s own email, in any case', async () => {
    await renderUser();
    const input = screen.getByLabelText(t('admin.user.deleteLabel'));
    expect(button('admin.user.delete')).toBeDisabled();
    fireEvent.change(input, { target: { value: 'dana@example.co' } });
    expect(button('admin.user.delete')).toBeDisabled();
    fireEvent.change(input, { target: { value: '  dana@EXAMPLE.com ' } });
    expect(button('admin.user.delete')).toBeEnabled();
  });

  it('deletes after the confirmation and goes back to the list', async () => {
    await renderUser();
    fireEvent.change(screen.getByLabelText(t('admin.user.deleteLabel')), { target: { value: ' dana@example.com ' } });
    await press(button('admin.user.delete'));
    expect(within(dialog()).getByText(t('admin.user.deleteConfirm.warning'))).toBeInTheDocument();
    await press(within(dialog()).getByRole('button', { name: t('admin.user.deleteConfirm.confirm') }));
    expect(api.deleteUser).toHaveBeenCalledExactlyOnceWith(ID, 'dana@example.com');
    expect(await screen.findByText(t('admin.user.deleted'))).toBeInTheDocument();
    // The toast can show before the router's (low-priority) page change lands.
    expect(await screen.findByTestId('location')).toHaveTextContent('/admin/users');
  });

  it('reports a failed action to the frame with a retry', async () => {
    api.blockUser.mockResolvedValue({ ok: false, failure: { kind: 'error', id: 'ADM_E98', status: 403 } });
    const { shell } = await renderUser();
    await press(button('admin.user.block'));
    await press(within(dialog()).getByRole('button', { name: t('admin.user.blockConfirm.confirm') }));
    expect(shell.fail).toHaveBeenCalledWith({ kind: 'error', id: 'ADM_E98', status: 403 }, expect.objectContaining({ retry: expect.any(Function) }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('turns the action buttons off when calls are paused', async () => {
    await renderUser(undefined, { canCall: false });
    expect(button('admin.user.block')).toBeDisabled();
  });
});
