import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import FaultsPage from './FaultsPage';
import { renderPage, t } from '../../test/renderPage';
import { inShell } from '../../test/adminShell';
import type * as AdminApi from '../../api/admin';

const api = vi.hoisted(() => ({ listFaults: vi.fn<typeof AdminApi.listFaults>() }));
vi.mock('../../api/admin', async (importOriginal) => ({ ...(await importOriginal<typeof AdminApi>()), ...api }));

const USER = 'a1b2c3d4-0000-4000-8000-00000000e5f6';

const answer = (faults: AdminApi.Fault[]) =>
  ({
    ok: true,
    data: {
      period: '7d',
      counts: { create_failed: 3, safety_block: 5, illustration_failed: 0, edit_failed: 1 },
      total: 120,
      page: 1,
      page_size: 50,
      faults,
    },
  }) as const;

const FAULTS: AdminApi.Fault[] = [
  { created_at: '2026-10-01T06:42:00Z', kind: 'safety_block', code: 'safety:input', requestor_id: USER, is_guest: false, age_group: '6-7', attempts: null },
  { created_at: '2026-10-01T05:00:00Z', kind: 'create_failed', code: 'model_error', requestor_id: null, is_guest: true, age_group: '4-5', attempts: 3 },
];

async function renderFaults(url = '/admin/faults') {
  const { element, shell } = inShell(<FaultsPage />);
  const view = renderPage(element, { path: '/admin/faults', url });
  await act(async () => {});
  return { ...view, shell };
}

const lastQuery = () => api.listFaults.mock.lastCall?.[0];
const tile = (kind: AdminApi.FaultKind) => screen.getByRole('button', { name: new RegExp(t(`admin.faults.kinds.${kind}`)) });

describe('FaultsPage (40, ADM 3.4)', () => {
  beforeEach(() => {
    api.listFaults.mockReset().mockResolvedValue(answer(FAULTS));
  });

  it('shows the last 7 days by default, with a count per kind', async () => {
    await renderFaults();
    expect(lastQuery()).toEqual({ period: '7d', kind: undefined, page: 1 });
    expect(tile('safety_block')).toHaveTextContent('5');
    expect(tile('illustration_failed')).toHaveTextContent('0');
    expect(screen.getByText(t('admin.faults.footer', { count: 120, page: 1, pages: 3 }))).toBeInTheDocument();
  });

  it('shows each fault as drawn', async () => {
    await renderFaults();
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('01.10 09:42');
    expect(within(rows[1]).getByText(t('admin.faults.kinds.safety_block'))).toBeInTheDocument();
    expect(within(rows[1]).getByRole('link', { name: 'a1b2…f6' })).toHaveAttribute('href', `/admin/users/${USER}`);
    expect(rows[1]).toHaveTextContent('6–7');
    expect(rows[1]).toHaveTextContent('safety:input');
    expect(rows[1]).toHaveTextContent('–');
    expect(rows[2]).toHaveTextContent(t('admin.faults.guest'));
    expect(rows[2]).toHaveTextContent('3');
  });

  it('filters by a kind from its tile, and clears it on a second press', async () => {
    await renderFaults('/admin/faults?page=2');
    await act(async () => void fireEvent.click(tile('safety_block')));
    expect(tile('safety_block')).toHaveAttribute('aria-pressed', 'true');
    expect(lastQuery()).toEqual({ period: '7d', kind: 'safety_block', page: 1 });
    await act(async () => void fireEvent.click(tile('safety_block')));
    expect(tile('safety_block')).toHaveAttribute('aria-pressed', 'false');
    expect(lastQuery()).toEqual({ period: '7d', kind: undefined, page: 1 });
  });

  it('changes the period', async () => {
    await renderFaults();
    await act(async () => void fireEvent.click(screen.getByRole('radio', { name: t('admin.faults.periods.24h') })));
    expect(lastQuery()).toEqual({ period: '24h', kind: undefined, page: 1 });
  });

  it('loads again only when asked', async () => {
    await renderFaults();
    expect(api.listFaults).toHaveBeenCalledOnce();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: t('admin.faults.refresh') })));
    expect(api.listFaults).toHaveBeenCalledTimes(2);
  });

  it('opens the parent with the way back to these faults', async () => {
    await renderFaults('/admin/faults?period=30d');
    await act(async () => void fireEvent.click(screen.getByRole('link', { name: 'a1b2…f6' })));
    expect(JSON.parse(screen.getByTestId('location').dataset.state ?? 'null')).toEqual({ back: '/admin/faults?period=30d' });
  });

  it('says when there are no faults', async () => {
    api.listFaults.mockResolvedValue(answer([]));
    await renderFaults();
    expect(screen.getByText(t('admin.faults.empty'))).toBeInTheDocument();
  });
});
