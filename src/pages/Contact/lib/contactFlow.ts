import { accountRequests, type ContactMessage } from '../../../api/account';
import { sendWithRefresh } from '../../../lib/apiCall';
import { CaptchaError } from '../../../lib/turnstile';
import type { AnyErrorId } from '../../Register/lib/errors';
import { reportError } from '../../Register/lib/errors';
import { version } from '../../../../package.json';

export type ContactError = Extract<AnyErrorId, 'E02' | 'E03' | 'E04' | 'E05' | 'E10' | 'PROF_E80' | 'PROF_E81'>;
export type ContactOutcome = { ok: true } | { ok: false; error: ContactError };

/** The address shown under the form (PROF-TBD2). */
export const SUPPORT_EMAIL: string = import.meta.env.VITE_SUPPORT_EMAIL || 'support@tzipur.app';

/** package.json's version, at most 20 letters, digits, dots and hyphens (PROF 4.2). */
export const APP_VERSION: string | null = /^[\w.-]{1,20}$/.test(version) ? version : null;

/** The installed app on Android or iOS; anything else in a browser is "web" (PROF 4.2). */
export function platform(): ContactMessage['platform'] {
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!standalone) return 'web';
  const agent = navigator.userAgent;
  if (/android/i.test(agent)) return 'android';
  if (/iphone|ipad|ipod/i.test(agent)) return 'ios';
  return 'other';
}

/**
 * PROF 4.2: sends the form. Anyone without a registered session sends a
 * Turnstile token; a rejected token gets one fresh try, then E-04.
 */
export async function sendContact(
  message: Omit<ContactMessage, 'captcha_token'>,
  getToken: (() => Promise<string | undefined>) | null,
): Promise<ContactOutcome> {
  for (let tries = 0; ; tries++) {
    let captcha: string | null = null;
    if (getToken) {
      try {
        captcha = (await getToken()) ?? null;
      } catch (error) {
        if (error instanceof CaptchaError) return { ok: false, error: 'E04' };
        throw error;
      }
    }
    const sent = await sendWithRefresh(() => accountRequests.sendContact({ ...message, captcha_token: captcha }));
    if (sent.ok) return { ok: true };

    const { status, detail } = sent;
    if (status === 400 && detail === 'captcha_failed') {
      if (getToken && tries === 0) continue;
      return { ok: false, error: 'E04' };
    }
    if (status === 401) return { ok: false, error: 'E05' };
    if (status === 422 && detail === 'invalid_reply_email') return { ok: false, error: 'E10' };
    if (status === 429) return { ok: false, error: detail === 'contact_daily_limit' ? 'PROF_E81' : 'E03' };
    if (status === 400 || status === 403 || status === 422) {
      reportError('E02', status);
      return { ok: false, error: 'E02' };
    }
    reportError('PROF_E80', status);
    return { ok: false, error: 'PROF_E80' };
  }
}
