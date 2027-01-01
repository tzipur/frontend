import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { CleanupJobReport, Summary } from '../../../api/metrics';
import { CleanupCards } from './cleanup';
import { CLEANUP_JOBS, fmt, fmtBytes } from './cleanupJobs';

const none: Summary = { count: 0, total: 0, avg: null, p50: null, p90: null, max: null };
const some = (avg: number): Summary => ({ count: 2, total: avg * 2, avg, p50: avg, p90: avg, max: avg });

function report(overrides: Partial<CleanupJobReport> = {}): CleanupJobReport {
  return {
    runs: { total: 0, ok: 0, failed: 0, refused: 0, skipped: 0 },
    run_ms: none,
    last_run: null,
    users: { found: 0, ok: 0, failed: 0, ms: none },
    stories: { found: 0, ok: 0, failed: 0, ms: none, per_user: none },
    images: { found: 0, ok: 0, failed: 0, ms: none, per_user: none },
    storage_calls: { ok: 0, failed: 0 },
    ...overrides,
  };
}

describe('fmt', () => {
  it('shows a dash for no value', () => {
    expect(fmt(null)).toBe('—');
    expect(fmt(undefined)).toBe('—');
  });
  it('keeps 2 decimals below 10 and none above', () => {
    expect(fmt(0.354)).toBe('0.35');
    expect(fmt(1234.567)).toBe('1,235');
  });
});

describe('fmtBytes', () => {
  const plain = (s: string) => s.replace(/[\u2066\u2069]/g, '');
  it('shows a dash for no value', () => {
    expect(fmtBytes(undefined)).toBe('—');
  });
  it('steps up by 1024, with one decimal past bytes', () => {
    expect(plain(fmtBytes(0))).toBe('0 B');
    expect(plain(fmtBytes(1023))).toBe('1,023 B');
    expect(plain(fmtBytes(1536))).toBe('1.5 KB');
    expect(plain(fmtBytes(3.2 * 1024 * 1024))).toBe('3.2 MB');
    expect(plain(fmtBytes(5 * 1024 ** 3))).toBe('5 GB');
  });
});

describe('CleanupCards', () => {
  it('shows one card per job, in the order they run', () => {
    const cleanup = Object.fromEntries(CLEANUP_JOBS.map((v) => [v.job, report()]));
    render(<CleanupCards cleanup={cleanup} />);
    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent?.replace(/[\u2066\u2069]/g, ''));
    expect(titles).toEqual([
      'סיפורי אורחים בני יותר מ-7 ימים · 03:30 UTC',
      'סיפורים שנמחקו, נכשלו או פגו · 03:45 UTC',
      'אורחים שלא נכנסו 30 יום · 04:00 UTC',
      'ניקוי האחסון (תמונות של סיפורים שנמחקו) · 04:03 UTC',
      'הרשמות שלא הושלמו (יום 7) · 04:30 UTC',
    ]);
    expect(screen.getAllByText(/לא רץ בטווח הזה/)).toHaveLength(5);
  });

  it('shows the counts, the times and the last run of a job', () => {
    render(<CleanupCards cleanup={{
      storage_sweep: report({
        runs: { total: 3, ok: 2, failed: 1, refused: 0, skipped: 0 },
        last_run: { started_at: '2026-12-24T04:03:05+00:00', status: 'refused', reason: 'too_many_orphans' },
        images: { found: 12, ok: 10, failed: 2, ms: some(0.5), per_user: some(4) },
        storage_calls: { ok: 2, failed: 1 },
      }),
    }} />);
    const row = screen.getByRole('row', { name: /^תמונות 12/ });
    expect(within(row).getAllByRole('cell').map((c) => c.textContent))
      .toEqual(['12', '10', '2', '0.5', '0.5', '0.5', '0.5', '1']);
    expect(screen.getByText(/2026-12-24 04:03 UTC/)).toBeInTheDocument();
    expect(screen.getByText('נעצרו')).toBeInTheDocument();
    expect(screen.getByText(/too_many_orphans/)).toBeInTheDocument();
    expect(screen.getByText(/קריאות לאחסון: הצליחו: 2/)).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /^תמונות לתיקיית משפחה/ })).toHaveTextContent('4');
  });

  it('shows the space the sweep freed, and none for the other jobs', () => {
    render(<CleanupCards cleanup={{
      storage_sweep: report({
        images: { found: 4, ok: 3, failed: 1, ms: none, per_user: none,
                  bytes_found: 4 * 1024 * 1024, bytes_freed: 3 * 1024 * 1024 },
      }),
      story_cleanup: report(),
    }} />);
    const line = screen.getByText(/נפח שהתפנה/);
    expect(line.textContent?.replace(/[\u2066\u2069]/g, '')).toBe(
      'נפח שהתפנה מהתמונות שנמחקו: 3 MB (מתוך 4 MB שנמצאו)');
    expect(screen.getAllByText(/נפח שהתפנה/)).toHaveLength(1);
  });

  it('shows a dash for the space when the backend sent none', () => {
    render(<CleanupCards cleanup={{ storage_sweep: report() }} />);
    expect(screen.getByText(/נפח שהתפנה/)).toHaveTextContent('נפח שהתפנה מהתמונות שנמחקו: — (מתוך — שנמצאו)');
  });

  it('shows no per-user table for a job that has none', () => {
    render(<CleanupCards cleanup={{ story_cleanup: report() }} />);
    expect(screen.getAllByRole('table')).toHaveLength(1);
  });

  it('leaves out a job the backend did not report', () => {
    render(<CleanupCards cleanup={{ guest_inactivity: report() }} />);
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
    expect(screen.queryByText(/קריאות לאחסון/)).not.toBeInTheDocument();
  });
});
