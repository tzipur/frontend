import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOnline } from '../../hooks/useOnline';
import { useWakeServer } from '../../hooks/useWakeServer';
import { useTurnstile } from '../../lib/turnstile';
import { useRegistration } from './hooks/useRegistration';
import OfflineBanner from './components/OfflineBanner';
import ProgressSteps from './components/ProgressSteps';
import Step1Email from './components/Step1Email';
import Step2Code from './components/Step2Code';
import Step3Password from './components/Step3Password';
import Step4Children from './components/Step4Children';
import VersionDialog from './components/VersionDialog';

/** Registration, screens 03a–03d (REG 3.1). */
export default function RegisterPage() {
  const { t } = useTranslation();
  const online = useOnline();
  const { containerRef, getToken } = useTurnstile();
  const { status, step, consentOnly, email, consent, sentAt, step3Mode, versionDialog, actions } =
    useRegistration(getToken);
  // Steps 3 and 4 call the backend; waking it at each step keeps it up through a slow code email.
  useWakeServer(step);

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6 sm:py-6" dir="rtl">
      <div className="mx-auto flex w-full max-w-sm flex-col gap-5">
        {!online && <OfflineBanner />}
        {status === 'resuming' ? (
          <div role="status" className="flex justify-center py-16">
            <Loader2 className="h-10 w-10 animate-spin text-tzipur-sky" aria-hidden="true" />
            <span className="sr-only">{t('register.loading')}</span>
          </div>
        ) : (
          <>
            <ProgressSteps step={step} />
            {step === 1 && (
              <Step1Email
                key={consentOnly ? 'consent' : 'email'}
                email={email}
                consent={consent}
                consentOnly={consentOnly}
                online={online}
                actions={actions}
              />
            )}
            {step === 2 && <Step2Code email={email} sentAt={sentAt} online={online} actions={actions} />}
            {step === 3 && (
              <Step3Password key={step3Mode} email={email} mode={step3Mode} online={online} actions={actions} />
            )}
            {step === 4 && <Step4Children online={online} actions={actions} />}
          </>
        )}
        {/* Turnstile shows a challenge here only when Cloudflare asks for one. */}
        <div ref={containerRef} className="flex justify-center" />
      </div>
      {versionDialog && <VersionDialog />}
    </div>
  );
}
