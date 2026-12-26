import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useOnline } from '../../hooks/useOnline';
import { useWakeServer } from '../../hooks/useWakeServer';
import { useTurnstile } from '../../lib/turnstile';
import OfflineBanner from '../Register/components/OfflineBanner';
import ProgressSteps from '../Register/components/ProgressSteps';
import Step2Code from '../Register/components/Step2Code';
import NewPasswordStep from './components/NewPasswordStep';
import RecoveryEmail from './components/RecoveryEmail';
import { useResetPassword } from './hooks/useResetPassword';

const STEPS = ['signin.reset.progress.email', 'signin.reset.progress.code', 'signin.reset.progress.password'];

/** Forgot password, screens 04a–04c (SIGN 3.6). Route /reset-password. */
export default function ResetPasswordPage() {
  const { isLoggedIn } = useAuth();
  // A signed-in parent changes the password from their account, not here (SIGN 3.6 access).
  const [signedInAtOpen] = useState(isLoggedIn);
  const online = useOnline();
  const { containerRef, getToken } = useTurnstile();
  const { step, email, sentAt, actions } = useResetPassword(getToken);
  // The new password signs the parent in, which ends with a backend call.
  useWakeServer(step);

  if (signedInAtOpen) return <Navigate to="/" replace />;

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6 sm:py-6" dir="rtl">
      <div className="mx-auto flex w-full max-w-sm flex-col gap-5">
        {!online && <OfflineBanner />}
        <ProgressSteps step={step} steps={STEPS} labelKey="signin.reset.progress.label" />
        {step === 1 && <RecoveryEmail email={email} online={online} actions={actions} />}
        {step === 2 && <Step2Code variant="recovery" email={email} sentAt={sentAt} online={online} actions={actions} />}
        {step === 3 && <NewPasswordStep email={email} online={online} actions={actions} />}
        {/* Turnstile shows a challenge here only when Cloudflare asks for one. */}
        <div ref={containerRef} className="flex justify-center" />
      </div>
    </div>
  );
}
