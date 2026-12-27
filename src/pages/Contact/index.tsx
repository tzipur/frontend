import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Copy, Loader2 } from 'lucide-react';
import { CONTACT_TOPICS, type ContactTopic } from '../../api/account';
import { Button } from '../../components/Button';
import LeaveDialog from '../../components/LeaveDialog';
import Page from '../../components/Page';
import { useAuth } from '../../hooks/useAuth';
import { useOnline } from '../../hooks/useOnline';
import { historyIndex } from '../../layouts/shell';
import { sessionLost } from '../../lib/apiCall';
import { useTurnstile } from '../../lib/turnstile';
import { useLeaveGuard } from '../../lib/unsavedChanges';
import OfflineBanner from '../Register/components/OfflineBanner';
import { fieldErrorClass, inputClass, labelClass } from '../Register/components/styles';
import { useCooldown } from '../Register/hooks/useCooldown';
import { errorKey } from '../Register/lib/errors';
import { notifyError, notifyInfo } from '../Register/lib/notify';
import { isValidEmail, normalizeEmail } from '../Register/lib/validation';
import { APP_VERSION, platform, sendContact, SUPPORT_EMAIL } from './lib/contactFlow';

export const MESSAGE_MAX = 2000;
/** The counter shows from here on (PROF 3.7). */
const COUNTER_FROM = 1800;
const EMAIL_MAX = 254;

/**
 * Contact us (13c, PROF 3.7). A registered parent can ask for a reply to the
 * session's address; anyone else may type one, and passes Turnstile. Open to
 * anyone, and never starts a session.
 */
export default function ContactPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const online = useOnline();
  const { isLoggedIn, session } = useAuth();
  const { containerRef, getToken } = useTurnstile('contact');
  const { coolingDown, start: startCooldown } = useCooldown();
  const accountEmail = isLoggedIn ? (session?.user.email ?? null) : null;

  const [topic, setTopic] = useState<ContactTopic | ''>('');
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState(true);
  const [replyEmail, setReplyEmail] = useState('');
  const [emailError, setEmailError] = useState(false);
  const [sending, setSending] = useState(false);
  const [dailyLimit, setDailyLimit] = useState(false);
  /** Where the answer goes; set once the message is sent. */
  const [sent, setSent] = useState<{ to: string | null } | null>(null);
  /** One id per message, the same in every retry (PROF 4.2). */
  const messageId = useRef(crypto.randomUUID());
  const emailInput = useRef<HTMLInputElement>(null);

  const blocker = useLeaveGuard(!sent && message.trim() !== '');
  const text = message.trim();
  const canSend = topic !== '' && text !== '' && !sending && !dailyLimit && !coolingDown && online;

  const checkEmail = () => {
    const typed = normalizeEmail(replyEmail);
    const bad = typed !== '' && (typed.length > EMAIL_MAX || !isValidEmail(typed));
    setEmailError(bad);
    return bad ? null : typed;
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!canSend) return;
    const typed = isLoggedIn ? null : checkEmail();
    if (!isLoggedIn && typed === null) {
      emailInput.current?.focus();
      return;
    }
    setSending(true);
    const outcome = await sendContact(
      {
        topic,
        message: text,
        reply: isLoggedIn && reply,
        reply_email: isLoggedIn || !typed ? null : typed,
        client_message_id: messageId.current,
        app_version: APP_VERSION,
        platform: platform(),
      },
      isLoggedIn ? null : getToken,
    );
    setSending(false);
    if (outcome.ok) {
      setSent({ to: isLoggedIn ? (reply ? accountEmail : null) : typed || null });
      return;
    }
    switch (outcome.error) {
      case 'E05':
        sessionLost();
        return;
      case 'E10':
        setEmailError(true);
        emailInput.current?.focus();
        return;
      case 'E03':
        startCooldown();
        notifyError('E03');
        return;
      case 'PROF_E81':
        setDailyLimit(true);
        notifyError('PROF_E81', { values: { email: SUPPORT_EMAIL } });
        return;
      case 'PROF_E80':
        notifyError('PROF_E80', { retry: () => void submit(), values: { email: SUPPORT_EMAIL } });
        return;
      default:
        notifyError(outcome.error);
    }
  };

  const copyAddress = () => {
    navigator.clipboard?.writeText(SUPPORT_EMAIL).then(
      () => notifyInfo('contact.copied'),
      () => {},
    );
  };

  const goBack = () => (historyIndex() > 0 ? navigate(-1) : navigate('/', { replace: true }));

  if (sent) {
    return (
      <Page title={t('contact.title')}>
        <div role="status" className="mt-6 flex flex-col items-center gap-2 rounded-3xl border border-tzipur-border bg-tzipur-surface p-6 text-center">
          <p className="text-lg font-bold text-tzipur-brown">{t('contact.sent.title')}</p>
          <p className="text-sm text-tzipur-brown/80">
            {sent.to ? (
              <>
                {t('contact.sent.replyTo')}
                <bdi dir="ltr">{sent.to}</bdi>
              </>
            ) : (
              t('contact.sent.noReply')
            )}
          </p>
        </div>
        <Button variant="secondary" fullWidth onClick={goBack}>{t('contact.sent.back')}</Button>
      </Page>
    );
  }

  return (
    <Page title={t('contact.title')}>
      {!online && <OfflineBanner />}
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div>
          <label htmlFor="contact-topic" className={labelClass}>{t('contact.topic')}</label>
          <select
            id="contact-topic"
            required
            value={topic}
            onChange={(event) => setTopic(event.target.value as ContactTopic)}
            className={inputClass}
          >
            <option value="" disabled>{t('contact.topicPlaceholder')}</option>
            {CONTACT_TOPICS.map((value) => (
              <option key={value} value={value}>{t(`contact.topics.${value}`)}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="contact-message" className={labelClass}>{t('contact.message')}</label>
          <textarea
            id="contact-message"
            required
            rows={5}
            maxLength={MESSAGE_MAX}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            aria-describedby={message.length >= COUNTER_FROM ? 'contact-counter' : undefined}
            className={`${inputClass} resize-none py-3`}
          />
          {message.length >= COUNTER_FROM && (
            <p id="contact-counter" className="mt-1 text-end text-xs text-tzipur-muted">
              {t('contact.counter', { count: message.length, max: MESSAGE_MAX })}
            </p>
          )}
        </div>

        {isLoggedIn ? (
          accountEmail && (
            <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-tzipur-brown">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-tzipur-sky"
                checked={reply}
                onChange={(event) => setReply(event.target.checked)}
              />
              <span className="min-w-0">
                {t('contact.replyToMe')}
                <bdi dir="ltr">{accountEmail}</bdi>
              </span>
            </label>
          )
        ) : (
          <div>
            <label htmlFor="contact-email" className={labelClass}>{t('contact.replyEmail')}</label>
            <input
              ref={emailInput}
              id="contact-email"
              type="email"
              autoComplete="email"
              dir="ltr"
              maxLength={EMAIL_MAX}
              value={replyEmail}
              onChange={(event) => {
                setReplyEmail(event.target.value);
                setEmailError(false);
              }}
              onBlur={() => replyEmail.trim() !== '' && checkEmail()}
              aria-invalid={emailError}
              aria-describedby={emailError ? 'contact-email-error' : undefined}
              className={`${inputClass} text-start`}
            />
            {emailError && (
              <p id="contact-email-error" className={fieldErrorClass}>{t(errorKey('E10'))}</p>
            )}
          </div>
        )}

        {!isLoggedIn && <div ref={containerRef} className="flex justify-center" />}

        <Button type="submit" fullWidth disabled={!canSend} aria-busy={sending}>
          {sending && <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />}
          {t('contact.send')}
        </Button>
      </form>

      <div className="border-t border-tzipur-border pt-4 text-center text-sm text-tzipur-muted">
        <p>{t('contact.direct')}</p>
        <p className="mt-1 flex items-center justify-center gap-1">
          <bdi dir="ltr" className="select-all font-bold text-tzipur-brown">{SUPPORT_EMAIL}</bdi>
          <button
            type="button"
            onClick={copyAddress}
            aria-label={t('contact.copy')}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-tzipur-sky hover:bg-tzipur-sand"
          >
            <Copy aria-hidden="true" className="h-4 w-4" />
          </button>
        </p>
      </div>
      <LeaveDialog blocker={blocker} />
    </Page>
  );
}
