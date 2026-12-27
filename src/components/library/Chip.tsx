import type { InputHTMLAttributes, ReactNode } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  type: 'radio' | 'checkbox';
  children: ReactNode;
}

/**
 * A chip that is a radio or a checkbox (LIB 19): a 28 px pill in a 48 px row
 * to tap, filled when chosen.
 */
export default function Chip({ type, children, checked, ...input }: Props) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center has-[:disabled]:cursor-default has-[:disabled]:opacity-50">
      <input type={type} className="peer sr-only" checked={checked} {...input} />
      <span
        className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[0.8rem] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-tzipur-sky ${
          checked ? 'bg-tzipur-sky/12 font-bold text-tzipur-sky-dark' : 'border-[1.5px] border-tzipur-border text-tzipur-brown'
        }`}
      >
        {children}
      </span>
    </label>
  );
}
