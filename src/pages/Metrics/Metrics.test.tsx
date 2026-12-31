import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import i18n from 'i18next';
import MetricsPage from '.';
import { renderPage } from '../../test/renderPage';
import { inShell } from '../../test/adminShell';
import { metricsReport, USAGE_TOPICS } from '../../test/metricsReport';
import type * as MetricsApi from '../../api/metrics';
import type { FailureOptions } from '../Admin/lib/shell';

const api = vi.hoisted(() => ({ fetchMetrics: vi.fn<typeof MetricsApi.fetchMetrics>() }));
vi.mock('../../api/metrics', async (importOriginal) => ({ ...(await importOriginal<typeof MetricsApi>()), ...api }));

async function renderMetrics(overrides = {}) {
  const { element, shell } = inShell(<MetricsPage />, overrides);
  renderPage(element, { path: '/admin/metrics' });
  await act(async () => {});
  return shell;
}

/** Sets a date field inside the date group named `group`. */
async function setDate(group: string, field: 'מתאריך' | 'עד תאריך', value: string) {
  fireEvent.change(within(screen.getByRole('group', { name: group })).getByLabelText(field), { target: { value } });
  await act(async () => {});
}

describe('MetricsPage (41) inside the admin pages', () => {
  beforeEach(() => {
    api.fetchMetrics.mockReset().mockImplementation(async ({ topics } = {}) => ({ ok: true, data: metricsReport(topics) }));
  });

  it('loads the six usage sections in one call, without the cleanup jobs', async () => {
    await renderMetrics();
    expect(api.fetchMetrics).toHaveBeenCalledExactlyOnceWith({ from: '', to: '', topics: USAGE_TOPICS });
    expect(screen.getByRole('heading', { level: 1, name: 'מדדי שימוש' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'משתמשים', 'פעילות', 'יצירת סיפורים', 'קריאה ומעורבות', 'בטיחות', 'תחומי עניין',
    ]);
    expect(screen.queryByText('ניקוי נתונים')).not.toBeInTheDocument();
  });

  it('writes in Hebrew, with the fast tags by their names and its own note', async () => {
    await renderMetrics();
    expect(screen.getByText('הצטרפו בטווח').previousSibling).toHaveTextContent('2');
    expect(screen.getByText('בהלה')).toBeInTheDocument();
    expect(screen.queryByText('English note')).not.toBeInTheDocument();
    expect(screen.getByText('טווח: \u20662026-12-01\u2069 עד \u20662026-12-31\u2069 · עודכן \u20662026-12-31 08:00 UTC\u2069'))
      .toBeInTheDocument();
  });

  it('lets the frame handle a refused call', async () => {
    api.fetchMetrics.mockResolvedValue({ ok: false, failure: { kind: 'mfa' } });
    const shell = await renderMetrics();
    expect(shell.fail).toHaveBeenCalledWith({ kind: 'mfa' }, expect.anything());
  });

  it("asks again for the page's dates, for every section that keeps them", async () => {
    await renderMetrics();
    await setDate('תאריכי הדף', 'מתאריך', '2026-09-01');
    expect(api.fetchMetrics).toHaveBeenLastCalledWith({ from: '2026-09-01', to: '', topics: USAGE_TOPICS });
    expect(api.fetchMetrics).toHaveBeenCalledTimes(2);
  });

  it('gives a section dates of its own, in a call of its own, and back', async () => {
    await renderMetrics();
    await setDate('תאריכי בטיחות', 'עד תאריך', '2026-10-31');
    expect(api.fetchMetrics).toHaveBeenCalledWith({ from: '', to: '2026-10-31', topics: ['safety'] });
    expect(api.fetchMetrics).toHaveBeenLastCalledWith({
      from: '', to: '', topics: USAGE_TOPICS.filter((topic) => topic !== 'safety'),
    });

    // The page's dates leave the section's alone.
    api.fetchMetrics.mockClear();
    await setDate('תאריכי הדף', 'מתאריך', '2026-09-01');
    expect(api.fetchMetrics).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ from: '2026-09-01' }));
    expect(within(screen.getByRole('group', { name: 'תאריכי בטיחות' })).getByLabelText('עד תאריך')).toHaveValue('2026-10-31');

    api.fetchMetrics.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'חזרה לתאריכי הדף' }));
    await act(async () => {});
    expect(api.fetchMetrics).toHaveBeenCalledExactlyOnceWith({ from: '2026-09-01', to: '', topics: USAGE_TOPICS });
    expect(within(screen.getByRole('group', { name: 'תאריכי בטיחות' })).getByLabelText('מתאריך')).toHaveValue('2026-09-01');
  });

  it("reloads every part from a failed call's נסו שוב", async () => {
    let retry: (() => void) | undefined;
    const fail = vi.fn((_failure: unknown, options: FailureOptions = {}) => { retry = options.retry; });
    api.fetchMetrics.mockResolvedValue({ ok: false, failure: { kind: 'error', id: 'E02' } });
    await renderMetrics({ fail });
    await setDate('תאריכי בטיחות', 'מתאריך', '2026-10-01');
    api.fetchMetrics.mockClear();
    await act(async () => retry?.());
    expect(api.fetchMetrics).toHaveBeenCalledTimes(2);
  });

  it('turns Refresh off when calls are paused', async () => {
    await renderMetrics({ canCall: false });
    expect(screen.getByRole('button', { name: 'רענון' })).toBeDisabled();
  });

  describe('in English', () => {
    afterEach(async () => {
      await act(() => i18n.changeLanguage('he'));
    });

    it('writes in English', async () => {
      await act(() => i18n.changeLanguage('en'));
      await renderMetrics();
      expect(screen.getByRole('heading', { level: 1, name: 'Usage metrics' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
      expect(screen.getByText('Startle')).toBeInTheDocument();
    });
  });
});
