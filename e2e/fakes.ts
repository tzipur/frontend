import type { BrowserContext, Request, Route } from '@playwright/test';

/**
 * Test doubles for everything outside the browser: Supabase Auth, the
 * backend and the Turnstile CAPTCHA. The app runs as built; only its network
 * calls are answered here, so a test checks the screens and the calls they
 * make, not the real server.
 */

export const APP_ORIGIN = 'http://localhost:4174';
export const SUPABASE_URL = 'https://supabase.test';
export const API_URL = 'https://backend-gfjm.onrender.com';
/** supabase-js names its storage key after the first part of the Supabase host. */
export const SESSION_KEY = 'sb-supabase-auth-token';
export const TERMS_VERSION = '2026-10-01';

/** The code the fake mail "sends" to confirm an address (REG 2.2). */
export const SIGNUP_CODE = '123456';
/** The code the fake mail "sends" to reset a password (SIGN 3.6). */
export const RECOVERY_CODE = '654321';
/** The code the fake authenticator app shows (ADM 2.3), and the key it was set up with. */
export const MFA_CODE = '246810';
export const MFA_SECRET = 'E2EFAKETOTPSECRET234';
const CAPTCHA_TOKEN = 'e2e-captcha-ok';

export interface FakeStory {
  story_id: string;
  title: string;
  created_for: string | null;
  created_at: string;
  cover_image_url: string | null;
  /** approved: on a shelf. pending: ready to read, or a guest's story (LIB 2.1). */
  status: 'approved' | 'pending';
  read_count: number;
  last_read_at: string | null;
  is_favorite: boolean;
  labels: string[];
  chapters: { chapter_num: number; chapter_name?: string; text: string }[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** A ready story's days left, counted from when the app asks (LIB 3.2). */
const READY_DAYS_LEFT = 5;

export interface FakeUser {
  id: string;
  /** The confirmed address. */
  email: string | null;
  /** An address waiting for its code. */
  pendingEmail: string | null;
  password: string | null;
  isAnonymous: boolean;
  /** Has an account row on the backend (REG 4.6 done). */
  registered: boolean;
  children: Record<string, unknown>[];
  stories: FakeStory[];
  /** A story made as a guest, waiting for SIGN 4.6. */
  heldStory: FakeStory | null;
  /** A staff account: app_metadata.role is admin (ADM-LCK2). */
  staff: boolean;
  /** Set by an admin's block (ADM 4.3); Supabase refuses sign-in until then. */
  blockedUntil: string | null;
  /** Authenticator apps set up (ADM 2.3). */
  factors: { id: string; status: 'verified' | 'unverified' }[];
}

/** A row of a parent's action log (ADM 4.2). */
export interface FakeAdminAction {
  at: string;
  admin_email: string | null;
  action: 'block' | 'unblock' | 'delete';
  detail: { duration: string } | null;
  target: string;
}

const BLOCK_HOURS: Record<string, number> = { '24h': 24, '7d': 168, '30d': 720 };

export interface Session {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
  expires_at: number;
  refresh_token: string;
  user: Record<string, unknown>;
}

export interface Call {
  method: string;
  path: string;
  body: unknown;
}

/** A Supabase logout: which token it came with and how far it reached. */
export interface Logout {
  scope: string;
  userId: string | undefined;
}

/** How long a password check lets the account be deleted (ACC 4.3). */
const REAUTH_MAX_AGE_S = 300;

type Reply = { status: number; body?: unknown };

const json = (status: number, body?: unknown): Reply => ({ status, body });

const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** Supabase's error shape; auth-js reads `code` when the API version header is there. */
const authError = (status: number, code: string, msg: string) => json(status, { code, error_code: code, msg });

/** Fake Turnstile: every check passes at once with the same token. */
const TURNSTILE_SCRIPT = `
window.turnstile = (() => {
  let next = 0;
  const widgets = new Map();
  return {
    render(container, options) { const id = 'w' + ++next; widgets.set(id, options); return id; },
    execute(id) { const options = widgets.get(id); Promise.resolve().then(() => options && options.callback(${JSON.stringify(CAPTCHA_TOKEN)})); },
    reset() {},
    remove(id) { widgets.delete(id); },
  };
})();
`;

export class FakeWorld {
  readonly users = new Map<string, FakeUser>();
  private readonly accessTokens = new Map<string, string>();
  private readonly refreshTokens = new Map<string, string>();
  private counter = 0;

  /** Every backend call, in order. */
  readonly backendCalls: Call[] = [];
  /** Every Supabase Auth call, in order. */
  readonly authCalls: Call[] = [];
  /** Every Supabase logout, in order. */
  readonly logouts: Logout[] = [];
  /** The contact messages sent (PROF 4.2). */
  readonly contactMessages: Record<string, unknown>[] = [];
  /** When each access token's session checked the password (the amr claim), in seconds. */
  private readonly passwordChecks = new Map<string, number>();
  /** Which of the two email-change codes each user has confirmed (ACC 2.3). */
  private readonly emailCodes = new Map<string, Set<'current' | 'new'>>();
  /** Access tokens raised with an authenticator code (aal2, ADM 2.2). */
  private readonly mfaTokens = new Set<string>();
  /** What the admins did, oldest first (ADM 4.2's log). */
  readonly adminActions: FakeAdminAction[] = [];
  /** Calls no fake knows: a test fails when there are any. */
  readonly unexpected: string[] = [];
  /** Requests to other hosts (fonts and the like), refused. */
  readonly blocked: string[] = [];

  /** Supabase refuses this many CAPTCHA tokens before accepting one. */
  captchaRejections = 0;
  /** REG 4.6 answers 500 this many times before it works. */
  registrationFailures = 0;
  /** PROF 4.2 answers 503 this many times before it works. */
  contactFailures = 0;
  /** KIDS 4.2 and 4.4 answer 500 this many times before they work. */
  childSaveFailures = 0;

  // ---- seeding --------------------------------------------------------

  private nextId(prefix: string) {
    this.counter += 1;
    return `${prefix}-${String(this.counter).padStart(4, '0')}`;
  }

  private addUser(fields: Partial<FakeUser>): FakeUser {
    const user: FakeUser = {
      id: this.nextId('user'),
      email: null,
      pendingEmail: null,
      password: null,
      isAnonymous: false,
      registered: false,
      children: [],
      stories: [],
      heldStory: null,
      staff: false,
      blockedUntil: null,
      factors: [],
      ...fields,
    };
    this.users.set(user.id, user);
    return user;
  }

  /** A registered parent with an email and a password. */
  addParent(email: string, password: string, fields: Partial<FakeUser> = {}): FakeUser {
    return this.addUser({ email, password, registered: true, ...fields });
  }

  /** A staff account (ADM-LCK2): no family until it registers one, and an authenticator app once set up. */
  addStaff(email: string, password: string, { withAuthenticator = false } = {}): FakeUser {
    return this.addUser({
      email,
      password,
      staff: true,
      factors: withAuthenticator ? [{ id: this.nextId('factor'), status: 'verified' }] : [],
    });
  }

  /** An anonymous guest (REG-LCK3), optionally holding a story it made. */
  addGuest(fields: Partial<FakeUser> = {}): FakeUser {
    return this.addUser({ isAnonymous: true, ...fields });
  }

  /** A saved story, on the general shelf unless `created_for` says otherwise. */
  story(title: string, fields: Partial<FakeStory> = {}): FakeStory {
    return {
      story_id: this.nextId('story'),
      title,
      created_for: null,
      created_at: '2026-12-01T18:00:00Z',
      cover_image_url: null,
      status: 'approved',
      read_count: 0,
      last_read_at: null,
      is_favorite: false,
      labels: [],
      chapters: [{ chapter_num: 1, chapter_name: 'ההתחלה', text: 'היה היה פעם סיפור קצר.' }],
      ...fields,
    };
  }

  /** A story under ready to read (LIB 2.1), or a guest's story. */
  ready(title: string, fields: Partial<FakeStory> = {}): FakeStory {
    return this.story(title, { status: 'pending', ...fields });
  }

  /** A child as KIDS 4.1 lists it. */
  child(nickname: string, avatar_id = 'lion'): Record<string, unknown> {
    return {
      child_user_id: this.nextId('child'),
      child_nickname: nickname,
      birth_year: 2020,
      gender: null,
      avatar_id,
      interests: [],
    };
  }

  /** A session as Supabase returns it and supabase-js stores it. */
  sessionFor(user: FakeUser, { password = false, mfa = false } = {}): Session {
    const now = Math.floor(Date.now() / 1000);
    const amr = [
      ...(mfa ? [{ method: 'totp', timestamp: now }] : []),
      { method: password ? 'password' : 'token_refresh', timestamp: now },
    ];
    const access = [
      base64url({ alg: 'HS256', typ: 'JWT' }),
      base64url({
        sub: user.id,
        aud: 'authenticated',
        role: 'authenticated',
        email: user.email ?? '',
        is_anonymous: user.isAnonymous,
        app_metadata: this.appMetadata(user),
        aal: mfa ? 'aal2' : 'aal1',
        amr,
        session_id: this.nextId('session'),
        iat: now,
        exp: now + 3600,
      }),
      // supabase-js checks each part is base64url, as in a real token.
      Buffer.from('e2e-signature').toString('base64url'),
    ].join('.');
    const refresh = this.nextId('refresh');
    if (password) this.passwordChecks.set(access, now);
    if (mfa) this.mfaTokens.add(access);
    this.accessTokens.set(access, user.id);
    this.refreshTokens.set(refresh, user.id);
    return {
      access_token: access,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: now + 3600,
      refresh_token: refresh,
      user: this.userJson(user),
    };
  }

  private appMetadata(user: FakeUser) {
    return { provider: user.isAnonymous ? 'anonymous' : 'email', ...(user.staff ? { role: 'admin' } : {}) };
  }

  private isBlocked(user: FakeUser) {
    return user.blockedUntil !== null && Date.parse(user.blockedUntil) > Date.now();
  }

  /** Removes an account and every token it holds (ACC 4.3, ADM 4.5). */
  private removeUser(user: FakeUser) {
    this.users.delete(user.id);
    for (const [access, id] of this.accessTokens) if (id === user.id) this.accessTokens.delete(access);
    for (const [refresh, id] of this.refreshTokens) if (id === user.id) this.refreshTokens.delete(refresh);
  }

  private userJson(user: FakeUser) {
    return {
      id: user.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email ?? '',
      ...(user.pendingEmail ? { new_email: user.pendingEmail } : {}),
      phone: '',
      is_anonymous: user.isAnonymous,
      app_metadata: this.appMetadata(user),
      user_metadata: {},
      factors: user.factors.map((factor) => ({
        id: factor.id,
        factor_type: 'totp',
        status: factor.status,
        friendly_name: 'Tzipur admin',
        created_at: '2026-12-01T18:00:00Z',
        updated_at: '2026-12-01T18:00:00Z',
      })),
      identities: [],
      created_at: '2026-12-01T18:00:00Z',
      updated_at: '2026-12-01T18:00:00Z',
    };
  }

  /**
   * Puts a session on the device before the app first loads, as if the user
   * had signed in earlier. Later loads keep whatever the app stored since.
   */
  async seedSession(context: BrowserContext, user: FakeUser): Promise<Session> {
    const session = this.sessionFor(user);
    await context.addInitScript(
      ([origin, key, value]) => {
        // Init scripts also run in a new tab's blank page, which has no storage.
        // The marker is a cookie, which the app never clears, so a logout
        // (which wipes local storage) doesn't bring the session back on reload.
        if (window.location.origin !== origin || document.cookie.includes('e2e_seeded=1')) return;
        document.cookie = 'e2e_seeded=1; path=/';
        window.localStorage.setItem(key, value);
      },
      [APP_ORIGIN, SESSION_KEY, JSON.stringify(session)] as const,
    );
    return session;
  }

  /** The welcome slides were seen on this device (SIGN 2.1). */
  async skipSlides(context: BrowserContext) {
    await context.addInitScript((origin) => {
      if (window.location.origin === origin) window.localStorage.setItem('has_seen_onboarding', 'true');
    }, APP_ORIGIN);
  }

  findByEmail(email: string) {
    return [...this.users.values()].find((user) => user.email === email);
  }

  callsTo(path: string, method = 'POST') {
    return this.backendCalls.filter((call) => call.path === path && call.method === method);
  }

  authCallsTo(path: string) {
    return this.authCalls.filter((call) => call.path === path);
  }

  // ---- wiring ---------------------------------------------------------

  async attach(context: BrowserContext) {
    // Registered first, so it runs last: the app's own files load, every other host is refused.
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith(APP_ORIGIN)) return route.continue();
      this.blocked.push(url);
      return route.abort('blockedbyclient');
    });
    await context.route('https://challenges.cloudflare.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: TURNSTILE_SCRIPT }),
    );
    await context.route(`${SUPABASE_URL}/**`, (route) => this.answer(route, 'auth'));
    await context.route(`${API_URL}/**`, (route) => this.answer(route, 'backend'));
  }

  private async answer(route: Route, side: 'auth' | 'backend') {
    const request = route.request();
    const cors = corsHeaders(request);
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

    const url = new URL(request.url());
    const call: Call = { method: request.method(), path: url.pathname, body: parseBody(request) };
    let reply: Reply | null;
    if (side === 'auth') {
      this.authCalls.push(call);
      reply = this.auth(call, url, bearer(request));
    } else {
      this.backendCalls.push(call);
      reply = this.backend(call, url, bearer(request));
    }
    if (!reply) {
      this.unexpected.push(`${call.method} ${url.pathname}${url.search}`);
      reply = json(404, { detail: 'Not Found' });
    }
    return route.fulfill({
      status: reply.status,
      headers: { ...cors, 'x-supabase-api-version': '2024-01-01' },
      contentType: 'application/json',
      body: reply.body === undefined ? '' : JSON.stringify(reply.body),
    });
  }

  private userOf(token: string | null) {
    const id = token ? this.accessTokens.get(token) : undefined;
    return id ? this.users.get(id) : undefined;
  }

  /** Supabase checks the CAPTCHA token on sign-up, sign-in and recovery. */
  private captchaRefused(body: unknown) {
    const token = (body as { gotrue_meta_security?: { captcha_token?: string } } | null)?.gotrue_meta_security
      ?.captcha_token;
    if (this.captchaRejections > 0) {
      this.captchaRejections -= 1;
      return true;
    }
    return token !== CAPTCHA_TOKEN;
  }

  // ---- Supabase Auth --------------------------------------------------

  private auth({ method, path, body }: Call, url: URL, token: string | null): Reply | null {
    const route = `${method} ${path.replace(/^\/auth\/v1/, '')}`;
    const data = (body ?? {}) as Record<string, string | undefined>;
    const factorRoute = /^(POST|DELETE) \/factors(?:\/([^/]+)(\/challenge|\/verify)?)?$/.exec(route);
    if (factorRoute) return this.factorCall(factorRoute[1], factorRoute[2], factorRoute[3] ?? '', data, token);

    switch (route) {
      case 'POST /signup': {
        if (this.captchaRefused(body)) return authError(400, 'captcha_failed', 'captcha protection: request disallowed');
        return json(200, this.sessionFor(this.addGuest()));
      }

      case 'PUT /user': {
        const user = this.userOf(token);
        if (!user) return authError(401, 'bad_jwt', 'invalid JWT');
        if (data.email !== undefined) {
          const owner = this.findByEmail(data.email);
          if (owner && owner !== user) return authError(422, 'email_exists', 'Email address already registered');
          user.pendingEmail = data.email;
          // A new request replaces the codes of an earlier one (ACC 4.1).
          this.emailCodes.delete(user.id);
        }
        if (data.password !== undefined) {
          if (data.current_password !== undefined && data.current_password !== user.password) {
            return authError(400, 'current_password_invalid', 'Current password is invalid');
          }
          if (data.password === user.password) {
            return authError(422, 'same_password', 'New password should be different from the old password.');
          }
          user.password = data.password;
        }
        return json(200, this.userJson(user));
      }

      case 'POST /verify': {
        if (data.type === 'email_change') {
          const user = [...this.users.values()].find(
            (u) => u.pendingEmail !== null && (u.pendingEmail === data.email || u.email === data.email),
          );
          if (!user || data.token !== SIGNUP_CODE) return authError(403, 'otp_expired', 'Token has expired or is invalid');
          if (user.email) {
            // Secure email change: both addresses confirm, in either order (ACC 4.2).
            const confirmed = this.emailCodes.get(user.id) ?? new Set();
            confirmed.add(data.email === user.pendingEmail ? 'new' : 'current');
            this.emailCodes.set(user.id, confirmed);
            if (confirmed.size < 2) {
              return json(200, {
                msg: 'Confirmation link accepted. Please proceed to confirm link sent to the other email',
                code: '200',
              });
            }
            this.emailCodes.delete(user.id);
          }
          user.email = user.pendingEmail;
          user.pendingEmail = null;
          user.isAnonymous = false;
          return json(200, this.sessionFor(user));
        }
        if (data.type === 'recovery') {
          const user = data.email ? this.findByEmail(data.email) : undefined;
          if (!user || data.token !== RECOVERY_CODE) return authError(403, 'otp_expired', 'Token has expired or is invalid');
          return json(200, this.sessionFor(user));
        }
        return null;
      }

      case 'POST /resend':
        return json(200, {});

      case 'POST /recover':
        if (this.captchaRefused(body)) return authError(400, 'captcha_failed', 'captcha protection: request disallowed');
        return json(200, {});

      case 'POST /token': {
        const grant = url.searchParams.get('grant_type');
        if (grant === 'password') {
          if (this.captchaRefused(body)) return authError(400, 'captcha_failed', 'captcha protection: request disallowed');
          const user = data.email ? this.findByEmail(data.email) : undefined;
          if (!user || !user.password || user.password !== data.password) {
            return authError(400, 'invalid_credentials', 'Invalid login credentials');
          }
          if (this.isBlocked(user)) return authError(400, 'user_banned', 'User is banned');
          return json(200, this.sessionFor(user, { password: true }));
        }
        if (grant === 'refresh_token') {
          const id = data.refresh_token ? this.refreshTokens.get(data.refresh_token) : undefined;
          const user = id ? this.users.get(id) : undefined;
          if (!user) return authError(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
          if (this.isBlocked(user)) return authError(400, 'user_banned', 'User is banned');
          return json(200, this.sessionFor(user));
        }
        return null;
      }

      case 'GET /user': {
        const user = this.userOf(token);
        return user ? json(200, this.userJson(user)) : authError(401, 'bad_jwt', 'invalid JWT');
      }

      case 'POST /logout': {
        const scope = url.searchParams.get('scope') ?? 'global';
        const user = this.userOf(token);
        this.logouts.push({ scope, userId: user?.id });
        if (token && scope !== 'others') this.accessTokens.delete(token);
        return json(204);
      }

      default:
        return null;
    }
  }

  /** Supabase MFA (ADM 2.3): set up, remove, challenge and verify an authenticator app. */
  private factorCall(
    method: string,
    factorId: string | undefined,
    action: string,
    data: Record<string, string | undefined>,
    token: string | null,
  ): Reply | null {
    const user = this.userOf(token);
    if (!user) return authError(401, 'bad_jwt', 'invalid JWT');
    if (method === 'POST' && factorId === undefined) {
      const factor = { id: this.nextId('factor'), status: 'unverified' as const };
      user.factors.push(factor);
      return json(200, {
        id: factor.id,
        type: 'totp',
        friendly_name: data.friendly_name,
        totp: {
          qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"/>',
          secret: MFA_SECRET,
          uri: `otpauth://totp/Tzipur:${user.email}?secret=${MFA_SECRET}`,
        },
      });
    }
    const factor = user.factors.find((each) => each.id === factorId);
    if (!factor) return authError(404, 'mfa_factor_not_found', 'Factor not found');
    if (method === 'DELETE' && action === '') {
      user.factors = user.factors.filter((each) => each !== factor);
      return json(200, { id: factor.id });
    }
    if (method === 'POST' && action === '/challenge') {
      return json(200, { id: this.nextId('challenge'), type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 });
    }
    if (method === 'POST' && action === '/verify') {
      if (data.code !== MFA_CODE) return authError(422, 'mfa_verification_failed', 'Invalid TOTP code entered');
      factor.status = 'verified';
      return json(200, this.sessionFor(user, { mfa: true }));
    }
    return null;
  }

  // ---- the admin API (ADM 4.1-4.5) --------------------------------------

  private adminCall({ method, body }: Call, url: URL, token: string | null, rest: string): Reply | null {
    const admin = this.userOf(token);
    if (!admin) return json(401, { detail: 'Not authenticated' });
    if (!admin.staff) return json(404, { detail: 'Not Found' });
    if (!token || !this.mfaTokens.has(token)) return json(401, { detail: 'mfa_required' });
    // A staff account with a family is listed too (ADM-LCK2); it can't be blocked or deleted.
    const parents = [...this.users.values()].filter((user) => user.registered);

    if (method === 'GET' && rest === '') {
      const status = url.searchParams.get('status') ?? 'all';
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const rows = parents
        .filter((user) => status === 'all' || (status === 'blocked') === this.isBlocked(user))
        .filter((user) => !q || (user.email ?? '').includes(q) || user.id === q)
        .map((user) => ({
          user_id: user.id,
          email: user.email,
          created_at: '2026-12-01T18:00:00Z',
          last_active_at: null,
          saved_stories: user.stories.filter((story) => story.status === 'approved').length,
          blocked_until: this.isBlocked(user) ? user.blockedUntil : null,
        }));
      return json(200, { total: rows.length, page: 1, page_size: 25, users: rows });
    }

    const match = /^\/([^/]+)(\/block|\/unblock|\/delete)?$/.exec(rest);
    const user = match ? parents.find((each) => each.id === decodeURIComponent(match[1])) : undefined;
    if (!match) return null;
    if (!user) return json(404, { detail: 'not_found' });
    const log = (action: FakeAdminAction['action'], detail: FakeAdminAction['detail'] = null) =>
      this.adminActions.push({ at: new Date().toISOString(), admin_email: admin.email, action, detail, target: user.id });
    const data = (body ?? {}) as Record<string, unknown>;

    switch (`${method} ${match[2] ?? ''}`) {
      case 'GET ':
        return json(200, {
          user_id: user.id,
          email: user.email,
          created_at: '2026-12-01T18:00:00Z',
          last_active_at: null,
          blocked_until: this.isBlocked(user) ? user.blockedUntil : null,
          counts: {
            active_children: user.children.length,
            stories_created: user.stories.length,
            stories_saved: user.stories.filter((story) => story.status === 'approved').length,
            safety_blocks_90d: 0,
          },
          actions: this.adminActions
            .filter((row) => row.target === user.id)
            .reverse()
            .map(({ target: _target, ...row }) => row),
        });

      case 'POST /block': {
        const hours = BLOCK_HOURS[String(data.duration)];
        if (!hours) return json(422, { detail: 'duration' });
        user.blockedUntil = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
        log('block', { duration: String(data.duration) });
        return json(200, { blocked_until: user.blockedUntil });
      }

      case 'POST /unblock':
        if (this.isBlocked(user)) log('unblock');
        user.blockedUntil = null;
        return json(200, { blocked_until: null });

      case 'POST /delete': {
        const typed = String(data.confirm_email ?? '').trim().toLowerCase();
        if (typed !== (user.email ?? '').toLowerCase()) return json(422, { detail: 'email_mismatch' });
        log('delete');
        this.removeUser(user);
        return json(200, { status: 'deleted' });
      }

      default:
        return null;
    }
  }

  // ---- backend ----------------------------------------------------------

  private backend({ method, path, body }: Call, url: URL, token: string | null): Reply | null {
    const route = `${method} ${path}`;
    if (route === 'GET /health') return json(200, { status: 'ok' });
    if (route === 'POST /users/me/events') return json(202, { status: 'accepted' });
    if (route === 'GET /story-options') return json(200, STORY_OPTIONS);
    if (route === 'POST /contact') return this.contact(body, token);
    if (path === '/admin/users' || path.startsWith('/admin/users/')) {
      return this.adminCall({ method, path, body }, url, token, path.slice('/admin/users'.length));
    }
    const storyRoute = STORY_ROUTE.exec(path);
    const childRoute = CHILD_ROUTE.exec(path);
    if (!SIGNED_IN_ROUTES.has(route) && !storyRoute && !childRoute) return null;

    const user = this.userOf(token);
    if (!user) return json(401, { detail: 'Not authenticated' });
    // A blocked parent's token that is still valid (SEC-12, SEC-44). A staff token passes:
    // a staff account may also have a family (ADM-LCK2).
    if (this.isBlocked(user)) return json(403, { detail: 'forbidden' });
    const data = (body ?? {}) as Record<string, unknown>;
    if (storyRoute) return this.storyCall(user, method, storyRoute[1], storyRoute[2] ?? '', body);
    if (childRoute) return this.childCall(user, method, childRoute[1], url, data);

    switch (route) {
      case 'GET /users/me':
        return user.registered
          ? json(200, { user_id: user.id, is_registered: true, type: 'parent' })
          : json(404, { detail: 'Not registered' });

      case 'POST /users/me/registration': {
        if (this.registrationFailures > 0) {
          this.registrationFailures -= 1;
          return json(500, { detail: 'Internal Server Error' });
        }
        if (!user.email) return json(403, { detail: 'Email not confirmed' });
        if (!user.password) return json(409, { detail: 'password_required' });
        if (data.terms_version !== TERMS_VERSION) return json(400, { detail: 'terms_version' });
        user.registered = true;
        return json(200, { user_id: user.id, is_registered: true, saved_story_id: null });
      }

      case 'POST /users/me/registration/existing-account':
        return json(202, { status: 'accepted' });

      case 'GET /users/me/children':
        return json(200, { children: user.children });

      case 'POST /users/me/children': {
        if (!user.registered) return json(403, { detail: 'Not registered' });
        if (this.childSaveFailures > 0) {
          this.childSaveFailures -= 1;
          return json(500, { detail: 'Internal Server Error' });
        }
        const added = ((data.children as Record<string, unknown>[]) ?? []).map((child) => ({
          ...child,
          child_user_id: this.nextId('child'),
        }));
        user.children.push(...added);
        return json(201, { children: added });
      }

      case 'POST /users/me/guest-story': {
        if (!user.registered) return json(409, { detail: 'Not registered' });
        const guest = this.userOf(typeof data.guest_token === 'string' ? data.guest_token : null);
        const story = guest?.isAnonymous ? guest.heldStory : null;
        if (!guest || !story) return json(200, { moved_story_id: null });
        guest.heldStory = null;
        // REG 2.4 / SIGN: saved, on the general shelf.
        user.stories.push({ ...story, status: 'approved', created_for: null });
        return json(200, { moved_story_id: story.story_id });
      }

      case 'DELETE /users/me': {
        if (user.staff) return json(403, { detail: 'protected_account' });
        if (!user.registered) return json(403, { detail: 'forbidden' });
        const checkedAt = token ? this.passwordChecks.get(token) : undefined;
        if (checkedAt === undefined || Date.now() / 1000 - checkedAt > REAUTH_MAX_AGE_S) {
          return json(403, { detail: 'reauthentication_required' });
        }
        this.removeUser(user);
        return json(200, { status: 'deleted' });
      }

      case 'GET /users/me/stories': {
        const newest = [...user.stories].sort((a, b) => b.created_at.localeCompare(a.created_at));
        const expires_at = new Date(Date.now() + READY_DAYS_LEFT * DAY_MS - 60_000).toISOString();
        return json(200, {
          stories: newest.filter((story) => story.status === 'approved').map(summary),
          ready: newest
            .filter((story) => story.status === 'pending')
            .map((story) => ({ ...summary(story), expires_at, edits_left: null })),
        });
      }

      default:
        return null;
    }
  }

  /** KIDS 4.2 and 4.3: change or remove one child. */
  private childCall(user: FakeUser, method: string, childId: string, url: URL, data: Record<string, unknown>): Reply | null {
    if (!user.registered) return json(403, { detail: 'forbidden' });
    const child = user.children.find((each) => each.child_user_id === childId);
    if (method === 'PUT') {
      if (!child) return json(404, { detail: 'child not found' });
      if (this.childSaveFailures > 0) {
        this.childSaveFailures -= 1;
        return json(500, { detail: 'Internal Server Error' });
      }
      const nickname = String(data.child_nickname ?? '');
      const taken = user.children.some((each) => each !== child && each.child_nickname === nickname);
      if (taken) return json(409, { detail: 'A child with this name already exists' });
      Object.assign(child, data);
      return json(200, child);
    }
    if (method === 'DELETE') {
      const stories = url.searchParams.get('stories');
      if (stories !== 'move' && stories !== 'delete') return json(422, { detail: 'stories' });
      if (!child) return json(404, { detail: 'child not found' });
      user.children = user.children.filter((each) => each !== child);
      user.stories = stories === 'delete'
        ? user.stories.filter((story) => story.created_for !== childId)
        : user.stories.map((story) => (story.created_for === childId ? { ...story, created_for: null } : story));
      return json(204);
    }
    return null;
  }

  /** PROF 4.2: open to visitors; anyone not registered passes the CAPTCHA. */
  private contact(body: unknown, token: string | null): Reply {
    const user = token ? this.userOf(token) : undefined;
    if (token && !user) return json(401, { detail: 'Not authenticated' });
    const data = (body ?? {}) as Record<string, unknown>;
    if (!user?.registered && data.captcha_token !== CAPTCHA_TOKEN) return json(400, { detail: 'captcha_failed' });
    if (this.contactFailures > 0) {
      this.contactFailures -= 1;
      return json(503, { detail: 'contact_unavailable' });
    }
    this.contactMessages.push({ ...data, from: user?.registered ? user.email : null });
    return json(204);
  }

  /** LIB 4.2–4.6 on one story: read it, save it, change it, duplicate or delete it, count a read. */
  private storyCall(user: FakeUser, method: string, storyId: string, action: string, body: unknown): Reply | null {
    const story = user.stories.find((each) => each.story_id === storyId)
      ?? (user.heldStory?.story_id === storyId ? user.heldStory : undefined);
    if (!story) return json(404, { detail: 'Story not found' });
    const isChild = (id: unknown) => user.children.some((child) => child.child_user_id === id);
    const route = `${method} ${action}`;

    switch (route) {
      case 'GET ':
        return json(200, {
          ...summary(story),
          id: story.story_id,
          status: story.status,
          chapters: story.chapters,
          coaching_tip: null,
          edits_left: null,
          expires_at: null,
        });

      case 'POST /reads':
        story.read_count += 1;
        story.last_read_at = new Date().toISOString();
        return json(200, { read_count: story.read_count });

      case 'POST /save': {
        if (!user.registered) return json(403, { detail: 'Not registered' });
        if (story.status === 'pending') {
          const chosen = body !== null && typeof body === 'object' && 'created_for' in body;
          const createdFor = chosen ? (body as { created_for: unknown }).created_for : story.created_for;
          if (chosen && createdFor !== null && !isChild(createdFor)) return json(403, { detail: 'Not a child of the family' });
          story.created_for = isChild(createdFor) ? (createdFor as string) : null;
          story.status = 'approved';
        }
        return json(200, { message: 'saved', story_id: story.story_id, created_for: story.created_for });
      }

      case 'PATCH ': {
        if (!user.registered) return json(403, { detail: 'Not registered' });
        if (story.status !== 'approved') return json(409, { detail: 'not saved' });
        const changes = (body ?? {}) as { created_for?: unknown; is_favorite?: unknown; labels?: unknown };
        if ('created_for' in changes) {
          const createdFor = changes.created_for ?? null;
          if (createdFor !== null && !isChild(createdFor)) return json(403, { detail: 'Not a child of the family' });
          story.created_for = createdFor as string | null;
        }
        if (typeof changes.is_favorite === 'boolean') story.is_favorite = changes.is_favorite;
        if (Array.isArray(changes.labels)) story.labels = changes.labels as string[];
        return json(200, summary(story));
      }

      case 'POST /duplicate': {
        if (!user.registered) return json(403, { detail: 'Not registered' });
        if (story.status !== 'approved') return json(409, { detail: 'not saved' });
        const createdFor = (body as { created_for?: unknown } | null)?.created_for ?? null;
        if (createdFor !== null && !isChild(createdFor)) return json(403, { detail: 'Not a child of the family' });
        const copy: FakeStory = {
          ...story,
          story_id: this.nextId('story'),
          created_for: createdFor as string | null,
          created_at: new Date().toISOString(),
          read_count: 0,
          last_read_at: null,
          is_favorite: false,
          labels: [...story.labels],
        };
        user.stories.push(copy);
        return json(201, summary(copy));
      }

      case 'DELETE ':
        user.stories = user.stories.filter((each) => each.story_id !== story.story_id);
        return json(204);

      default:
        return null;
    }
  }
}

/** A story as LIB 4.1 lists it. */
function summary(story: FakeStory) {
  return {
    story_id: story.story_id,
    title: story.title,
    created_for: story.created_for,
    created_at: story.created_at,
    cover_image_url: story.cover_image_url,
    read_count: story.read_count,
    last_read_at: story.last_read_at,
    is_favorite: story.is_favorite,
    labels: story.labels,
  };
}

/** GEN 4.1: the backend's configured groups and lengths. */
const STORY_OPTIONS = {
  age_groups: [
    { id: '4-5', min_age: 4, max_age: 5, chapters: 5 },
    { id: '6-7', min_age: 6, max_age: 7, chapters: 7 },
    { id: '8-9', min_age: 8, max_age: 9, chapters: 10 },
  ],
  chapter_counts: [5, 7, 10],
  default_age_group: '6-7',
  guest: { age_group: '6-7', chapters: 5 },
};

/** /users/me/stories/{id}, and its /save, /reads and /duplicate. */
const STORY_ROUTE = /^\/users\/me\/stories\/([^/]+)(\/save|\/reads|\/duplicate)?$/;

/** /users/me/children/{id} (KIDS 4.2, 4.3). */
const CHILD_ROUTE = /^\/users\/me\/children\/([^/]+)$/;

/** The backend routes the fake answers for a signed-in caller. */
const SIGNED_IN_ROUTES = new Set([
  'GET /users/me',
  'POST /users/me/registration',
  'POST /users/me/registration/existing-account',
  'GET /users/me/children',
  'POST /users/me/children',
  'POST /users/me/guest-story',
  'GET /users/me/stories',
  'DELETE /users/me',
]);

function bearer(request: Request) {
  const header = request.headers()['authorization'];
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : null;
}

function parseBody(request: Request): unknown {
  const raw = request.postData();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function corsHeaders(request: Request): Record<string, string> {
  const headers = request.headers();
  return {
    'access-control-allow-origin': headers['origin'] ?? APP_ORIGIN,
    'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'access-control-allow-headers': headers['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': 'x-supabase-api-version',
  };
}
