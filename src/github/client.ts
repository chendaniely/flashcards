// The only code in the app that makes network requests. Every request goes through request(),
// which can reach api.github.com and nowhere else (Tier 1).
import { NotFoundError, RateLimitError, RequestTimeoutError, StatusError } from './errors';

export const API_ORIGIN = 'https://api.github.com';
/** How long a request may wait for GitHub's answer before it is abandoned. */
export const REQUEST_TIMEOUT_MS = 30_000;

const REFUSED = `Refused a request outside ${API_ORIGIN}.`;

/** True when a path would leave the API's own paths: a // start, a backslash, or a . or .. segment. */
function unsafePath(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return true;
  const segments = path.split(/[?#]/)[0].split('/');
  return segments.some((segment) => {
    try {
      const decoded = decodeURIComponent(segment);
      return decoded === '.' || decoded === '..';
    } catch {
      return true;
    }
  });
}

/**
 * Sends one request to GitHub's API. `path` starts with "/" and may carry a query; anything that
 * could leave the API's paths is refused before it is sent. No cookies, no referrer, and at most
 * REQUEST_TIMEOUT_MS for the answer. Errors: a 404 is NotFoundError; a 403 or 429 for the rate
 * limit is RateLimitError; a timeout is RequestTimeoutError; any other failure is StatusError,
 * naming the status and the path, never a header or the response body.
 */
export async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(path, API_ORIGIN);
  if (unsafePath(path) || url.origin !== API_ORIGIN) throw new Error(REFUSED);
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/vnd.github+json');

  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(new RequestTimeoutError()), REQUEST_TIMEOUT_MS);
  const outer = init.signal;
  if (outer) {
    if (outer.aborted) timeout.abort(outer.reason);
    else outer.addEventListener('abort', () => timeout.abort(outer.reason), { once: true });
  }
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers, credentials: 'omit', referrerPolicy: 'no-referrer', signal: timeout.signal });
  } catch (error) {
    if (timeout.signal.reason instanceof RequestTimeoutError) throw timeout.signal.reason;
    throw error;
  } finally {
    clearTimeout(timer);
  }
  if (response.ok) return response;

  if (response.status === 404) throw new NotFoundError(`GitHub has nothing at ${url.pathname}.`);
  if (response.status === 403 || response.status === 429) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    const reset = Number(response.headers.get('x-ratelimit-reset'));
    const retryAfter = Number(response.headers.get('retry-after'));
    if (remaining === '0' && reset > 0) throw new RateLimitError(new Date(reset * 1000));
    if (retryAfter > 0) throw new RateLimitError(new Date(Date.now() + retryAfter * 1000));
  }
  throw new StatusError(response.status, url.pathname);
}

/** request(), then the body as JSON. */
export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  return (await request(path, init)).json() as Promise<T>;
}
