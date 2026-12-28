import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2, RefreshCw } from 'lucide-react';
import { FAULT_KINDS, listFaults, type FaultKind, type FaultPeriod } from '../../api/admin';
import { formatAgeGroup, formatShortDateTime, shortId } from './lib/format';
import { useAdminData } from './lib/useAdminData';
import { useAdminShell } from './lib/shell';
import {
  ActionButton,
  Badge,
  Pager,
  Segmented,
  headingClass,
  tableClass,
  tableWrapClass,
  tdClass,
  thClass,
  type Tone,
} from './components/ui';

const PERIODS: FaultPeriod[] = ['24h', '7d', '30d'];
const TONE: Record<FaultKind, Tone> = {
  create_failed: 'bad',
  safety_block: 'warn',
  illustration_failed: 'info',
  edit_failed: 'bad',
};

const periodOf = (value: string | null): FaultPeriod =>
  PERIODS.includes(value as FaultPeriod) ? (value as FaultPeriod) : '7d';
const kindOf = (value: string | null): FaultKind | undefined =>
  FAULT_KINDS.includes(value as FaultKind) ? (value as FaultKind) : undefined;
const pageOf = (value: string | null) => {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? page : 1;
};

/** Faults (40, ADM 3.4): failed and blocked generations, by period and kind; refreshed by hand only. */
export default function FaultsPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const { canCall } = useAdminShell();
  const [params, setParams] = useSearchParams();
  const period = periodOf(params.get('period'));
  const kind = kindOf(params.get('kind'));
  const page = pageOf(params.get('page'));
  const here = location.pathname + location.search;

  const { data, loading, reload } = useAdminData(() => listFaults({ period, kind, page }), `${period}|${kind}|${page}`);

  const update = (changes: { period?: FaultPeriod; kind?: FaultKind | null; page?: number }) => {
    const next = { period, kind: kind ?? null, page, ...changes };
    const query = new URLSearchParams();
    if (next.period !== '7d') query.set('period', next.period);
    if (next.kind) query.set('kind', next.kind);
    if (next.page > 1) query.set('page', String(next.page));
    setParams(query, { replace: true });
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <>
      <div className="flex items-center gap-3">
        <h1 className={headingClass}>{t('admin.faults.title')}</h1>
        <span className="flex-1" />
        <Segmented
          name="period"
          legend={t('admin.faults.period')}
          options={PERIODS.map((value) => ({ value, label: t(`admin.faults.periods.${value}`) }))}
          value={period}
          onChange={(value) => update({ period: value, page: 1 })}
        />
        <ActionButton
          variant="secondary"
          icon={<RefreshCw aria-hidden="true" className="h-[15px] w-[15px]" />}
          busy={loading}
          disabled={!canCall}
          onClick={() => void reload()}
        >
          {t('admin.faults.refresh')}
        </ActionButton>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {FAULT_KINDS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => update({ kind: kind === value ? null : value, page: 1 })}
            className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-start transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-tzipur-sky-dark ${
              kind === value ? 'border-tzipur-sky bg-tzipur-sky/10' : 'border-tzipur-border bg-tzipur-surface hover:bg-tzipur-sand/60'
            }`}
          >
            <span className="text-[11.5px] text-tzipur-muted">{t(`admin.faults.kinds.${value}`)}</span>
            <span className="text-[22px] font-bold tabular-nums text-tzipur-brown">{data ? (data.counts[value] ?? 0) : '–'}</span>
          </button>
        ))}
      </div>

      <div className={tableWrapClass}>
        <table className={tableClass} aria-busy={loading || undefined}>
          <thead>
            <tr>
              <th scope="col" className={thClass}>{t('admin.faults.columns.at')}</th>
              <th scope="col" className={thClass}>{t('admin.faults.columns.kind')}</th>
              <th scope="col" className={thClass}>{t('admin.faults.columns.user')}</th>
              <th scope="col" className={thClass}>{t('admin.faults.columns.age')}</th>
              <th scope="col" className={thClass}>{t('admin.faults.columns.code')}</th>
              <th scope="col" className={thClass}>{t('admin.faults.columns.attempts')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.faults.map((fault, index) => (
              <tr key={`${fault.created_at}-${index}`}>
                <td className={tdClass}>{formatShortDateTime(fault.created_at)}</td>
                <td className={tdClass}>
                  <Badge tone={TONE[fault.kind] ?? 'info'}>{t(`admin.faults.kinds.${fault.kind}`)}</Badge>
                </td>
                <td className={tdClass}>
                  {fault.requestor_id ? (
                    <Link
                      to={`/admin/users/${encodeURIComponent(fault.requestor_id)}`}
                      state={{ back: here }}
                      dir="ltr"
                      title={fault.requestor_id}
                      className="font-medium text-tzipur-sky-dark hover:underline"
                    >
                      {shortId(fault.requestor_id)}
                    </Link>
                  ) : fault.is_guest ? (
                    t('admin.faults.guest')
                  ) : (
                    '–'
                  )}
                </td>
                <td className={tdClass}>
                  <span dir="ltr">{formatAgeGroup(fault.age_group)}</span>
                </td>
                <td className={tdClass}>
                  <code dir="ltr" className="rounded bg-tzipur-sand px-1 py-0.5 text-[11px]">
                    {fault.code}
                  </code>
                </td>
                <td className={tdClass}>{fault.attempts ?? '–'}</td>
              </tr>
            ))}
            {data && data.faults.length === 0 && (
              <tr>
                <td colSpan={6} className={`${tdClass} py-6 text-center text-tzipur-muted`}>
                  {t('admin.faults.empty')}
                </td>
              </tr>
            )}
            {!data && loading && (
              <tr>
                <td colSpan={6} className={`${tdClass} py-6`}>
                  <Loader2 aria-hidden="true" className="mx-auto h-6 w-6 animate-spin text-tzipur-sky" />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <Pager
          label={t('admin.users.pages')}
          summary={t('admin.faults.footer', { count: data.total, page: data.page, pages })}
          page={page}
          pages={pages}
          onPage={(value) => update({ page: value })}
          previousLabel={t('admin.users.previous')}
          nextLabel={t('admin.users.next')}
          disabled={!canCall || loading}
        />
      )}
    </>
  );
}
