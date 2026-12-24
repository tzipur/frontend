import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchMetrics } from '../../api/metrics';
import type { MetricsReport } from '../../api/metrics';
import {
  Section, Card, StatTile, StatGrid, BarList, LineChart, STATUS,
} from './components/charts';
import { CleanupCards } from './components/cleanup';
import { deviceStore } from '../../lib/deviceStore';

const SECRET_KEY = 'tzipur:metrics_secret';

type Granularity = 'daily' | 'weekly' | 'monthly';

export default function MetricsPage() {
  const [secret, setSecret] = useState<string>(() => {
    return deviceStore.session.get(SECRET_KEY) || '';
  });
  const [secretInput, setSecretInput] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [granularity, setGranularity] = useState<Granularity>('daily');

  const query = useQuery<MetricsReport>({
    queryKey: ['metrics', secret, from, to],
    queryFn: () => fetchMetrics(secret, from || undefined, to || undefined),
    enabled: !!secret,
    retry: false,
    meta: { suppressErrorToast: true },
  });

  const isAuthError = (query.error as any)?.response?.status === 403;

  const saveSecret = (value: string) => {
    deviceStore.session.set(SECRET_KEY, value);
    setSecret(value);
  };
  const clearSecret = () => {
    deviceStore.session.remove(SECRET_KEY);
    setSecret('');
    setSecretInput('');
  };

  // --- Secret gate ---------------------------------------------------------
  if (!secret || isAuthError) {
    return (
      <div dir="ltr" className="min-h-[100dvh] bg-slate-50 flex items-center justify-center p-6">
        <form
          onSubmit={(e) => { e.preventDefault(); if (secretInput.trim()) saveSecret(secretInput.trim()); }}
          className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 shadow-sm"
        >
          <h1 className="text-lg font-bold text-slate-800 mb-1">Metrics dashboard</h1>
          <p className="text-sm text-slate-500 mb-4">Enter the operator metrics secret to view the report.</p>
          {isAuthError && (
            <p className="text-sm text-red-600 mb-3">The secret was rejected. Please check it and try again.</p>
          )}
          <input
            type="password"
            autoFocus
            value={secretInput}
            onChange={(e) => setSecretInput(e.target.value)}
            placeholder="X-Metrics-Secret"
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
          <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg py-2 text-sm">
            View metrics
          </button>
        </form>
      </div>
    );
  }

  // --- Dashboard -----------------------------------------------------------
  const r = query.data;

  return (
    <div dir="ltr" className="min-h-[100dvh] bg-slate-50 text-slate-800">
      <div className="max-w-5xl mx-auto px-4 py-6">
        <header className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-xl font-bold">Tzipur — metrics</h1>
            {r && (
              <p className="text-xs text-slate-500 mt-0.5">
                Window {r.window.from.slice(0, 10)} → {r.window.to.slice(0, 10)} · generated {r.generated_at.slice(0, 19).replace('T', ' ')} UTC
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-slate-500 flex flex-col gap-1">
              From
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
                className="border border-slate-300 rounded px-2 py-1 text-sm" />
            </label>
            <label className="text-xs text-slate-500 flex flex-col gap-1">
              To
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
                className="border border-slate-300 rounded px-2 py-1 text-sm" />
            </label>
            <label className="text-xs text-slate-500 flex flex-col gap-1">
              Granularity
              <select value={granularity} onChange={(e) => setGranularity(e.target.value as Granularity)}
                className="border border-slate-300 rounded px-2 py-1 text-sm bg-white">
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </label>
            <button onClick={() => query.refetch()} className="bg-slate-800 text-white rounded px-3 py-1.5 text-sm font-medium">
              Refresh
            </button>
            <button onClick={clearSecret} className="text-slate-500 hover:text-slate-700 text-xs underline ml-1">
              Change secret
            </button>
          </div>
        </header>

        {query.isLoading && <p className="text-slate-500">Loading…</p>}
        {query.isError && !isAuthError && <p className="text-red-600">Failed to load metrics.</p>}

        {r && (
          <>
            {/* USERS */}
            <Section title="Users">
              <StatGrid>
                <StatTile label="Total users" value={r.users.total} />
                <StatTile label="PT parents" value={r.users.pt_parents} />
                <StatTile label="Spouses" value={r.users.spouses} />
                <StatTile label="Children" value={r.users.children} />
                <StatTile label="Registered" value={r.users.registered} />
                <StatTile label="Guests" value={r.users.guests} />
              </StatGrid>
              <div className="mt-4">
                <Card title={`New users (${granularity})`}>
                  <LineChart data={pickSeries(r.users.new_users_daily, r.users.new_users_weekly, r.users.new_users_monthly, granularity)} label="new users" />
                </Card>
              </div>
            </Section>

            {/* ACTIVITY */}
            <Section title="Activity (DAU / WAU — proxy)">
              <p className="text-xs text-slate-500 mb-3">{r.activity.note}</p>
              <div className="grid md:grid-cols-2 gap-4">
                <Card title="Daily active users"><LineChart data={r.activity.daily_active_users} label="DAU" /></Card>
                <Card title="Weekly active users"><LineChart data={r.activity.weekly_active_users} label="WAU" /></Card>
              </div>
            </Section>

            {/* GENERATION */}
            <Section title="Generation">
              <StatGrid>
                <StatTile label="Total requests" value={r.generation.total_requests} />
                <StatTile label="Stories edited" value={r.generation.edits.stories_edited} />
                <StatTile label="Total edits" value={r.generation.edits.total_edits} />
                <StatTile label="Avg edits / request" value={r.generation.edits.avg_edits_per_request} />
                <StatTile label="Avg chapters" value={r.generation.story_length.avg_chapters} />
                <StatTile label="Avg text chars" value={r.generation.story_length.avg_text_chars} />
                <StatTile label="Free-text used" value={r.generation.fast_tags.requests_using_free_text} hint="requests" />
                <StatTile label="Fast-tag uses" value={r.generation.fast_tags.total_tag_uses} />
              </StatGrid>
              <div className="grid md:grid-cols-2 gap-4 mt-4">
                <Card title={`Requests (${granularity})`}>
                  <LineChart data={pickSeries(r.generation.requests_daily, r.generation.requests_weekly, r.generation.requests_monthly, granularity)} label="requests" />
                </Card>
                <Card title="Outcome funnel">
                  <BarList items={[
                    { label: 'Completed', value: r.generation.funnel.completed, color: STATUS.good },
                    { label: 'Open', value: r.generation.funnel.open, color: STATUS.neutral },
                    { label: 'Blocked', value: r.generation.funnel.blocked, color: STATUS.warning },
                    { label: 'Failed', value: r.generation.funnel.failed, color: STATUS.critical },
                  ]} />
                </Card>
                <Card title="Fast tags">
                  <BarList items={Object.entries(r.generation.fast_tags.per_tag)
                    .sort((a, b) => b[1] - a[1])
                    .map(([label, value]) => ({ label, value }))} />
                  {r.generation.fast_tags.unmapped_uses > 0 && (
                    <p className="text-[11px] text-slate-400 mt-2">{r.generation.fast_tags.unmapped_uses} unmapped tag use(s)</p>
                  )}
                </Card>
                <Card title="Target child age">
                  <BarList items={['0-3', '4-5', '6-8', '9+']
                    .filter((b) => b in r.generation.target_age.buckets)
                    .map((b) => ({ label: b, value: r.generation.target_age.buckets[b] }))} />
                  <p className="text-[11px] text-slate-400 mt-2">{r.generation.target_age.with_known_age} request(s) with known age</p>
                </Card>
              </div>
            </Section>

            {/* ENGAGEMENT */}
            <Section title="Engagement">
              <StatGrid>
                <StatTile label="Stories read" value={r.engagement.stories_read_total} />
                <StatTile label="Distinct stories read" value={r.engagement.distinct_stories_read} />
                <StatTile label="Parent-tip opens" value={r.engagement.parent_tip_opens_total} />
                <StatTile label="Parents who opened tip" value={r.engagement.distinct_parents_opened_tip} />
              </StatGrid>
              <div className="mt-4">
                <Card title="Reads per story (top 10)">
                  <BarList items={Object.entries(r.engagement.reads_per_story)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 10)
                    .map(([label, value]) => ({ label, value }))} />
                </Card>
              </div>
            </Section>

            {/* SAFETY */}
            <Section title="Safety">
              <StatGrid>
                <StatTile label="Blocked total" value={r.safety.blocked_total} />
              </StatGrid>
              <div className="mt-4">
                <Card title="Blocks by guardrail">
                  <BarList items={[
                    { label: 'Red line', value: r.safety.by_guardrail.red_line || 0, color: STATUS.critical },
                    { label: 'Content safety', value: r.safety.by_guardrail.content_safety || 0, color: STATUS.warning },
                    { label: 'Unknown', value: r.safety.by_guardrail.unknown || 0, color: STATUS.neutral },
                  ]} />
                </Card>
              </div>
            </Section>

            {/* INTERESTS */}
            <Section title="Interests">
              <StatGrid>
                <StatTile label="Children" value={r.interests.children} />
                <StatTile label="Children with interests" value={r.interests.children_with_interests} />
                <StatTile label="Avg interests / child" value={r.interests.avg_interests_per_child} />
                <StatTile label="Parents with interests" value={r.interests.parents_with_interests} />
              </StatGrid>
            </Section>

            {/* CLEANUP: the jobs that delete data; absent from an older backend */}
            {r.cleanup && (
              <Section title="Cleanup (jobs that delete data)">
                <CleanupCards cleanup={r.cleanup} />
              </Section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function pickSeries(daily: any, weekly: any, monthly: any, g: Granularity) {
  return g === 'weekly' ? weekly : g === 'monthly' ? monthly : daily;
}
