import { useCallback, useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchMetrics, type MetricsReport, type MetricsTopic } from '../../../api/metrics';
import type { AdminResult } from '../../../api/admin';
import { useAdminShell } from '../../Admin/lib/shell';
import { useAdminData } from '../../Admin/lib/useAdminData';
import { ltr, utcTime } from './format';

export type Granularity = 'daily' | 'weekly' | 'monthly';
const GRANULARITIES: Granularity[] = ['daily', 'weekly', 'monthly'];

/** A date range as the date fields hold it: YYYY-MM-DD, empty for no limit. */
export interface DateRange {
  from: string;
  to: string;
}
const ALL_TIME: DateRange = { from: '', to: '' };

export interface BoardSection {
  topic: MetricsTopic;
  title: string;
  /** The section has time series, so it offers daily, weekly or monthly. */
  series?: boolean;
  /** The section's body, from a report that holds its topic. */
  render: (report: MetricsReport, granularity: Granularity) => ReactNode;
}

/** A load that sends nothing: a section that follows the page's dates. */
const NOTHING: AdminResult<MetricsReport | null> = { ok: true, data: null };

const day = (iso: string) => ltr(iso.slice(0, 10));

/**
 * The frame of the admin metrics pages (41 usage, 41b operations): the title,
 * the page's date range and Refresh, and one section per topic.
 *
 * Every section starts with the page's dates; the sections that keep them load
 * in one call. A section given dates of its own loads alone, and its
 * "the page's dates" button joins it back. A page with one section has only
 * the dates at the top: they are the section's.
 */
export function MetricsBoard({ title, sections }: { title: string; sections: BoardSection[] }) {
  const { t } = useTranslation();
  const { canCall } = useAdminShell();
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const [own, setOwn] = useState<Partial<Record<MetricsTopic, DateRange>>>({});
  const [grain, setGrain] = useState<Partial<Record<MetricsTopic, Granularity>>>({});
  const [round, setRound] = useState(0);
  const refresh = useCallback(() => setRound((n) => n + 1), []);
  const single = sections.length === 1;

  const following = sections.filter((s) => !own[s.topic]).map((s) => s.topic);
  const shared = useAdminData<MetricsReport | null>(
    () => (following.length ? fetchMetrics({ ...range, topics: following }) : Promise.resolve(NOTHING)),
    `${following.join(',')}|${range.from}|${range.to}|${round}`,
    { retry: refresh },
  );

  return (
    <div className="flex-1 rounded-xl bg-tzipur-cream text-tzipur-brown">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">{title}</h1>
            {shared.data && (
              <p className="mt-0.5 text-xs text-tzipur-muted">
                {t('metrics.window', { from: day(shared.data.window.from), to: day(shared.data.window.to) })}
                {' · '}
                {t('metrics.generated', { time: utcTime(shared.data.generated_at) })}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <RangeFields
              label={single ? t('metrics.range.sectionDates', { section: sections[0].title }) : t('metrics.range.pageDates')}
              range={range}
              onChange={setRange}
            />
            <button
              type="button"
              onClick={refresh}
              disabled={!canCall || shared.loading}
              aria-busy={shared.loading || undefined}
              className="rounded bg-tzipur-sky px-3 py-1.5 text-sm font-medium text-white hover:bg-tzipur-sky-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t('metrics.refresh')}
            </button>
          </div>
        </header>

        {sections.map((section) => (
          <BoardSectionView
            key={section.topic}
            section={section}
            shared={shared}
            pageRange={range}
            own={own[section.topic]}
            round={round}
            retry={refresh}
            ranged={!single}
            granularity={grain[section.topic] ?? 'daily'}
            onGranularity={(g) => setGrain((all) => ({ ...all, [section.topic]: g }))}
            onRange={(next) => setOwn((all) => ({ ...all, [section.topic]: next }))}
            onFollow={() =>
              setOwn((all) => {
                const rest = { ...all };
                delete rest[section.topic];
                return rest;
              })
            }
          />
        ))}
      </div>
    </div>
  );
}

interface SectionViewProps {
  section: BoardSection;
  shared: { data: MetricsReport | null; loading: boolean };
  pageRange: DateRange;
  /** The section's own dates; none while it follows the page's. */
  own: DateRange | undefined;
  round: number;
  retry: () => void;
  /** The section shows date fields of its own (a page of several sections). */
  ranged: boolean;
  granularity: Granularity;
  onGranularity: (g: Granularity) => void;
  onRange: (range: DateRange) => void;
  onFollow: () => void;
}

function BoardSectionView({
  section, shared, pageRange, own, round, retry, ranged, granularity, onGranularity, onRange, onFollow,
}: SectionViewProps) {
  const { t } = useTranslation();
  const headingId = useId();
  // Its own call while it has dates of its own; none while it follows the page.
  const mine = useAdminData<MetricsReport | null>(
    () => (own ? fetchMetrics({ ...own, topics: [section.topic] }) : Promise.resolve(NOTHING)),
    own ? `${own.from}|${own.to}|${round}` : 'page',
    { retry },
  );
  const report = own ? mine.data : shared.data;
  const loading = own ? mine.loading : shared.loading;
  const has = report?.[section.topic] !== undefined;

  let body: ReactNode;
  if (report && has) body = section.render(report, granularity);
  else if (loading) body = <p className="text-sm text-tzipur-muted">{t('metrics.loading')}</p>;
  else if (report) body = <p className="text-sm text-tzipur-muted">{t('metrics.unavailable')}</p>;

  return (
    <section aria-labelledby={headingId} className="mb-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-tzipur-border pb-2">
        <div>
          <h2 id={headingId} className="text-lg font-bold text-tzipur-brown">{section.title}</h2>
          {own && mine.data && (
            <p className="text-xs text-tzipur-muted">
              {t('metrics.window', { from: day(mine.data.window.from), to: day(mine.data.window.to) })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {ranged && (
            <RangeFields
              label={t('metrics.range.sectionDates', { section: section.title })}
              range={own ?? pageRange}
              onChange={onRange}
            />
          )}
          {own && (
            <button
              type="button"
              onClick={onFollow}
              className="rounded border border-tzipur-border bg-tzipur-surface px-2 py-1 text-xs font-medium text-tzipur-brown hover:bg-tzipur-sand"
            >
              {t('metrics.range.usePage')}
            </button>
          )}
          {section.series && (
            <label className="flex flex-col gap-1 text-xs text-tzipur-muted">
              {t('metrics.granularity.label')}
              <select
                value={granularity}
                onChange={(e) => onGranularity(e.target.value as Granularity)}
                className="rounded border border-tzipur-border bg-tzipur-surface px-2 py-1 text-sm text-tzipur-brown"
              >
                {GRANULARITIES.map((g) => (
                  <option key={g} value={g}>{t(`metrics.granularity.${g}`)}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <div aria-busy={loading || undefined} className={loading && has ? 'opacity-60' : undefined}>
        {body}
      </div>
    </section>
  );
}

/** From and To date fields, named as a group; an empty field has no limit. */
function RangeFields({ label, range, onChange }: { label: string; range: DateRange; onChange: (range: DateRange) => void }) {
  const { t } = useTranslation();
  const field = 'rounded border border-tzipur-border bg-tzipur-surface px-2 py-1 text-sm text-tzipur-brown';
  return (
    <fieldset className="flex items-end gap-2">
      <legend className="sr-only">{label}</legend>
      <label className="flex flex-col gap-1 text-xs text-tzipur-muted">
        {t('metrics.range.from')}
        <input
          type="date"
          value={range.from}
          max={range.to || undefined}
          onChange={(e) => onChange({ ...range, from: e.target.value })}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-tzipur-muted">
        {t('metrics.range.to')}
        <input
          type="date"
          value={range.to}
          min={range.from || undefined}
          onChange={(e) => onChange({ ...range, to: e.target.value })}
          className={field}
        />
      </label>
    </fieldset>
  );
}
