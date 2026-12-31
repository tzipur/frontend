import { api } from './api';
import { sendWithRefresh } from '../lib/apiCall';
import type { AnyErrorId } from '../pages/Register/lib/errors';

// The admin APIs (ADM 4.1-4.6). Mirrors app/routers/admin.py and app/services/admin.py.

export type UserStatus = 'all' | 'active' | 'blocked';
export type BlockDuration = '24h' | '7d' | '30d';
export type FaultPeriod = '24h' | '7d' | '30d';
export type FaultKind = 'create_failed' | 'safety_block' | 'illustration_failed' | 'edit_failed';
export const FAULT_KINDS: FaultKind[] = ['create_failed', 'safety_block', 'illustration_failed', 'edit_failed'];

export interface AdminUserRow {
  user_id: string;
  email: string | null;
  created_at: string | null;
  last_active_at: string | null;
  saved_stories: number;
  blocked_until: string | null;
}

export interface UsersPage {
  total: number;
  page: number;
  page_size: number;
  users: AdminUserRow[];
}

export interface AdminAction {
  at: string | null;
  admin_email: string | null;
  action: 'block' | 'unblock' | 'delete';
  detail: { duration?: BlockDuration } | null;
}

export interface AdminUser {
  user_id: string;
  email: string | null;
  created_at: string | null;
  last_active_at: string | null;
  blocked_until: string | null;
  counts: {
    active_children: number;
    stories_created: number;
    stories_saved: number;
    safety_blocks_90d: number;
  };
  actions: AdminAction[];
}

export interface Fault {
  created_at: string | null;
  kind: FaultKind;
  code: string;
  requestor_id: string | null;
  is_guest: boolean;
  age_group: string | null;
  attempts: number | null;
}

export interface FaultsPage {
  period: FaultPeriod;
  counts: Record<FaultKind, number>;
  total: number;
  page: number;
  page_size: number;
  faults: Fault[];
}

/**
 * Why an admin call failed, as the page should show it (ADM 3.5):
 * - mfa: no code yet, or one over 12 hours old; open 37.
 * - lost: the session is gone (REG E-05).
 * - not_admin: the caller isn't an admin; the not-found page.
 * - error: a toast with this id.
 */
export type AdminFailure =
  | { kind: 'mfa' }
  | { kind: 'lost' }
  | { kind: 'not_admin' }
  | { kind: 'error'; id: AnyErrorId; status?: number };

export type AdminResult<T> = { ok: true; data: T } | { ok: false; failure: AdminFailure };

/**
 * page: a call that opens a page (4.1, 4.6, metrics); its 404 means the caller isn't an admin.
 * target: a call about one parent (4.2-4.5); its 404 means the parent is gone (E-97).
 */
type Scope = 'page' | 'target';

const TIMEOUT = 15_000;
const BLOCK_TIMEOUT = 20_000;
const DELETE_TIMEOUT = 30_000;

async function adminCall<T>(scope: Scope, request: () => Promise<{ data: T }>): Promise<AdminResult<T>> {
  const sent = await sendWithRefresh(async () => (await request()).data);
  if (sent.ok) return sent;
  return { ok: false, failure: classify(scope, sent.status, sent.detail, sent.timedOut) };
}

export function classify(scope: Scope, status: number | undefined, detail: unknown, timedOut: boolean): AdminFailure {
  if (status === 401) return detail === 'mfa_required' ? { kind: 'mfa' } : { kind: 'lost' };
  if (status === 404) return scope === 'page' ? { kind: 'not_admin' } : { kind: 'error', id: 'ADM_E97', status };
  if (status === 409) return { kind: 'error', id: 'ADM_E97', status };
  if (status === 403 && scope === 'target') return { kind: 'error', id: 'ADM_E98', status };
  if (status === 400 || status === 422) return { kind: 'error', id: 'E02', status };
  if (status === 429) return { kind: 'error', id: 'E03', status };
  if (status === undefined) {
    if (timedOut) return { kind: 'error', id: 'E01' };
    if (!navigator.onLine) return { kind: 'error', id: 'E00' };
  }
  return { kind: 'error', id: 'ADM_E99', status };
}

const options = (timeout = TIMEOUT) => ({ handlesAuthErrors: true, timeout });

/** 4.1 */
export function listUsers(params: { q?: string; status: UserStatus; page: number }) {
  const query: Record<string, string | number> = { status: params.status, page: params.page };
  if (params.q) query.q = params.q;
  return adminCall('page', () => api.get<UsersPage>('/admin/users', { ...options(), params: query }));
}

const userPath = (userId: string) => `/admin/users/${encodeURIComponent(userId)}`;

/** 4.2, which also writes a view row in the log. */
export function getUser(userId: string) {
  return adminCall('target', () => api.get<AdminUser>(userPath(userId), options()));
}

/** 4.3 */
export function blockUser(userId: string, duration: BlockDuration) {
  return adminCall('target', () =>
    api.post<{ blocked_until: string }>(`${userPath(userId)}/block`, { duration }, options(BLOCK_TIMEOUT)),
  );
}

/** 4.4 */
export function unblockUser(userId: string) {
  return adminCall('target', () =>
    api.post<{ blocked_until: null }>(`${userPath(userId)}/unblock`, undefined, options(BLOCK_TIMEOUT)),
  );
}

/** 4.5: deleted when the account is gone, pending when the daily job finishes it. */
export function deleteUser(userId: string, confirmEmail: string) {
  return adminCall('target', () =>
    api.post<{ status: 'deleted' | 'pending' }>(
      `${userPath(userId)}/delete`,
      { confirm_email: confirmEmail },
      options(DELETE_TIMEOUT),
    ),
  );
}

/** 4.6 */
export function listFaults(params: { period: FaultPeriod; kind?: FaultKind; page: number }) {
  const query: Record<string, string | number> = { period: params.period, page: params.page };
  if (params.kind) query.kind = params.kind;
  return adminCall('page', () => api.get<FaultsPage>('/admin/faults', { ...options(), params: query }));
}

/** MET's report, behind the same admin check (GET /admin/metrics). */
export function getMetrics<T>(params: { from?: string; to?: string; topics?: string[] }) {
  const query: Record<string, string> = {};
  if (params.from) query.from = params.from;
  if (params.to) query.to = params.to;
  if (params.topics?.length) query.topics = params.topics.join(',');
  return adminCall('page', () => api.get<T>('/admin/metrics', { ...options(), params: query }));
}
