import { useTranslation } from 'react-i18next';
import { usePasswordStrength } from '../hooks/usePasswordStrength';
import type { Score } from '../lib/passwordStrength';
import { hasForeignChars } from '../lib/validation';

const SEGMENTS = [0, 1, 2, 3];
const COLOR: Record<Score, string> = {
  0: 'bg-tzipur-error',
  1: 'bg-tzipur-error',
  2: 'bg-tzipur-warn',
  3: 'bg-tzipur-ok',
  4: 'bg-tzipur-ok',
};

interface Props {
  password: string;
  /** Words the password shouldn't be built from, such as the email. */
  userInputs: string[];
}

/**
 * The 03c strength bar: four segments and a word from zxcvbn's score. Shows
 * nothing while the checker loads, if it failed, or over E-32's characters.
 */
export default function PasswordMeter({ password, userInputs }: Props) {
  const { t } = useTranslation();
  const score = usePasswordStrength(hasForeignChars(password) ? '' : password, userInputs);

  return (
    // The live region stays mounted, so screen readers hear each new level.
    <div id="reg-password-strength" aria-live="polite">
      {score !== null && (
        <>
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {SEGMENTS.map((segment) => (
              <span
                key={segment}
                className={`h-1 flex-1 rounded-full ${segment < Math.max(score, 1) ? COLOR[score] : 'bg-tzipur-border'}`}
              />
            ))}
          </div>
          <p className="mt-1 text-xs text-tzipur-muted">
            {t('register.step3.strength', { level: t(`register.step3.levels.${score}`) })}
          </p>
        </>
      )}
    </div>
  );
}
