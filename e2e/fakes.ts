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
}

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
  /** Calls no fake knows: a test fails when there are any. */
  readonly unexpected: string[] = [];
  /** Requests to other hosts (fonts and the like), refused. */
  readonly blocked: string[] = [];

  /** Supabase refuses this many CAPTCHA tokens before accepting one. */
  captchaRejections = 0;
  /** REG 4.6 answers 500 this many times before it works. */
  registrationFailures = 0;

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
      ...fields,
    };
    this.users.set(user.id, user);
    return user;
  }

  /** A registered parent with an email and a password. */
  addParent(email: string, password: string, fields: Partial<FakeUser> = {}): FakeUser {
    return this.addUser({ email, password, registered: true, ...fields });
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
  sessionFor(user: FakeUser): Session {
    const now = Math.floor(Date.now() / 1000);
    const access = [
      base64url({ alg: 'HS256', typ: 'JWT' }),
      base64url({
        sub: user.id,
        aud: 'authenticated',
        role: 'authenticated',
        email: user.email ?? '',
        is_anonymous: user.isAnonymous,
        session_id: this.nextId('session'),
        iat: now,
        exp: now + 3600,
      }),
      // supabase-js checks each part is base64url, as in a real token.
      Buffer.from('e2e-signature').toString('base64url'),
    ].join('.');
    const refresh = this.nextId('refresh');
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

  private userJson(user: FakeUser) {
    return {
      id: user.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email ?? '',
      ...(user.pendingEmail ? { new_email: user.pendingEmail } : {}),
      phone: '',
      is_anonymous: user.isAnonymous,
      app_metadata: { provider: user.isAnonymous ? 'anonymous' : 'email' },
      user_metadata: {},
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
        if (window.location.origin !== origin || window.localStorage.getItem('e2e_seeded')) return;
        window.localStorage.setItem('e2e_seeded', '1');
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
      reply = this.backend(call, bearer(request));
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
        }
        if (data.password !== undefined) {
          if (data.password === user.password) {
            return authError(422, 'same_password', 'New password should be different from the old password.');
          }
          user.password = data.password;
        }
        return json(200, this.userJson(user));
      }

      case 'POST /verify': {
        if (data.type === 'email_change') {
          const user = [...this.users.values()].find((u) => u.pendingEmail === data.email);
          if (!user || data.token !== SIGNUP_CODE) return authError(403, 'otp_expired', 'Token has expired or is invalid');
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
          return json(200, this.sessionFor(user));
        }
        if (grant === 'refresh_token') {
          const id = data.refresh_token ? this.refreshTokens.get(data.refresh_token) : undefined;
          const user = id ? this.users.get(id) : undefined;
          if (!user) return authError(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
          return json(200, this.sessionFor(user));
        }
        return null;
      }

      case 'GET /user': {
        const user = this.userOf(token);
        return user ? json(200, this.userJson(user)) : authError(401, 'bad_jwt', 'invalid JWT');
      }

      case 'POST /logout':
        return json(204);

      default:
        return null;
    }
  }

  // ---- backend ----------------------------------------------------------

  private backend({ method, path, body }: Call, token: string | null): Reply | null {
    const route = `${method} ${path}`;
    if (route === 'GET /health') return json(200, { status: 'ok' });
    if (route === 'POST /users/me/events') return json(202, { status: 'accepted' });
    const storyRoute = STORY_ROUTE.exec(path);
    if (!SIGNED_IN_ROUTES.has(route) && !storyRoute) return null;

    const user = this.userOf(token);
    if (!user) return json(401, { detail: 'Not authenticated' });
    const data = (body ?? {}) as Record<string, unknown>;
    if (storyRoute) return this.storyCall(user, method, storyRoute[1], storyRoute[2] ?? '', body);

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

  /** LIB 4.2–4.6 on one story: read it, save it, move it, count a read. */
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
        const createdFor = (body as { created_for?: unknown } | null)?.created_for ?? null;
        if (createdFor !== null && !isChild(createdFor)) return json(403, { detail: 'Not a child of the family' });
        story.created_for = createdFor as string | null;
        return json(200, summary(story));
      }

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
  };
}

/** /users/me/stories/{id}, and its /save and /reads. */
const STORY_ROUTE = /^\/users\/me\/stories\/([^/]+)(\/save|\/reads)?$/;

/** The backend routes the fake answers for a signed-in caller. */
const SIGNED_IN_ROUTES = new Set([
  'GET /users/me',
  'POST /users/me/registration',
  'POST /users/me/registration/existing-account',
  'GET /users/me/children',
  'POST /users/me/children',
  'POST /users/me/guest-story',
  'GET /users/me/stories',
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
