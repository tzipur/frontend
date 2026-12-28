import i18n from '../../../i18n';

/** Times on the admin pages are in Israel time (ADM 3.5). */
export const ADMIN_TIME_ZONE = 'Asia/Jerusalem';

const partsFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: ADMIN_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

interface Parts {
  day: string;
  month: string;
  year: string;
  hour: string;
  minute: string;
}

function partsOf(date: Date): Parts {
  const parts: Record<string, string> = {};
  for (const part of partsFormat.formatToParts(date)) parts[part.type] = part.value;
  return { day: parts.day, month: parts.month, year: parts.year, hour: parts.hour, minute: parts.minute };
}

const parse = (iso: string | null | undefined) => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

const NONE = '–';

/** 12.08.2026 */
export function formatDate(iso: string | null | undefined): string {
  const date = parse(iso);
  if (!date) return NONE;
  const { day, month, year } = partsOf(date);
  return `${day}.${month}.${year}`;
}

/** 04.10, as in the blocked badge on 38. */
export function formatDayMonth(iso: string | null | undefined): string {
  const date = parse(iso);
  if (!date) return NONE;
  const { day, month } = partsOf(date);
  return `${day}.${month}`;
}

/** 22.09.2026 14:05, as in 39's action log. */
export function formatDateTime(iso: string | null | undefined): string {
  const date = parse(iso);
  if (!date) return NONE;
  const { day, month, year, hour, minute } = partsOf(date);
  return `${day}.${month}.${year} ${hour}:${minute}`;
}

/** 01.10 09:42, as in 40's table. */
export function formatShortDateTime(iso: string | null | undefined): string {
  const date = parse(iso);
  if (!date) return NONE;
  const { day, month, hour, minute } = partsOf(date);
  return `${day}.${month} ${hour}:${minute}`;
}

/** Whole calendar days in Israel between the two moments. */
function daysBetween(then: Date, now: Date): number {
  const dayNumber = (date: Date) => {
    const { day, month, year } = partsOf(date);
    return Date.UTC(Number(year), Number(month) - 1, Number(day)) / 86_400_000;
  };
  return dayNumber(now) - dayNumber(then);
}

/** היום, אתמול, לפני 3 ימים, לפני חודשיים: the last activity on 38. */
export function formatRelative(iso: string | null | undefined, now = new Date()): string {
  const date = parse(iso);
  if (!date) return NONE;
  const days = Math.max(0, daysBetween(date, now));
  if (days === 0) return i18n.t('admin.time.today');
  if (days === 1) return i18n.t('admin.time.yesterday');
  if (days < 30) return i18n.t('admin.time.daysAgo', { count: days });
  if (days < 365) return i18n.t('admin.time.monthsAgo', { count: Math.floor(days / 30) });
  return i18n.t('admin.time.yearsAgo', { count: Math.floor(days / 365) });
}

/** היום, 09:12, or 12.08.2026, 09:12: the last activity on 39. */
export function formatActivity(iso: string | null | undefined, now = new Date()): string {
  const date = parse(iso);
  if (!date) return NONE;
  const { hour, minute } = partsOf(date);
  const days = daysBetween(date, now);
  const day =
    days === 0 ? i18n.t('admin.time.today') : days === 1 ? i18n.t('admin.time.yesterday') : formatDate(iso);
  return `${day}, ${hour}:${minute}`;
}

/** The id shortened to its first 4 and last 2 characters (ADM 2.7). */
export const shortId = (id: string) => (id.length > 6 ? `${id.slice(0, 4)}…${id.slice(-2)}` : id);

/** 6-7 becomes 6–7, as drawn. */
export const formatAgeGroup = (group: string | null) => (group ? group.replace('-', '–') : NONE);

/** Now plus the block's length, for the confirm dialog (ADM 2.5 step 1). */
export const BLOCK_HOURS = { '24h': 24, '7d': 168, '30d': 720 } as const;
export function blockEnd(duration: keyof typeof BLOCK_HOURS, now = Date.now()): string {
  return new Date(now + BLOCK_HOURS[duration] * 3_600_000).toISOString();
}
