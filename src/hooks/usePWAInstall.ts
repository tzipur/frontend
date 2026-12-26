import { useSyncExternalStore } from 'react';

// Define the BeforeInstallPromptEvent type since it's not standard in TS yet
export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

interface InstallState {
  /** The browser's offer to install, kept until it is used. */
  offer: BeforeInstallPromptEvent | null;
  installed: boolean;
}

let state: InstallState = { offer: null, installed: false };
let listening = false;
const subscribers = new Set<() => void>();

function update(next: Partial<InstallState>): void {
  state = { ...state, ...next };
  subscribers.forEach((notify) => notify());
}

function subscribe(notify: () => void): () => void {
  subscribers.add(notify);
  return () => subscribers.delete(notify);
}

function runsInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * Starts listening for the browser's offer to install the app. Called once at
 * startup (main.tsx), before React draws anything: Chrome sends the offer once
 * per page load, and a listener added later, when the top bar mounts, misses it.
 * The state is shared, so every component sees the same offer, and remounting
 * doesn't lose it.
 */
export function listenForInstallOffer(): void {
  if (listening) return;
  listening = true;
  update({ installed: runsInstalled() });
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep Chrome's own mini-infobar away; the top bar offers the install.
    event.preventDefault();
    update({ offer: event as BeforeInstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => update({ offer: null, installed: true }));
}

export function usePWAInstall() {
  const { offer, installed } = useSyncExternalStore(subscribe, () => state);
  // Safari has no install offer; iOS gets instructions instead (IosInstallBanner).
  const isIos = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());

  const promptInstall = async () => {
    const current = state.offer;
    if (!current) return;
    // An offer can be shown only once, so drop it before showing it.
    update({ offer: null });
    await current.prompt();
    const { outcome } = await current.userChoice;
    if (outcome === 'accepted') update({ installed: true });
  };

  return { isInstallable: offer !== null, isInstalled: installed, isIos, promptInstall };
}
