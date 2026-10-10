import 'react';

declare module 'react' {
  interface InputHTMLAttributes<T> {
    /** Tells password managers which passwords they may generate (Safari, 1Password). */
    passwordrules?: string;
  }
}
