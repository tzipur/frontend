import type { MetricsReport, MetricsTopic, MetricsTopics } from '../api/metrics';

/** Every usage topic, in the order the usage page (41) shows them. */
export const USAGE_TOPICS: MetricsTopic[] = ['users', 'activity', 'generation', 'engagement', 'safety', 'interests'];

const empty: Omit<MetricsTopics, 'cleanup'> = {
  users: {
    total: 7, new: 2, parents: 4, pt_parents: 3, spouses: 1, children: 3, registered: 5, guests: 2,
    new_users_daily: [], new_users_weekly: [], new_users_monthly: [],
  },
  activity: { note: 'English note', daily_active_users: [], weekly_active_users: [], daily_unique_users: [], weekly_unique_users: [] },
  generation: {
    total_requests: 0, requests_daily: [], requests_weekly: [], requests_monthly: [],
    funnel: { completed: 0, failed: 0, blocked: 0, open: 0 },
    edits: { stories_edited: 0, total_edits: 0, avg_edits_per_request: 0 },
    fast_tags: { catalogue_size: 8, total_tag_uses: 1, per_tag: { startle: 1 }, unmapped_uses: 0, requests_using_free_text: 0 },
    target_age: { with_known_age: 0, buckets: {} },
    story_length: { stories: 0, avg_chapters: 0, avg_text_chars: 0 },
  },
  engagement: { stories_read_total: 0, distinct_stories_read: 0, reads_per_story: {}, parent_tip_opens_total: 0, distinct_parents_opened_tip: 0 },
  safety: { blocked_total: 0, by_guardrail: {} },
  interests: { children: 3, children_with_interests: 1, avg_interests_per_child: 1, parents_with_interests: 1 },
};

/** A report holding the topics asked for, as GET /admin/metrics answers. */
export function metricsReport(
  topics: MetricsTopic[] = USAGE_TOPICS,
  { from = '2026-12-01T00:00:00+00:00', to = '2026-12-31T08:00:00+00:00' } = {},
): MetricsReport {
  const report: MetricsReport = { window: { from, to }, generated_at: to };
  for (const topic of topics) if (topic !== 'cleanup') Object.assign(report, { [topic]: empty[topic] });
  return report;
}
