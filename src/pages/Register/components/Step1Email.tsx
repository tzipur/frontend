import { useRef, useState, type MouseEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/Button';
import TermsSheet from '../../../components/Legal/TermsSheet';
import { TERMS_VERSION } from '../../../api/registration';
import type { RegConsent } from '../../../lib/deviceStore';
import type { LegalSection } from '../../../lib/legal';
import type { RegistrationActions } from '../hooks/useRegistration';
import { useCooldown } from '../hooks/useCooldown';
import { useHeadingFocus } from '../hooks/useHeadingFocus';
import { errorKey } from '../lib/errors';
import { isValidEmail } from '../lib/validation';
import { fieldErrorClass, headingClass, inputClass, labelClass, linkClass, subtitleClass } from './styles';

interface Props {
  /** The address to start with, e.g. after "הכתובת שגויה?". */
  email: string;
  consent: RegConsent | null;
  /** Only the checkboxes: the email is verified but 4.6 has no consent to record (REG 2.3). */
  consentOnly: boolean;
  online: boolean;
  actions: Pick<RegistrationActions, 'sendCode' | 'confirmConsent' | 'report'>;
}

interface FieldErrors {
  email?: 'E10';
  terms?: 'E11';
}

/** Screen 03a: the email and the consent checkboxes. */
export default function Step1Email({ email: initialEmail, consent, consentOnly, online, actions }: Props) {
  const { t } = useTranslation();
  const heading = useHeadingFocus();
  const emailInput = useRef<HTMLInputElement>(null);
  const termsInput = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(initialEmail);
  const [terms, setTerms] = useState(consent !== null);
  const [marketing, setMarketing] = useState(consent?.marketing_opt_in ?? false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const { coolingDown, start: startCooldown } = useCooldown();
  // The Terms and privacy sheet (REG 3.1.1), and the link that opened it, to return focus to.
  const [sheet, setSheet] = useState<LegalSection | null>(null);
  const sheetOpener = useRef<HTMLAnchorElement | null>(null);

  const openSheet = (section: LegalSection) => (event: MouseEvent<HTMLAnchorElement>) => {
    // The link sits in the checkbox label: no navigation, and no toggling the checkbox.
    event.preventDefault();
    sheetOpener.current = event.currentTarget;
    setSheet(section);
  };

  const closeSheet = () => {
    setSheet(null);
    sheetOpener.current?.focus();
  };

  const showErrors = (next: FieldErrors) => {
    setErrors(next);
    if (next.email) emailInput.current?.focus();
    else if (next.terms) termsInput.current?.focus();
  };

  const submit = async () => {
    if (busy || coolingDown || !online) return;
    const invalid: FieldErrors = {};
    if (!consentOnly && !isValidEmail(email)) invalid.email = 'E10';
    if (!terms) invalid.terms = 'E11';
    if (invalid.email || invalid.terms) {
      showErrors(invalid);
      return;
    }
    setErrors({});
    const choice: RegConsent = { terms_version: TERMS_VERSION, marketing_opt_in: marketing };
    setBusy(true);
    const error = consentOnly ? await actions.confirmConsent(choice) : await actions.sendCode(email, choice);
    setBusy(false);
    if (!error) return;
    if (error === 'E10') showErrors({ email: error });
    else if (error === 'E11') showErrors({ terms: error });
    else {
      if (error === 'E03') startCooldown();
      actions.report(error, () => void submit());
    }
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex flex-col gap-1">
        <h1 ref={heading} tabIndex={-1} className={headingClass}>
          {t(consentOnly ? 'register.step1.consentTitle' : 'register.step1.title')}
        </h1>
        {!consentOnly && <p className={subtitleClass}>{t('register.step1.subtitle')}</p>}
      </div>

      {!consentOnly && (
        <div>
          <label htmlFor="reg-email" className={labelClass}>
            {t('register.step1.email')}
          </label>
          <input
            ref={emailInput}
            id="reg-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="off"
            spellCheck={false}
            dir="ltr"
            className={inputClass}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (errors.email) setErrors({ ...errors, email: undefined });
            }}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'reg-email-error' : undefined}
          />
          {errors.email && (
            <p id="reg-email-error" role="alert" className={fieldErrorClass}>
              {t(errorKey(errors.email))}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3">
        <div>
          <label className="flex min-h-12 cursor-pointer items-start gap-3 text-sm text-tzipur-brown">
            <input
              ref={termsInput}
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-tzipur-sky"
              checked={terms}
              onChange={(event) => {
                setTerms(event.target.checked);
                if (event.target.checked && errors.terms) setErrors({ ...errors, terms: undefined });
              }}
              aria-invalid={errors.terms ? true : undefined}
              aria-describedby={errors.terms ? 'reg-terms-error' : undefined}
            />
            <span>
              <Trans
                i18nKey="register.step1.terms"
                components={{
                  terms: <a href="/terms" className={linkClass} onClick={openSheet('terms')} />,
                  privacy: <a href="/privacy" className={linkClass} onClick={openSheet('privacy')} />,
                }}
              />
            </span>
          </label>
          {errors.terms && (
            <p id="reg-terms-error" role="alert" className={fieldErrorClass}>
              {t(errorKey(errors.terms))}
            </p>
          )}
        </div>
        <label className="flex min-h-12 cursor-pointer items-start gap-3 text-sm text-tzipur-brown">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0 accent-tzipur-sky"
            checked={marketing}
            onChange={(event) => setMarketing(event.target.checked)}
          />
          <span>{t('register.step1.marketing')}</span>
        </label>
      </div>

      <Button type="submit" fullWidth disabled={!online || busy || coolingDown} aria-busy={busy || undefined}>
        {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
        {t(consentOnly ? 'register.step1.consentSubmit' : 'register.step1.submit')}
      </Button>

      {!consentOnly && (
        <p className="text-center text-sm text-tzipur-brown">
          {t('register.step1.haveAccount')}{' '}
          <Link to="/login" className={linkClass}>
            {t('register.step1.login')}
          </Link>
        </p>
      )}

      {sheet && <TermsSheet section={sheet} onClose={closeSheet} />}
    </form>
  );
}
