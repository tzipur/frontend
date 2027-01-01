import { useTranslation } from 'react-i18next';
import type { CleanupEntity, CleanupJob, CleanupJobReport, Summary } from '../../../api/metrics';
import { Card, STATUS } from './charts';
import { ltr, utcTime } from './format';
import { CLEANUP_JOBS, fmt, fmtBytes, type JobView } from './cleanupJobs';

/**
 * The cleanup topic of the operations page (41b): one card per job that deletes
 * data, in the order the jobs run each night (see ./cleanupJobs). Plain tables,
 * not charts: the reader wants exact counts and times.
 */

const STATUS_COLOR: Record<string, string> = {
  ok: STATUS.good,
  failed: STATUS.critical,
  refused: STATUS.warning,
  skipped: STATUS.neutral,
};

const th = 'text-end font-medium text-tzipur-muted px-2 py-1 whitespace-nowrap';
const td = 'text-end tabular-nums px-2 py-1 whitespace-nowrap';
const rowHead = 'text-start font-medium text-tzipur-brown px-2 py-1 whitespace-nowrap';

function Failed({ n }: { n: number }) {
  return <span className={n > 0 ? 'font-bold text-chart-critical' : undefined}>{fmt(n)}</span>;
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
  const { t } = useTranslation();
  if (!last) return <span>{t('metrics.cleanup.neverRan')}</span>;
  return (
    <span>
      {t('metrics.cleanup.lastRun', { time: utcTime(last.started_at) })}{' '}
      <span className="inline-flex items-center gap-1">
        <span aria-hidden className="inline-block w-2 h-2 rounded-full"
          style={{ background: STATUS_COLOR[last.status] || STATUS.neutral }} />
        <span className="font-medium text-tzipur-brown">
          {t(`metrics.cleanup.status.${last.status}`, { defaultValue: last.status })}
        </span>
      </span>
      {last.reason && <> (<bdi>{last.reason}</bdi>)</>}
    </span>
  );
}

export function CleanupJobCard({ view, report }: { view: JobView; report: CleanupJobReport }) {
  const { t } = useTranslation();
  const c = (key: string) => t(`metrics.cleanup.${key}`);
  const { runs } = report;
  return (
    <Card title={`${c(`jobs.${view.job}`)} · ${ltr(view.schedule)}`}>
      <p className="text-xs text-tzipur-muted mb-3">
        {c('runs')}: {fmt(runs.total)} · {c('status.ok')}: {fmt(runs.ok)} · {c('status.failed')}: <Failed n={runs.failed} /> ·{' '}
        {c('status.refused')}: {fmt(runs.refused)} · {c('status.skipped')}: {fmt(runs.skipped)} · <LastRun last={report.last_run} />
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-tzipur-border">
              <th className={rowHead} />
              <th className={th}>{c('columns.found')}</th>
              <th className={th}>{c('columns.deleted')}</th>
              <th className={th}>{c('columns.failed')}</th>
              <th className={th}>{c('columns.avgMs')}</th>
              <th className={th}>{c('columns.p50Ms')}</th>
              <th className={th}>{c('columns.p90Ms')}</th>
              <th className={th}>{c('columns.maxMs')}</th>
              <th className={th}>{c('columns.totalMs')}</th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map(([entity, label]) => {
              const e: CleanupEntity = report[entity];
              return (
                <tr key={entity} className="border-b border-tzipur-border">
                  <th scope="row" className={rowHead}>{c(`rows.${label}`)}</th>
                  <td className={td}>{fmt(e.found)}</td>
                  <td className={td}>{fmt(e.ok)}</td>
                  <td className={td}><Failed n={e.failed} /></td>
                  <TimeCells s={e.ms} />
                </tr>
              );
            })}
            <tr>
              <th scope="row" className={rowHead}>{c('rows.wholeRun')}</th>
              <td className={td} colSpan={3} />
              <TimeCells s={report.run_ms} />
            </tr>
          </tbody>
        </table>
      </div>
      {view.perUser.length > 0 && (
        <table className="text-xs mt-3">
          <thead>
            <tr className="border-b border-tzipur-border">
              <th className={rowHead} />
              <th className={th}>{c('columns.avg')}</th>
              <th className={th}>{c('columns.p50')}</th>
              <th className={th}>{c('columns.p90')}</th>
              <th className={th}>{c('columns.max')}</th>
            </tr>
          </thead>
          <tbody>
            {view.perUser.map(([entity, label]) => {
              const s = report[entity].per_user;
              return (
                <tr key={entity}>
                  <th scope="row" className={rowHead}>{c(`rows.${label}`)}</th>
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
      {view.spaceFreed && (
        <p className="text-xs text-tzipur-brown mt-3">
          {t('metrics.cleanup.spaceFreed', {
            freed: fmtBytes(report.images.bytes_freed),
            found: fmtBytes(report.images.bytes_found),
          })}
        </p>
      )}
      {view.storageCalls && (
        <p className="text-[11px] text-tzipur-muted mt-2">
          {c('storageCalls')}: {c('status.ok')}: {fmt(report.storage_calls.ok)} · {c('status.failed')}:{' '}
          <Failed n={report.storage_calls.failed} />. {c('imageTime')}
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
