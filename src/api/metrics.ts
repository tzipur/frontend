import { getMetrics } from './admin';

// F-D metrics report. Mirrors app/services/metrics.py:build_report.
export interface Series { period: string; count: number; }

/** The report's topics. A report holds the topics it was asked for. */
export interface MetricsTopics {
  users: {
    total: number;
    /** Who joined inside the window; absent from a backend before 2026-12-31. */
    new?: number;
    parents: number;
    pt_parents: number;
    spouses: number;
    children: number;
    registered: number;
    guests: number;
    new_users_daily: Series[];
    new_users_weekly: Series[];
    new_users_monthly: Series[];
  };
  activity: {
    note: string;
    daily_active_users: Series[];
    weekly_active_users: Series[];
    daily_unique_users: Series[];
    weekly_unique_users: Series[];
  };
  generation: {
    total_requests: number;
    requests_daily: Series[];
    requests_weekly: Series[];
    requests_monthly: Series[];
    funnel: { completed: number; failed: number; blocked: number; open: number };
    edits: { stories_edited: number; total_edits: number; avg_edits_per_request: number };
    fast_tags: {
      catalogue_size: number;
      total_tag_uses: number;
      per_tag: Record<string, number>;
      unmapped_uses: number;
      requests_using_free_text: number;
    };
    target_age: { with_known_age: number; buckets: Record<string, number> };
    story_length: { stories: number; avg_chapters: number; avg_text_chars: number };
  };
  engagement: {
    stories_read_total: number;
    distinct_stories_read: number;
    reads_per_story: Record<string, number>;
    parent_tip_opens_total: number;
    distinct_parents_opened_tip: number;
  };
  safety: {
    blocked_total: number;
    by_guardrail: Record<string, number>;
  };
  interests: {
    children: number;
    children_with_interests: number;
    avg_interests_per_child: number;
    parents_with_interests: number;
  };
  cleanup: Record<CleanupJob, CleanupJobReport>;
}

export type MetricsTopic = keyof MetricsTopics;

/**
 * The window every number honours (totals as of its end), and the topics
 * asked for. A topic can still be missing: cleanup until sql/cleanup_runs.sql
 * has run.
 */
export type MetricsReport = {
  window: { from: string; to: string };
  generated_at: string;
} & Partial<MetricsTopics>;

// The jobs that delete data (app/enums.py CleanupJob).
export type CleanupJob =
  | 'guest_story_ttl'
  | 'story_cleanup'
  | 'guest_inactivity'
  | 'unfinished_registration'
  | 'storage_sweep';

// count/total/avg/p50/p90/max of a list (milliseconds or counts); null when empty.
export interface Summary {
  count: number;
  total: number;
  avg: number | null;
  p50: number | null;
  p90: number | null;
  max: number | null;
}

export interface CleanupEntity {
  found: number;
  ok: number;
  failed: number;
  ms: Summary;
}

// One job's runs in the window. Mirrors app/services/metrics.py:_cleanup_topic.
export interface CleanupJobReport {
  runs: { total: number; ok: number; failed: number; refused: number; skipped: number };
  run_ms: Summary;
  last_run: { started_at: string; status: string; reason: string | null } | null;
  users: CleanupEntity;
  stories: CleanupEntity & { per_user: Summary };
  // The images' size in bytes, found and removed (the storage sweep only).
  // Missing from a backend older than 1 Jan 2027.
  images: CleanupEntity & { per_user: Summary; bytes_found?: number; bytes_freed?: number };
  storage_calls: { ok: number; failed: number };
}

/**
 * Fetch the metrics report from GET /admin/metrics, behind the admin check
 * (the Supabase JWT with a fresh authenticator code, ADM 2.2). It replaced the
 * shared X-Metrics-Secret.
 */
export function fetchMetrics(query: { from?: string; to?: string; topics?: MetricsTopic[] } = {}) {
  return getMetrics<MetricsReport>({
    from: query.from || undefined,
    to: query.to || undefined,
    topics: query.topics,
  });
}
