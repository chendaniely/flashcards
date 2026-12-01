// The built site loads, titled and headed Flashcards; it carries the Content Security Policy as
// the first thing in <head>, scoped to the app's own path; the pages load without breaking it; and
// the page can't send a request to another host. `make e2e` builds with APP_SITE set to this test
// server's address.
import { expect, test } from '@playwright/test';
import { cspViolations } from './csp-violations';

const SITE = 'http://localhost:4173/flashcards/';

test('the policy is the first element of <head>, scoped to the app path, with no referrer sent', async ({ page }) => {
  await page.goto('./');
  const first = await page.evaluate(() => {
    const meta = document.head.firstElementChild;
    return meta ? [meta.tagName, meta.getAttribute('http-equiv'), meta.getAttribute('content')] : null;
  });
  expect(first?.[0]).toBe('META');
  expect(first?.[1]).toBe('Content-Security-Policy');
  expect(first?.[2]).toContain(`script-src ${SITE};`);
  expect(first?.[2]).toContain(`connect-src ${SITE} https://api.github.com`);
  expect(first?.[2]).not.toContain("'self'");
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
});

test('the built site and every page load, titled and headed Flashcards, with no policy violation', async ({ page }) => {
  const violations = cspViolations(page);
  for (const route of ['./', '#/study', '#/library', '#/guide', '#/about', '#/settings']) {
    await page.goto(route);
    await expect(page).toHaveTitle('Flashcards');
    await expect(page.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeVisible();
  }
  expect(violations).toEqual([]);
});

test('a request to another host is refused by the policy', async ({ page }) => {
  // Answered here if it gets past the policy, so only the policy can refuse it: not CORS, not the network.
  await page.route('https://example.org/**', (route) => route.fulfill({ status: 200, body: '' }));
  await page.goto('./');
  const result = await page.evaluate(async () => {
    const violated = new Promise<string>((resolve) => {
      document.addEventListener('securitypolicyviolation', (event) => resolve(event.effectiveDirective), { once: true });
    });
    let outcome = 'sent';
    try {
      await fetch('https://example.org/', { mode: 'no-cors' });
    } catch {
      outcome = 'refused';
    }
    return { outcome, directive: await Promise.race([violated, new Promise<string>((resolve) => setTimeout(() => resolve('none'), 2000))]) };
  });
  expect(result).toEqual({ outcome: 'refused', directive: 'connect-src' });
});
