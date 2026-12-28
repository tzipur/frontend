import { useState, type RefObject } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ErrorId } from '../lib/errors';
import { MIN_SCORE, passwordScore } from '../lib/passwordStrength';
import { passwordProblem } from '../lib/validation';
import PasswordMeter from './PasswordMeter';
import { fieldErrorClass, inputClass, labelClass } from './styles';

/** REG 3.1.3 for password managers. Symbols are listed, since their "special" class includes the space. */
export const PASSWORD_RULES =
  'minlength: 8; required: upper; required: lower; required: digit; ' +
  "required: [-!\"#$%&'()*+,./:;<=>?@[\\^_`{|}~]];";

/**
 * The password rules (E-30, E-32, E-33) and the strength meter (E-34) of
 * REG 3.1.3, before anything is sent. The meter is skipped when its checker
 * didn't load, so the rules alone decide.
 */
export async function checkNewPassword(
  password: string,
  userInputs: string[],
): Promise<Extract<ErrorId, 'E30' | 'E32' | 'E33' | 'E34'> | null> {
  const problem = passwordProblem(password);
  if (problem) return problem;
  const score = await passwordScore(password, userInputs);
  return score !== null && score < MIN_SCORE ? 'E34' : null;
}

interface Props {
  /** The input's id; the hint and the error get `${id}-hint` and `${id}-error`. */
  id: string;
  label: string;
  /** Fills the hidden username field, so password managers save the pair. */
  email: string;
  userInputs: string[];
  value: string;
  onChange: (value: string) => void;
  /** The message under the field, already translated. */
  error: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  /** The eye button's name, when the page has two (ACC 12): "הצגת הסיסמה" by default. */
  showLabel?: string;
}

/** A new password with show/hide, the strength meter and the rules hint (REG 3.1.3, SIGN 04c). */
export default function NewPasswordField({ id, label, email, userInputs, value, onChange, error, inputRef, showLabel }: Props) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const describedBy = [`${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');

  return (
    <div>
      <input
        type="text"
        name="username"
        autoComplete="username"
        value={email}
        readOnly
        hidden
        aria-hidden="true"
        tabIndex={-1}
      />
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          name="password"
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          passwordrules={PASSWORD_RULES}
          autoCapitalize="off"
          spellCheck={false}
          dir="ltr"
          className={`${inputClass} pe-14`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        <button
          type="button"
          className="absolute inset-y-0 end-0 flex w-12 items-center justify-center text-tzipur-muted hover:text-tzipur-brown"
          aria-label={showLabel ?? t('register.step3.show')}
          aria-pressed={visible}
          onClick={() => setVisible((shown) => !shown)}
        >
          {visible ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>
      <PasswordMeter password={value} userInputs={userInputs} />
      <p id={`${id}-hint`} className="mt-1 text-xs text-tzipur-muted">
        {t('register.step3.hint')}
      </p>
      {error && (
        <p id={`${id}-error`} role="alert" className={fieldErrorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
