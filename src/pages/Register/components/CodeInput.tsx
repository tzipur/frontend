import { useState, type Ref } from 'react';

export const CODE_LENGTH = 6;

interface Props {
  value: string;
  onChange: (digits: string) => void;
  /** Called once the sixth digit is in, typed or pasted. */
  onComplete: (digits: string) => void;
  label: string;
  inputRef?: Ref<HTMLInputElement>;
  disabled?: boolean;
  /** Read-only while the code is being checked. */
  verifying?: boolean;
  invalid?: boolean;
  describedBy?: string;
}

/**
 * Six boxes over one real input, so the phone keyboard, paste and the
 * one-time-code autofill all work. The boxes are drawn only; the input is
 * what screen readers and the keyboard use.
 */
export default function CodeInput({
  value,
  onChange,
  onComplete,
  label,
  inputRef,
  disabled,
  verifying,
  invalid,
  describedBy,
}: Props) {
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, CODE_LENGTH - 1);

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, CODE_LENGTH);
    if (digits === value) return;
    onChange(digits);
    if (digits.length === CODE_LENGTH) onComplete(digits);
  };

  return (
    <div className="relative" dir="ltr">
      <input
        ref={inputRef}
        className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0 disabled:cursor-not-allowed"
        aria-label={label}
        name="code"
        type="text"
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]*"
        dir="ltr"
        value={value}
        disabled={disabled}
        readOnly={verifying}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        aria-busy={verifying || undefined}
        onChange={(event) => handleChange(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      <div aria-hidden="true" className={`grid grid-cols-6 gap-2 ${disabled ? 'opacity-50' : ''}`}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <span
            key={i}
            data-testid="code-box"
            className={[
              'flex h-14 items-center justify-center rounded-2xl border-2 bg-tzipur-surface text-2xl font-bold text-tzipur-brown',
              invalid ? 'border-tzipur-error' : focused && i === active ? 'border-tzipur-sky' : 'border-tzipur-border',
            ].join(' ')}
          >
            {value[i] ?? ''}
          </span>
        ))}
      </div>
    </div>
  );
}
