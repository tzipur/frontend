import type { ReactElement } from 'react';
import { vi } from 'vitest';
import { AdminShellContext, type AdminShell } from '../pages/Admin/lib/shell';

/** An admin page inside a stand-in for AdminLayout's shell; `fail` records what the page reported. */
export function inShell(page: ReactElement, overrides: Partial<AdminShell> = {}) {
  const shell: AdminShell = { email: 'staff@example.com', canCall: true, fail: vi.fn(), ...overrides };
  return { shell, element: <AdminShellContext.Provider value={shell}>{page}</AdminShellContext.Provider> };
}
