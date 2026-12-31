import i18n from 'i18next';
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
  /** The job; its title is metrics.cleanup.jobs.<job>. */
  job: CleanupJob;
  schedule: string;
  /** Its table's rows: what each counts, and its name under metrics.cleanup.rows. */
  rows: [Entity, string][];
  /** Its per-user table's rows, named the same way. */
  perUser: [('stories' | 'images'), string][];
  storageCalls?: boolean;
}

export const CLEANUP_JOBS: JobView[] = [
  {
    job: 'guest_story_ttl',
    schedule: '03:30 UTC',
    rows: [['stories', 'stories']],
    perUser: [['stories', 'storiesPerGuestFamily']],
  },
  {
    job: 'story_cleanup',
    schedule: '03:45 UTC',
    rows: [['stories', 'stories']],
    perUser: [],
  },
  {
    job: 'guest_inactivity',
    schedule: '04:00 UTC',
    rows: [['users', 'guests'], ['stories', 'stories']],
    perUser: [['stories', 'storiesPerGuest']],
  },
  {
    job: 'storage_sweep',
    schedule: '04:03 UTC',
    rows: [['users', 'familyFolders'], ['stories', 'storyFolders'], ['images', 'images']],
    perUser: [['images', 'imagesPerFamilyFolder']],
    storageCalls: true,
  },
  {
    job: 'unfinished_registration',
    schedule: '04:30 UTC',
    rows: [['users', 'people'], ['stories', 'stories']],
    perUser: [['stories', 'storiesPerPerson']],
  },
];

/** A number for a table cell: up to 2 decimals below 10, whole above; "—" for none. */
export function fmt(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—';
  return v.toLocaleString(i18n.resolvedLanguage || 'he', { maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 });
}
