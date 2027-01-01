import { useTranslation } from 'react-i18next';
import type { Series } from '../../api/metrics';
import { Card, StatTile, StatGrid, BarList, LineChart, STATUS } from './components/charts';
import { MetricsBoard, type BoardSection, type Granularity } from './components/MetricsBoard';

/** The target child's age buckets, youngest first (app/services/metrics.py). */
const AGE_BUCKETS = ['0-3', '4-5', '6-8', '9+'];

/**
 * The usage metrics (F-D, screen 41), inside the admin pages: what parents and
 * children do. The admin check and the authenticator code guard it (ADM 2.2),
 * as for 38-40. Each section has its own dates; the cleanup jobs are on the
 * operations page (41b).
 */
export default function MetricsPage() {
  const { t } = useTranslation();
  const m = (key: string, values: Record<string, unknown> = {}) => t(`metrics.${key}`, values);

  const sections: BoardSection[] = [
    {
      topic: 'users',
      title: m('users.title'),
      series: true,
      render: ({ users: u }, g) => u && (
        <>
          <StatGrid>
            <StatTile label={m('users.total')} value={u.total} />
            {u.new !== undefined && <StatTile label={m('users.new')} value={u.new} />}
            <StatTile label={m('users.ptParents')} value={u.pt_parents} />
            <StatTile label={m('users.spouses')} value={u.spouses} />
            <StatTile label={m('users.children')} value={u.children} />
            <StatTile label={m('users.registered')} value={u.registered} />
            <StatTile label={m('users.guests')} value={u.guests} />
          </StatGrid>
          <div className="mt-4">
            <Card title={`${m('users.newUsers')} (${m(`granularity.${g}`)})`}>
              <LineChart data={pick(u.new_users_daily, u.new_users_weekly, u.new_users_monthly, g)} label={m('users.newUsers')} />
            </Card>
          </div>
        </>
      ),
    },
    {
      topic: 'activity',
      title: m('activity.title'),
      render: ({ activity: a }) => a && (
        <>
          <p className="mb-3 text-xs text-tzipur-muted">{m('activity.note')}</p>
          <div className="grid gap-4 md:grid-cols-2">
            <Card title={m('activity.daily')}><LineChart data={a.daily_active_users} label={m('activity.daily')} /></Card>
            <Card title={m('activity.weekly')}><LineChart data={a.weekly_active_users} label={m('activity.weekly')} /></Card>
          </div>
        </>
      ),
    },
    {
      topic: 'generation',
      title: m('generation.title'),
      series: true,
      render: ({ generation: gen }, g) => gen && (
        <>
          <StatGrid>
            <StatTile label={m('generation.requests')} value={gen.total_requests} />
            <StatTile label={m('generation.storiesEdited')} value={gen.edits.stories_edited} />
            <StatTile label={m('generation.totalEdits')} value={gen.edits.total_edits} />
            <StatTile label={m('generation.avgEdits')} value={gen.edits.avg_edits_per_request} />
            <StatTile label={m('generation.avgChapters')} value={gen.story_length.avg_chapters} />
            <StatTile label={m('generation.avgChars')} value={gen.story_length.avg_text_chars} />
            <StatTile label={m('generation.freeText')} value={gen.fast_tags.requests_using_free_text} hint={m('generation.requestsHint')} />
            <StatTile label={m('generation.tagUses')} value={gen.fast_tags.total_tag_uses} />
          </StatGrid>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Card title={`${m('generation.requestsChart')} (${m(`granularity.${g}`)})`}>
              <LineChart data={pick(gen.requests_daily, gen.requests_weekly, gen.requests_monthly, g)} label={m('generation.requestsChart')} />
            </Card>
            <Card title={m('generation.funnel.title')}>
              <BarList items={[
                { label: m('generation.funnel.completed'), value: gen.funnel.completed, color: STATUS.good },
                { label: m('generation.funnel.open'), value: gen.funnel.open, color: STATUS.neutral },
                { label: m('generation.funnel.blocked'), value: gen.funnel.blocked, color: STATUS.warning },
                { label: m('generation.funnel.failed'), value: gen.funnel.failed, color: STATUS.critical },
              ]} />
            </Card>
            <Card title={m('generation.tags')}>
              <BarList items={Object.entries(gen.fast_tags.per_tag)
                .sort((a, b) => b[1] - a[1])
                .map(([tag, value]) => ({ label: t(`creation.tracks.${tag}`, { defaultValue: tag }), value }))} />
              {gen.fast_tags.unmapped_uses > 0 && (
                <p className="mt-2 text-[11px] text-tzipur-muted">{m('generation.unmapped', { count: gen.fast_tags.unmapped_uses })}</p>
              )}
            </Card>
            <Card title={m('generation.age')}>
              <BarList items={AGE_BUCKETS
                .filter((b) => b in gen.target_age.buckets)
                .map((b) => ({ label: b, value: gen.target_age.buckets[b] }))} />
              <p className="mt-2 text-[11px] text-tzipur-muted">{m('generation.knownAge', { count: gen.target_age.with_known_age })}</p>
            </Card>
          </div>
        </>
      ),
    },
    {
      topic: 'engagement',
      title: m('engagement.title'),
      render: ({ engagement: e }) => e && (
        <>
          <StatGrid>
            <StatTile label={m('engagement.reads')} value={e.stories_read_total} />
            <StatTile label={m('engagement.distinct')} value={e.distinct_stories_read} />
            <StatTile label={m('engagement.tipOpens')} value={e.parent_tip_opens_total} />
            <StatTile label={m('engagement.tipParents')} value={e.distinct_parents_opened_tip} />
          </StatGrid>
          <div className="mt-4">
            <Card title={m('engagement.perStory')}>
              <BarList items={Object.entries(e.reads_per_story)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 10)
                .map(([label, value]) => ({ label, value }))} />
            </Card>
          </div>
        </>
      ),
    },
    {
      topic: 'safety',
      title: m('safety.title'),
      render: ({ safety: s }) => s && (
        <>
          <StatGrid>
            <StatTile label={m('safety.blocked')} value={s.blocked_total} />
          </StatGrid>
          <div className="mt-4">
            <Card title={m('safety.byGuardrail')}>
              <BarList items={[
                { label: m('safety.redLine'), value: s.by_guardrail.red_line || 0, color: STATUS.critical },
                { label: m('safety.contentSafety'), value: s.by_guardrail.content_safety || 0, color: STATUS.warning },
                { label: m('safety.unknown'), value: s.by_guardrail.unknown || 0, color: STATUS.neutral },
              ]} />
            </Card>
          </div>
        </>
      ),
    },
    {
      topic: 'interests',
      title: m('interests.title'),
      render: ({ interests: i }) => i && (
        <StatGrid>
          <StatTile label={m('interests.children')} value={i.children} />
          <StatTile label={m('interests.childrenWith')} value={i.children_with_interests} />
          <StatTile label={m('interests.avgPerChild')} value={i.avg_interests_per_child} />
          <StatTile label={m('interests.parentsWith')} value={i.parents_with_interests} />
        </StatGrid>
      ),
    },
  ];

  return <MetricsBoard title={m('usage.title')} sections={sections} />;
}

function pick(daily: Series[], weekly: Series[], monthly: Series[], g: Granularity) {
  return g === 'weekly' ? weekly : g === 'monthly' ? monthly : daily;
}
