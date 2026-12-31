import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import OperationsPage from './OperationsPage';
import { renderPage } from '../../test/renderPage';
import { inShell } from '../../test/adminShell';
import { metricsReport } from '../../test/metricsReport';
import type * as MetricsApi from '../../api/metrics';
import type { CleanupJobReport, Summary } from '../../api/metrics';

const api = vi.hoisted(() => ({ fetchMetrics: vi.fn<typeof MetricsApi.fetchMetrics>() }));
vi.mock('../../api/metrics', async (importOriginal) => ({ ...(await importOriginal<typeof MetricsApi>()), ...api }));

const none: Summary = { count: 0, total: 0, avg: null, p50: null, p90: null, max: null };
const job: CleanupJobReport = {
  runs: { total: 0, ok: 0, failed: 0, refused: 0, skipped: 0 },
  run_ms: none,
  last_run: null,
  users: { found: 0, ok: 0, failed: 0, ms: none },
  stories: { found: 0, ok: 0, failed: 0, ms: none, per_user: none },
  images: { found: 0, ok: 0, failed: 0, ms: none, per_user: none },
  storage_calls: { ok: 0, failed: 0 },
};

async function renderOperations() {
  const { element } = inShell(<OperationsPage />);
  renderPage(element, { path: '/admin/operations' });
  await act(async () => {});
}

describe('OperationsPage (41b) inside the admin pages', () => {
  beforeEach(() => {
    api.fetchMetrics.mockReset();
  });

  it('loads only the cleanup jobs, with the dates at the top as theirs', async () => {
    api.fetchMetrics.mockResolvedValue({ ok: true, data: { ...metricsReport([]), cleanup: { storage_sweep: job } as never } });
    await renderOperations();
    expect(api.fetchMetrics).toHaveBeenCalledExactlyOnceWith({ from: '', to: '', topics: ['cleanup'] });
    expect(screen.getByRole('heading', { level: 1, name: 'מדדי תפעול' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'ניקוי נתונים' })).toBeInTheDocument();
    expect(screen.getAllByRole('group')).toHaveLength(1);
    expect(screen.getByRole('group', { name: 'תאריכי ניקוי נתונים' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('ניקוי האחסון');
  });

  it('says so when the server has no cleanup metrics yet', async () => {
    api.fetchMetrics.mockResolvedValue({ ok: true, data: metricsReport([]) });
    await renderOperations();
    expect(screen.getByText('המדדים האלה עוד לא זמינים בשרת.')).toBeInTheDocument();
  });
});
