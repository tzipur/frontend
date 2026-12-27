import type { CleanupEntity, CleanupJob, CleanupJobReport, Summary } from '../../../api/metrics';
import { Card, STATUS } from './charts';
import { CLEANUP_JOBS, fmt, type JobView } from './cleanupJobs';

/**
 * The "Cleanup" topic of the operator dashboard: one card per job that deletes
 * data, in the order the jobs run each night (see ./cleanupJobs). Plain tables,
 * not charts: the reader wants exact counts and times.
 */

const STATUS_COLOR: Record<string, string> = {
  ok: STATUS.good,
  failed: STATUS.critical,
  refused: STATUS.warning,
  skipped: STATUS.neutral,
};

const th = 'text-right font-medium text-slate-500 px-2 py-1 whitespace-nowrap';
const td = 'text-right tabular-nums px-2 py-1 whitespace-nowrap';
const rowHead = 'text-left font-medium text-slate-700 px-2 py-1 whitespace-nowrap';

function Failed({ n }: { n: number }) {
  return <span className={n > 0 ? 'font-bold text-red-700' : undefined}>{fmt(n)}</span>;
}

function TimeCells({ s }: { s: Summary }) {
  return (
    <>
      <td className={td}>{fmt(s.avg)}</td>
      <td className={td}>{fmt(s.p50)}</td>
      <td className={td}>{fmt(s.p90)}</td>
      <td className={td}>{fmt(s.max)}</td>
      <td className={td}>{s.count ? fmt(s.total) : '—'}</td>
    </>
  );
}

function LastRun({ last }: { last: CleanupJobReport['last_run'] }) {
  if (!last) return <span>never ran in this window</span>;
  return (
    <span>
      last run {last.started_at.slice(0, 16).replace('T', ' ')} UTC ·{' '}
      <span className="inline-flex items-center gap-1">
        <span aria-hidden className="inline-block w-2 h-2 rounded-full"
          style={{ background: STATUS_COLOR[last.status] || STATUS.neutral }} />
        <span className="font-medium text-slate-700">{last.status}</span>
      </span>
      {last.reason && <> ({last.reason})</>}
    </span>
  );
}

export function CleanupJobCard({ view, report }: { view: JobView; report: CleanupJobReport }) {
  const { runs } = report;
  return (
    <Card title={`${view.title} · ${view.schedule}`}>
      <p className="text-xs text-slate-500 mb-3">
        {runs.total} run(s): {runs.ok} ok, <Failed n={runs.failed} /> failed, {runs.refused} refused,{' '}
        {runs.skipped} skipped · <LastRun last={report.last_run} />
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200">
              <th className={rowHead} />
              <th className={th}>Found</th>
              <th className={th}>Deleted</th>
              <th className={th}>Failed</th>
              <th className={th}>Avg ms</th>
              <th className={th}>p50 ms</th>
              <th className={th}>p90 ms</th>
              <th className={th}>Max ms</th>
              <th className={th}>Total ms</th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map(([entity, label]) => {
              const e: CleanupEntity = report[entity];
              return (
                <tr key={entity} className="border-b border-slate-100">
                  <th scope="row" className={rowHead}>{label}</th>
                  <td className={td}>{fmt(e.found)}</td>
                  <td className={td}>{fmt(e.ok)}</td>
                  <td className={td}><Failed n={e.failed} /></td>
                  <TimeCells s={e.ms} />
                </tr>
              );
            })}
            <tr>
              <th scope="row" className={rowHead}>Whole run</th>
              <td className={td} colSpan={3} />
              <TimeCells s={report.run_ms} />
            </tr>
          </tbody>
        </table>
      </div>
      {view.perUser.length > 0 && (
        <table className="text-xs mt-3">
          <thead>
            <tr className="border-b border-slate-200">
              <th className={rowHead} />
              <th className={th}>Avg</th>
              <th className={th}>p50</th>
              <th className={th}>p90</th>
              <th className={th}>Max</th>
            </tr>
          </thead>
          <tbody>
            {view.perUser.map(([entity, label]) => {
              const s = report[entity].per_user;
              return (
                <tr key={entity}>
                  <th scope="row" className={rowHead}>{label}</th>
                  <td className={td}>{fmt(s.avg)}</td>
                  <td className={td}>{fmt(s.p50)}</td>
                  <td className={td}>{fmt(s.p90)}</td>
                  <td className={td}>{fmt(s.max)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {view.storageCalls && (
        <p className="text-[11px] text-slate-400 mt-2">
          Storage calls: {report.storage_calls.ok} ok, <Failed n={report.storage_calls.failed} /> failed.
          An image's time is its batch's time divided by the images in the batch.
        </p>
      )}
    </Card>
  );
}

export function CleanupCards({ cleanup }: { cleanup: Partial<Record<CleanupJob, CleanupJobReport>> }) {
  return (
    <div className="grid gap-4">
      {CLEANUP_JOBS.map((view) => {
        const report = cleanup[view.job];
        return report ? <CleanupJobCard key={view.job} view={view} report={report} /> : null;
      })}
    </div>
  );
}
