import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2, Search } from 'lucide-react';
import { listUsers, type UserStatus } from '../../api/admin';
import { formatDate, formatDayMonth, formatRelative } from './lib/format';
import { useAdminData } from './lib/useAdminData';
import { useAdminShell } from './lib/shell';
import { Badge, Pager, Segmented, headingClass, tableClass, tableWrapClass, tdClass, thClass } from './components/ui';

const STATUSES: UserStatus[] = ['all', 'active', 'blocked'];
/** Searches 300 ms after typing stops (ADM 3.2). */
const SEARCH_DELAY_MS = 300;
/** Shorter text is ignored (ADM 2.4). */
const MIN_SEARCH = 3;

const statusOf = (value: string | null): UserStatus =>
  STATUSES.includes(value as UserStatus) ? (value as UserStatus) : 'all';
const pageOf = (value: string | null) => {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? page : 1;
};

/** Users (38, ADM 3.2): registered parents, with the search, filter and page in the address. */
export default function UsersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { canCall } = useAdminShell();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = statusOf(params.get('status'));
  const page = pageOf(params.get('page'));
  const [typed, setTyped] = useState(q);
  const here = location.pathname + location.search;

  const search = q.trim().length >= MIN_SEARCH ? q.trim() : undefined;
  const { data, loading } = useAdminData(() => listUsers({ q: search, status, page }), `${search}|${status}|${page}`);

  const update = (changes: { status?: UserStatus; page?: number }) => {
    const next = { q, status, page, ...changes };
    const query = new URLSearchParams();
    if (next.q) query.set('q', next.q);
    if (next.status !== 'all') query.set('status', next.status);
    if (next.page > 1) query.set('page', String(next.page));
    setParams(query, { replace: true });
  };

  // The search box follows the address when it changes from outside, e.g. back from 39.
  const sent = useRef(q);
  useEffect(() => {
    if (q === sent.current) return;
    sent.current = q;
    setTyped(q);
  }, [q]);

  useEffect(() => {
    if (typed === sent.current) return;
    const timer = window.setTimeout(() => {
      sent.current = typed;
      setParams(
        (current) => {
          const query = new URLSearchParams(current);
          if (typed) query.set('q', typed);
          else query.delete('q');
          query.delete('page');
          return query;
        },
        { replace: true },
      );
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [typed, setParams]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const open = (userId: string) => navigate(`/admin/users/${encodeURIComponent(userId)}`, { state: { back: here } });

  return (
    <>
      <div className="flex items-center gap-3">
        <h1 className={headingClass}>{t('admin.users.title')}</h1>
        <span className="flex-1" />
        <Segmented
          name="status"
          legend={t('admin.users.filter')}
          options={STATUSES.map((value) => ({ value, label: t(`admin.users.status.${value}`) }))}
          value={status}
          onChange={(value) => update({ status: value, page: 1 })}
        />
      </div>

      <div className="relative">
        <label htmlFor="admin-user-search" className="sr-only">
          {t('admin.users.search')}
        </label>
        <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tzipur-muted" />
        <input
          id="admin-user-search"
          type="search"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder={t('admin.users.search')}
          autoComplete="off"
          spellCheck={false}
          maxLength={254}
          className="h-10 w-full rounded-xl border border-tzipur-border bg-tzipur-surface ps-9 pe-3 text-[13px] text-tzipur-brown placeholder:text-tzipur-muted focus:outline-none focus:ring-2 focus:ring-tzipur-sky"
        />
      </div>

      <div className={tableWrapClass}>
        <table className={tableClass} aria-busy={loading || undefined}>
          <thead>
            <tr>
              <th scope="col" className={thClass}>{t('admin.users.columns.email')}</th>
              <th scope="col" className={thClass}>{t('admin.users.columns.created')}</th>
              <th scope="col" className={thClass}>{t('admin.users.columns.lastActive')}</th>
              <th scope="col" className={thClass}>{t('admin.users.columns.stories')}</th>
              <th scope="col" className={thClass}>{t('admin.users.columns.status')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.users.map((user) => (
              <tr key={user.user_id} className="cursor-pointer hover:bg-tzipur-sand/60" onClick={() => open(user.user_id)}>
                <td className={tdClass}>
                  <Link
                    to={`/admin/users/${encodeURIComponent(user.user_id)}`}
                    state={{ back: here }}
                    dir="ltr"
                    className="font-medium text-tzipur-sky-dark hover:underline"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {user.email ?? t('admin.users.noEmail')}
                  </Link>
                </td>
                <td className={tdClass}>{formatDate(user.created_at)}</td>
                <td className={tdClass}>{formatRelative(user.last_active_at)}</td>
                <td className={tdClass}>{user.saved_stories}</td>
                <td className={tdClass}>
                  {user.blocked_until ? (
                    <Badge tone="bad">{t('admin.users.blockedUntil', { date: formatDayMonth(user.blocked_until) })}</Badge>
                  ) : (
                    <Badge tone="ok">{t('admin.users.active')}</Badge>
                  )}
                </td>
              </tr>
            ))}
            {data && data.users.length === 0 && (
              <tr>
                <td colSpan={5} className={`${tdClass} py-6 text-center text-tzipur-muted`}>
                  {t('admin.users.empty')}
                </td>
              </tr>
            )}
            {!data && loading && (
              <tr>
                <td colSpan={5} className={`${tdClass} py-6`}>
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
          summary={t('admin.users.footer', { count: data.total, page: data.page, pages })}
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
