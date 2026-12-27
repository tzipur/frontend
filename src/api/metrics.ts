import axios from 'axios';
import { API_BASE_URL } from './api';

// F-D metrics report. Mirrors app/services/metrics.py:build_report.
export interface Series { period: string; count: number; }

export interface MetricsReport {
  window: { from: string; to: string };
  generated_at: string;
  users: {
    total: number;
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
  // Optional: a backend from before the cleanup metrics has no such topic.
  cleanup?: Record<CleanupJob, CleanupJobReport>;
}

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
  images: CleanupEntity & { per_user: Summary };
  storage_calls: { ok: number; failed: number };
}

/**
 * Fetch the metrics report. Authenticated with the operator-entered
 * X-Metrics-Secret (NOT the Supabase JWT), so we use a bare axios call that does
 * NOT pass through the shared client's interceptors -- a wrong secret returns 403
 * and must not trip the app's global auth_error sign-out.
 */
export async function fetchMetrics(
  secret: string,
  from?: string,
  to?: string,
): Promise<MetricsReport> {
  const params: Record<string, string> = {};
  if (from) params.from = from;
  if (to) params.to = to;
  const response = await axios.get<MetricsReport>(`${API_BASE_URL}/internal/metrics`, {
    headers: { 'X-Metrics-Secret': secret },
    params,
  });
  return response.data;
}
