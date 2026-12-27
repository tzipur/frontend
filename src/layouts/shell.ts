import { createContext, useContext } from 'react';

/**
 * What the app shell (RootLayout) offers its pages. With no provider, as in
 * unit tests of one page, both do nothing.
 */
export const TopBarTitleContext = createContext<(title: BarTitle | null) => void>(() => {});

/** The top bar's title, and a count after it such as "2/5" (KIDS 3.1). */
export interface BarTitle {
  text: string;
  count?: string;
}

/** Opens the logout dialog (10), from the menu or My account (PROF 2.4). */
export const OpenLogoutContext = createContext<() => void>(() => {});

export const useOpenLogout = () => useContext(OpenLogoutContext);

/** The router's place in the browser history: 0 on the tab's first page. */
export const historyIndex = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;
