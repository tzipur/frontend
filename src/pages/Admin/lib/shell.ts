import { createContext, useContext } from 'react';
import type { AdminFailure } from '../../../api/admin';

export interface FailureOptions {
  /** Shows a נסו שוב button that runs this, for the errors that offer one. */
  retry?: () => void;
}

export interface AdminShell {
  /** The signed-in staff account's email. */
  email: string;
  /** False while offline or for 60 seconds after a 429: the API buttons are off (ADM 3.5, REG E-03). */
  canCall: boolean;
  /** Shows a failed admin call as ADM 3.5 says: 37, Login, the not-found page or a toast. */
  fail: (failure: AdminFailure, options?: FailureOptions) => void;
}

export const AdminShellContext = createContext<AdminShell>({
  email: '',
  canCall: true,
  fail: () => {},
});

export const useAdminShell = () => useContext(AdminShellContext);
