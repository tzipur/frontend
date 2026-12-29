import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/Button';

interface HomePageActionsProps {
  onLogin: () => void;
  onRegister: () => void;
  onGuest: () => void;
}

/** Landing's actions (SIGN 3.2, mockup 01): register, log in, then a small guest link with its note. */
export default function HomePageActions({ onLogin, onRegister, onGuest }: HomePageActionsProps) {
  const { t } = useTranslation();
  const noteId = useId();

  return (
    <div className="w-full shrink-0 px-6 flex flex-col items-center z-10 mb-[clamp(0.5rem,2dvh,2rem)]">
      <div className="w-full max-w-sm space-y-[clamp(0.5rem,2dvh,1rem)]">
        <Button onClick={onRegister} variant="primary" fullWidth>
          {t('welcome.landing.register')}
        </Button>

        <Button onClick={onLogin} variant="secondary" fullWidth>
          {t('welcome.landing.login')}
        </Button>

        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={onGuest}
            aria-describedby={noteId}
            className="rounded-lg px-3 py-2 text-[clamp(0.95rem,2dvh,1.05rem)] font-bold text-tzipur-sky underline-offset-4 transition-colors hover:underline"
          >
            {t('welcome.landing.guest')}
          </button>
          <p id={noteId} className="text-center text-[clamp(0.8rem,1.8dvh,0.875rem)] leading-snug text-tzipur-muted">
            {t('welcome.landing.guestNote')}
          </p>
        </div>
      </div>
    </div>
  );
}
