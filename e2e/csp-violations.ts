// The Content Security Policy violations a page reports in its console, for the browser tests that
// check a page loads and draws under the policy.
import type { Page } from '@playwright/test';

/** Starts listening on the page; the array fills as violations are reported. */
export function cspViolations(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  return violations;
}
