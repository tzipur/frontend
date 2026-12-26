import { test as base, expect, type Page } from '@playwright/test';
import { FakeWorld } from './fakes';

export { expect };

/**
 * Every test gets a fresh FakeWorld wired into its browser context, and fails
 * if the app made a call none of the fakes knows or threw an uncaught error.
 */
export const test = base.extend<{ world: FakeWorld }>({
  world: [
    async ({ context }, use) => {
      const world = new FakeWorld();
      const crashes: string[] = [];
      const watch = (page: Page) => page.on('pageerror', (error) => crashes.push(error.message));
      context.pages().forEach(watch);
      context.on('page', watch);
      await world.attach(context);
      await use(world);
      expect(world.unexpected, 'calls the fakes do not answer').toEqual([]);
      expect(crashes, 'uncaught errors in the app').toEqual([]);
    },
    { auto: true },
  ],
});

/**
 * Opens the app in a new tab of the same browser and closes the old one:
 * what the device keeps (localStorage) survives, the tab's own memory and
 * sessionStorage don't. The closest a test gets to closing and reopening the app.
 */
export async function reopen(page: Page, path = '/'): Promise<Page> {
  const next = await page.context().newPage();
  await page.close();
  await next.goto(path);
  return next;
}

/** A password the strength meter accepts: English, mixed case, a digit and a sign. */
export const STRONG_PASSWORD = 'Tzipur-e2e-2026!';
