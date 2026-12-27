import type { CleanupJob } from '../../../api/metrics';

/**
 * The cleanup jobs the dashboard shows (app/enums.py CleanupJob), in the order
 * they run each night, and which rows each one has.
 *
 * "Per user" in the sweep means per family folder: a story's images sit in the
 * folder of the family that made it.
 */

export type Entity = 'users' | 'stories' | 'images';

export interface JobView {
  job: CleanupJob;
  title: string;
  schedule: string;
  rows: [Entity, string][];
  perUser: [('stories' | 'images'), string][];
  storageCalls?: boolean;
}

export const CLEANUP_JOBS: JobView[] = [
  {
    job: 'guest_story_ttl',
    title: 'Guest stories older than 7 days',
    schedule: '03:30 UTC',
    rows: [['stories', 'Stories']],
    perUser: [['stories', 'Stories per guest family']],
  },
  {
    job: 'story_cleanup',
    title: 'Deleted, failed and expired stories',
    schedule: '03:45 UTC',
    rows: [['stories', 'Stories']],
    perUser: [],
  },
  {
    job: 'guest_inactivity',
    title: 'Guests inactive for 30 days',
    schedule: '04:00 UTC',
    rows: [['users', 'Guests'], ['stories', 'Stories']],
    perUser: [['stories', 'Stories per guest']],
  },
  {
    job: 'storage_sweep',
    title: 'Storage sweep (images of deleted stories)',
    schedule: '04:03 UTC',
    rows: [['users', 'Family folders'], ['stories', 'Story folders'], ['images', 'Images']],
    perUser: [['images', 'Images per family folder']],
    storageCalls: true,
  },
  {
    job: 'unfinished_registration',
    title: 'Unfinished registrations (day 7)',
    schedule: '04:30 UTC',
    rows: [['users', 'People'], ['stories', 'Stories']],
    perUser: [['stories', 'Stories per person']],
  },
];

/** A number for a table cell: up to 2 decimals below 10, whole above; "—" for none. */
export function fmt(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—';
  return v.toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 });
}
