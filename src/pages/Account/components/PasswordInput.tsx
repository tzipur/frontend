import { useState, type RefObject } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fieldErrorClass, inputClass, labelClass } from '../../Register/components/styles';

interface Props {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The message under the field, already translated. */
  error: string | null;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** The eye button that shows the text (12); 13a draws none. */
  showable?: boolean;
  /** The eye button's name, when the page has two (12): "הצגת הסיסמה" by default. */
  showLabel?: string;
}

/** The current password (ACC 12, 13a). */
export default function PasswordInput({ id, label, value, onChange, error, inputRef, showable = true, showLabel }: Props) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          name="current-password"
          type={visible ? 'text' : 'password'}
          autoComplete="current-password"
          autoCapitalize="off"
          spellCheck={false}
          dir="ltr"
          className={showable ? `${inputClass} pe-14` : inputClass}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {showable && (
          <button
            type="button"
            className="absolute inset-y-0 end-0 flex w-12 items-center justify-center text-tzipur-muted hover:text-tzipur-brown"
            aria-label={showLabel ?? t('register.step3.show')}
            aria-pressed={visible}
            onClick={() => setVisible((shown) => !shown)}
          >
            {visible ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
          </button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className={fieldErrorClass}>{error}</p>
      )}
    </div>
  );
}

/** For password managers: the account the password belongs to (ACC 12, 13a). */
export function HiddenUsername({ email }: { email: string }) {
  return (
    <input type="email" name="username" autoComplete="username" value={email} readOnly hidden aria-hidden="true" tabIndex={-1} />
  );
}
