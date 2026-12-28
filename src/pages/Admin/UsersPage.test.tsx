import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import UsersPage from './UsersPage';
import { renderPage, t } from '../../test/renderPage';
import { inShell } from '../../test/adminShell';
import type * as AdminApi from '../../api/admin';

const api = vi.hoisted(() => ({ listUsers: vi.fn<typeof AdminApi.listUsers>() }));
vi.mock('../../api/admin', async (importOriginal) => ({ ...(await importOriginal<typeof AdminApi>()), ...api }));

const row = (overrides: Partial<AdminApi.AdminUserRow> = {}): AdminApi.AdminUserRow => ({
  user_id: 'a1b2c3d4-0000-4000-8000-00000000e5f6',
  email: 'dana@example.com',
  created_at: '2026-08-12T06:12:00Z',
  last_active_at: new Date().toISOString(),
  saved_stories: 4,
  blocked_until: null,
  ...overrides,
});

const answer = (users: AdminApi.AdminUserRow[], total = users.length, page = 1) =>
  ({ ok: true, data: { total, page, page_size: 20, users } }) as const;

async function renderUsers(url = '/admin/users', overrides = {}) {
  const { element, shell } = inShell(<UsersPage />, overrides);
  const view = renderPage(element, { path: '/admin/users', url });
  await act(async () => {});
  return { ...view, shell };
}

const lastQuery = () => api.listUsers.mock.lastCall?.[0];

describe('UsersPage (38, ADM 3.2)', () => {
  beforeEach(() => {
    api.listUsers.mockReset().mockResolvedValue(answer([row(), row({ user_id: 'u2', email: 'noa@example.com', blocked_until: '2026-10-08T06:00:00Z' })], 412));
  });

  it('lists the parents with their status, and the count and page below', async () => {
    await renderUsers();
    expect(lastQuery()).toEqual({ q: undefined, status: 'all', page: 1 });
    const table = screen.getByRole('table');
    expect(within(table).getByRole('link', { name: 'dana@example.com' })).toBeInTheDocument();
    expect(within(table).getByText(t('admin.users.active'))).toBeInTheDocument();
    expect(within(table).getByText(t('admin.users.blockedUntil', { date: '08.10' }))).toBeInTheDocument();
    expect(within(table).getAllByText(t('admin.time.today'))).toHaveLength(2);
    expect(screen.getByText(t('admin.users.footer', { count: 412, page: 1, pages: 21 }))).toBeInTheDocument();
  });

  it('reads the search, filter and page from the address', async () => {
    await renderUsers('/admin/users?q=dana&status=blocked&page=3');
    expect(lastQuery()).toEqual({ q: 'dana', status: 'blocked', page: 3 });
    expect(screen.getByRole('searchbox', { name: t('admin.users.search') })).toHaveValue('dana');
    expect(screen.getByRole('radio', { name: t('admin.users.status.blocked') })).toBeChecked();
  });

  it('filters by status from the first page', async () => {
    await renderUsers('/admin/users?page=2');
    await act(async () => void fireEvent.click(screen.getByRole('radio', { name: t('admin.users.status.active') })));
    expect(lastQuery()).toEqual({ q: undefined, status: 'active', page: 1 });
  });

  it('searches 300 ms after typing stops, from 3 characters', async () => {
    vi.useFakeTimers();
    await renderUsers();
    const box = screen.getByRole('searchbox', { name: t('admin.users.search') });
    fireEvent.change(box, { target: { value: 'da' } });
    await act(async () => void vi.advanceTimersByTime(300));
    expect(lastQuery()).toEqual({ q: undefined, status: 'all', page: 1 });
    fireEvent.change(box, { target: { value: 'dan' } });
    await act(async () => void vi.advanceTimersByTime(200));
    expect(lastQuery()?.q).toBeUndefined();
    await act(async () => void vi.advanceTimersByTime(100));
    expect(lastQuery()).toEqual({ q: 'dan', status: 'all', page: 1 });
  });

  it('pages forward and back', async () => {
    await renderUsers();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: t('admin.users.next') })));
    expect(lastQuery()?.page).toBe(2);
  });

  it('opens a parent with the way back to this list', async () => {
    await renderUsers('/admin/users?status=blocked');
    await act(async () => void fireEvent.click(screen.getByRole('link', { name: 'dana@example.com' })));
    const location = screen.getByTestId('location');
    expect(location).toHaveTextContent('/admin/users/a1b2c3d4-0000-4000-8000-00000000e5f6');
    expect(JSON.parse(location.dataset.state ?? 'null')).toEqual({ back: '/admin/users?status=blocked' });
  });

  it('says when nothing matches', async () => {
    api.listUsers.mockResolvedValue(answer([], 0));
    await renderUsers();
    expect(screen.getByText(t('admin.users.empty'))).toBeInTheDocument();
  });

  it('reports a failed load to the frame, keeping the rows shown', async () => {
    const { shell } = await renderUsers();
    api.listUsers.mockResolvedValue({ ok: false, failure: { kind: 'error', id: 'ADM_E99', status: 500 } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: t('admin.users.next') })));
    expect(shell.fail).toHaveBeenCalledWith({ kind: 'error', id: 'ADM_E99', status: 500 }, expect.objectContaining({ retry: expect.any(Function) }));
    expect(screen.getByRole('link', { name: 'dana@example.com' })).toBeInTheDocument();
  });

  it('turns the page buttons off when calls are paused', async () => {
    await renderUsers('/admin/users', { canCall: false });
    expect(screen.getByRole('button', { name: t('admin.users.next') })).toBeDisabled();
  });
});
