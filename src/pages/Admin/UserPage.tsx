import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Ban, Loader2, Trash2 } from 'lucide-react';
import ConfirmDialog from '../../components/ConfirmDialog';
import {
  blockUser,
  deleteUser,
  getUser,
  unblockUser,
  type AdminAction,
  type AdminResult,
  type BlockDuration,
} from '../../api/admin';
import { notifyInfo } from '../Register/lib/notify';
import { blockEnd, formatActivity, formatDate, formatDateTime, formatDayMonth } from './lib/format';
import { useAdminData } from './lib/useAdminData';
import { useAdminShell } from './lib/shell';
import {
  ActionButton,
  Badge,
  Segmented,
  headingClass,
  panelClass,
  panelTitleClass,
  tableClass,
  tdClass,
  thClass,
} from './components/ui';

const DURATIONS: BlockDuration[] = ['24h', '7d', '30d'];

/** 39's back link: to 38 with its search, filter and page, or to 40 when opened from there (ADM 3.3). */
const backOf = (state: unknown) => {
  const back = (state as { back?: unknown } | null)?.back;
  return typeof back === 'string' && /^\/admin\/(users|faults)(\?|$)/.test(back) ? back : '/admin/users';
};

const sameEmail = (typed: string, email: string | null) =>
  !!email && typed.trim().toLowerCase() === email.trim().toLowerCase();

type Busy = 'block' | 'unblock' | 'delete' | null;

/** A user's page (39, ADM 3.3): details, block or unblock, delete, and the action log. */
export default function UserPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { userId = '' } = useParams();
  const { canCall, fail } = useAdminShell();
  const { data: user, loading, reload } = useAdminData(() => getUser(userId), userId);
  const [duration, setDuration] = useState<BlockDuration>('24h');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [dialog, setDialog] = useState<'block' | 'delete' | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const back = backOf(location.state);

  /** Runs one action; the button spins and ignores clicks until it returns (ADM 3.5). */
  const act = async <T,>(kind: Exclude<Busy, null>, call: () => Promise<AdminResult<T>>, done: (data: T) => void) => {
    if (busy) return;
    setBusy(kind);
    const result = await call();
    setBusy(null);
    setDialog(null);
    if (result.ok) done(result.data);
    else fail(result.failure, { retry: () => void act(kind, call, done) });
  };

  const block = () =>
    act('block', () => blockUser(userId, duration), (data) => {
      notifyInfo('admin.user.blocked', { date: formatDateTime(data.blocked_until) });
      void reload();
    });

  const unblock = () =>
    act('unblock', () => unblockUser(userId), () => {
      notifyInfo('admin.user.unblocked');
      void reload();
    });

  const remove = () => {
    const typed = confirmEmail.trim();
    return act('delete', () => deleteUser(userId, typed), () => {
      notifyInfo('admin.user.deleted');
      navigate('/admin/users', { replace: true });
    });
  };

  const actionLabel = (action: AdminAction) => {
    if (action.action !== 'block') return t(`admin.user.action.${action.action}`);
    const length = action.detail?.duration;
    return length && DURATIONS.includes(length)
      ? t('admin.user.action.block', { duration: t(`admin.user.durations.${length}`) })
      : t('admin.user.action.blockPlain');
  };

  const email = user?.email ?? null;
  const emailText = email ?? t('admin.users.noEmail');
  const blocked = !!user?.blocked_until;
  const off = !canCall || !user;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Link to={back} className="text-[12.5px] font-bold text-tzipur-sky hover:underline">
          {back.startsWith('/admin/faults') ? t('admin.user.backToFaults') : t('admin.user.back')}
        </Link>
        {user && (
          <>
            <h1 dir="ltr" className={headingClass}>
              {emailText}
            </h1>
            {blocked ? (
              <Badge tone="bad">{t('admin.users.blockedUntil', { date: formatDayMonth(user.blocked_until) })}</Badge>
            ) : (
              <Badge tone="ok">{t('admin.users.active')}</Badge>
            )}
          </>
        )}
      </div>

      {!user && loading && <Loader2 aria-hidden="true" className="m-auto h-8 w-8 animate-spin text-tzipur-sky" />}

      {user && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <section className={panelClass} aria-labelledby="admin-user-details">
              <h2 id="admin-user-details" className={panelTitleClass}>
                {t('admin.user.details')}
              </h2>
              <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-1.5 text-[12.5px] tabular-nums">
                <dt className="text-tzipur-muted">{t('admin.user.created')}</dt>
                <dd>{formatDate(user.created_at)}</dd>
                <dt className="text-tzipur-muted">{t('admin.user.lastActive')}</dt>
                <dd>{formatActivity(user.last_active_at)}</dd>
                <dt className="text-tzipur-muted">{t('admin.user.children')}</dt>
                <dd>{user.counts.active_children}</dd>
                <dt className="text-tzipur-muted">{t('admin.user.storiesCreated')}</dt>
                <dd>{user.counts.stories_created}</dd>
                <dt className="text-tzipur-muted">{t('admin.user.storiesSaved')}</dt>
                <dd>{user.counts.stories_saved}</dd>
                <dt className="text-tzipur-muted">{t('admin.user.safetyBlocks')}</dt>
                <dd>{user.counts.safety_blocks_90d}</dd>
              </dl>
            </section>

            <section className={`${panelClass} flex flex-col gap-2`} aria-labelledby="admin-user-actions">
              <h2 id="admin-user-actions" className={panelTitleClass}>
                {t('admin.user.actions')}
              </h2>
              {blocked ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12.5px] font-bold text-tzipur-error">
                    {t('admin.user.blockedUntil', { date: formatDateTime(user.blocked_until) })}
                  </span>
                  <ActionButton variant="secondary" busy={busy === 'unblock'} disabled={off} onClick={() => void unblock()}>
                    {t('admin.user.unblock')}
                  </ActionButton>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Segmented
                    name="duration"
                    legend={t('admin.user.duration')}
                    options={DURATIONS.map((value) => ({ value, label: t(`admin.user.durations.${value}`) }))}
                    value={duration}
                    onChange={setDuration}
                    disabled={busy !== null}
                  />
                  <ActionButton
                    variant="dangerOutline"
                    icon={<Ban aria-hidden="true" className="h-[15px] w-[15px]" />}
                    busy={busy === 'block'}
                    disabled={off}
                    onClick={() => setDialog('block')}
                  >
                    {t('admin.user.block')}
                  </ActionButton>
                </div>
              )}

              <div className="flex flex-col gap-1.5 border-t border-tzipur-border pt-2">
                <label htmlFor="admin-delete-email" className="text-[12px] text-tzipur-muted">
                  {t('admin.user.deleteLabel')}
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="admin-delete-email"
                    type="text"
                    dir="ltr"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    value={confirmEmail}
                    onChange={(event) => setConfirmEmail(event.target.value)}
                    className="h-8 min-w-0 flex-1 rounded-[10px] border border-tzipur-border bg-tzipur-surface px-2.5 text-[12.5px] focus:outline-none focus:ring-2 focus:ring-tzipur-sky"
                  />
                  <ActionButton
                    variant="danger"
                    icon={<Trash2 aria-hidden="true" className="h-[15px] w-[15px]" />}
                    busy={busy === 'delete'}
                    disabled={off || !sameEmail(confirmEmail, email)}
                    onClick={() => setDialog('delete')}
                  >
                    {t('admin.user.delete')}
                  </ActionButton>
                </div>
              </div>
            </section>
          </div>

          <section className={panelClass} aria-labelledby="admin-user-log">
            <h2 id="admin-user-log" className={panelTitleClass}>
              {t('admin.user.log')} <small className="font-normal text-tzipur-muted">{t('admin.user.logHint')}</small>
            </h2>
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th scope="col" className={thClass}>{t('admin.user.logColumns.at')}</th>
                    <th scope="col" className={thClass}>{t('admin.user.logColumns.admin')}</th>
                    <th scope="col" className={thClass}>{t('admin.user.logColumns.action')}</th>
                  </tr>
                </thead>
                <tbody>
                  {user.actions.map((action, index) => (
                    <tr key={`${action.at}-${index}`}>
                      <td className={tdClass}>{formatDateTime(action.at)}</td>
                      <td className={tdClass}>
                        {action.admin_email ? <span dir="ltr">{action.admin_email}</span> : t('admin.user.removedAdmin')}
                      </td>
                      <td className={tdClass}>{actionLabel(action)}</td>
                    </tr>
                  ))}
                  {user.actions.length === 0 && (
                    <tr>
                      <td colSpan={3} className={`${tdClass} text-center text-tzipur-muted`}>
                        {t('admin.user.logEmpty')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {dialog === 'block' && user && (
        <ConfirmDialog
          title={t('admin.user.blockConfirm.title')}
          body={
            <Trans
              i18nKey="admin.user.blockConfirm.body"
              values={{ email: emailText, date: formatDateTime(blockEnd(duration)) }}
              components={{ email: <bdi dir="ltr" /> }}
            />
          }
          icon={<Ban aria-hidden="true" className="h-6 w-6" />}
          confirmLabel={t('admin.user.blockConfirm.confirm')}
          destructive
          busy={busy === 'block'}
          onConfirm={() => void block()}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog === 'delete' && user && (
        <ConfirmDialog
          title={t('admin.user.deleteConfirm.title')}
          body={
            <>
              <Trans
                i18nKey="admin.user.deleteConfirm.body"
                values={{ email: emailText }}
                components={{ email: <bdi dir="ltr" /> }}
              />
              <br />
              <strong>{t('admin.user.deleteConfirm.warning')}</strong>
            </>
          }
          icon={<Trash2 aria-hidden="true" className="h-6 w-6" />}
          confirmLabel={t('admin.user.deleteConfirm.confirm')}
          destructive
          busy={busy === 'delete'}
          onConfirm={() => void remove()}
          onCancel={() => setDialog(null)}
        />
      )}
    </>
  );
}
