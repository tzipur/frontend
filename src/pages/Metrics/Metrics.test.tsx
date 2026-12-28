import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import MetricsPage from '.';
import { renderPage } from '../../test/renderPage';
import { inShell } from '../../test/adminShell';
import type * as MetricsApi from '../../api/metrics';

const api = vi.hoisted(() => ({ fetchMetrics: vi.fn<typeof MetricsApi.fetchMetrics>() }));
vi.mock('../../api/metrics', async (importOriginal) => ({ ...(await importOriginal<typeof MetricsApi>()), ...api }));

async function renderMetrics(overrides = {}) {
  const { element, shell } = inShell(<MetricsPage />, overrides);
  renderPage(element, { path: '/admin/metrics' });
  await act(async () => {});
  return shell;
}

describe('MetricsPage (41) inside the admin pages', () => {
  beforeEach(() => {
    api.fetchMetrics.mockReset().mockResolvedValue({ ok: false, failure: { kind: 'mfa' } });
  });

  it('asks without a secret, and lets the frame handle a refused call', async () => {
    const shell = await renderMetrics();
    expect(api.fetchMetrics).toHaveBeenCalledExactlyOnceWith(undefined, undefined);
    expect(shell.fail).toHaveBeenCalledWith({ kind: 'mfa' }, expect.anything());
    expect(screen.queryByLabelText(/secret/i)).not.toBeInTheDocument();
  });

  it('asks again for the chosen dates', async () => {
    await renderMetrics();
    fireEvent.change(screen.getByLabelText(/from/i), { target: { value: '2026-09-01' } });
    await act(async () => {});
    expect(api.fetchMetrics).toHaveBeenLastCalledWith('2026-09-01', undefined);
  });

  it('turns Refresh off when calls are paused', async () => {
    await renderMetrics({ canCall: false });
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled();
  });
});
