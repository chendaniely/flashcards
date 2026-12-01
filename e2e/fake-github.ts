// A fake api.github.com for the browser tests, through Playwright's routing, with the CORS headers
// the real API sends. The answers come from the shared fake in src/test/fake-github.ts, so the
// browser tests and the unit tests see the same GitHub. Specs that route the API set
// `test.use({ serviceWorkers: 'block' })`, except the offline spec, which needs the worker.
import type { Page } from '@playwright/test';
import { FakeGitHub, type FakeRepo } from '../src/test/fake-github';

export { blobSha, FakeGitHub, fakeToken, type FakeFile, type FakeRepo } from '../src/test/fake-github';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-expose-headers': 'ETag, Link, Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Used, X-RateLimit-Resource',
};

/** Answers GitHub API requests for these repos; everything else is a 404. The fake logs each request. */
export async function fakeGitHub(page: Page, repos: FakeRepo[]): Promise<FakeGitHub> {
  const fake = new FakeGitHub({ repos });
  await page.route('https://api.github.com/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          ...CORS,
          'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE',
          'access-control-allow-headers': 'Authorization, Accept, Content-Type, If-None-Match, X-GitHub-Api-Version',
        },
      });
      return;
    }
    const res = fake.handle(request.method(), request.url(), request.headers(), request.postData());
    await route.fulfill({
      status: res.status,
      contentType: 'application/json',
      headers: { ...CORS, 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '59', ...res.headers },
      body: JSON.stringify(res.body),
    });
  });
  return fake;
}
