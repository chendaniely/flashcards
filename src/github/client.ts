// The only code in the app that makes network requests. Every request goes through request(),
// which can reach api.github.com and nowhere else (Tier 1).
import { NotFoundError, RateLimitError, RequestTimeoutError, StatusError } from './errors';

export const API_ORIGIN = 'https://api.github.com';
/**
 * How long a request may go with nothing from GitHub before it is abandoned: first for the
 * headers, then between parts of the body. An idle deadline, not a total one, so a 10 MB file on a
 * slow but steady link is read in full.
 */
export const REQUEST_TIMEOUT_MS = 30_000;

const REFUSED = `Refused a request outside ${API_ORIGIN}.`;
/** GitHub's rate-limit window: a limit with no reset time resets within this. */
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

/** True when a path would leave the API's own paths: a // start, a backslash, or a . or .. segment. */
function unsafePath(path: string): boolean {
  // new URL() silently drops tabs and line breaks and trims control characters and spaces at the
  // ends, which can turn "/.\t./x" into a dot segment after this check: refuse them all, raw.
  for (let i = 0; i < path.length; i += 1) {
    const code = path.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return true;
  }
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
 * could leave the API's paths is refused before it is sent. No cookies, no referrer, never an answer
 * from the browser's cache without asking GitHub (`no-cache`), and at most REQUEST_TIMEOUT_MS for the
 * headers. Errors: a 404 is NotFoundError; a 403 or 429 for the rate
 * limit (no requests left, or a retry-after) is RateLimitError; a timeout is RequestTimeoutError; any other failure is StatusError,
 * naming the status and the path, never a header or the response body.
 */
export async function request(path: string, init: RequestInit = {}): Promise<Response> {
  return send(path, init, async (response) => response);
}

/**
 * One request, with an idle deadline running until `read` has finished with the response: it starts
 * again whenever `read` calls `arrived` for a part of the body, so a body that stalls after its
 * headers is abandoned too, and one that keeps arriving is not. `read` runs only for an OK answer.
 */
async function send<T>(path: string, init: RequestInit, read: (response: Response, path: string, arrived: () => void) => Promise<T>): Promise<T> {
  if (unsafePath(path)) throw new Error(REFUSED);
  const url = new URL(path, API_ORIGIN);
  if (url.origin !== API_ORIGIN) throw new Error(REFUSED);
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/vnd.github+json');

  const timeout = new AbortController();
  const expire = () => timeout.abort(new RequestTimeoutError());
  let timer = setTimeout(expire, REQUEST_TIMEOUT_MS);
  /** Something came from GitHub: the deadline starts again. */
  const arrived = (): void => {
    if (timeout.signal.aborted) return;
    clearTimeout(timer);
    timer = setTimeout(expire, REQUEST_TIMEOUT_MS);
  };
  const outer = init.signal;
  if (outer) {
    if (outer.aborted) timeout.abort(outer.reason);
    else outer.addEventListener('abort', () => timeout.abort(outer.reason), { once: true });
  }
  // Rejects when the deadline or the caller aborts, even if a stalled body ignores the signal.
  const aborted = new Promise<never>((_resolve, reject) => {
    const fail = (): void => reject(timeout.signal.reason);
    if (timeout.signal.aborted) fail();
    else timeout.signal.addEventListener('abort', fail, { once: true });
  });
  aborted.catch(() => undefined);
  try {
    return await Promise.race([exchange(url, init, headers, timeout.signal, (response, pathname) => read(response, pathname, arrived)), aborted]);
  } finally {
    clearTimeout(timer);
  }
}

async function exchange<T>(
  url: URL,
  init: RequestInit,
  headers: Headers,
  signal: AbortSignal,
  read: (response: Response, path: string) => Promise<T>,
): Promise<T> {
  // `no-cache`: GitHub answers with max-age=60, and an answer from the browser's cache could hide a log
  // another device committed in the last minute (the Phase 2 end council's reliability 2). Every answer is
  // revalidated by its ETag instead; a 304 still counts toward the 60 requests an hour.
  const response = await fetch(url, { ...init, headers, cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer', signal });
  if (response.ok) return read(response, url.pathname);

  if (response.status === 404) throw new NotFoundError(`GitHub has nothing at ${url.pathname}.`);
  if (response.status === 403 || response.status === 429) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    const reset = Number(response.headers.get('x-ratelimit-reset'));
    const retryAfter = Number(response.headers.get('retry-after'));
    if (remaining === '0' && reset > 0) throw new RateLimitError(new Date(reset * 1000));
    if (retryAfter > 0) throw new RateLimitError(new Date(Date.now() + retryAfter * 1000));
    // No requests left and no reset time: GitHub's window is an hour, so that is the latest it resets.
    if (remaining === '0') throw new RateLimitError(new Date(Date.now() + RATE_LIMIT_WINDOW_MS));
  }
  throw new StatusError(response.status, url.pathname);
}

/** The body as text, read part by part, calling `arrived` as each part comes. */
async function readBody(response: Response, arrived: () => void): Promise<string> {
  if (!response.body) return response.text();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    arrived();
    text += decoder.decode(value, { stream: true });
  }
}

/** request(), then the body as JSON, under the idle deadline. A body that isn't JSON gets a fixed sentence, never a quote of it. */
export async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  return send(path, init, async (response, pathname, arrived) => {
    try {
      return JSON.parse(await readBody(response, arrived)) as T;
    } catch (error) {
      if (error instanceof RequestTimeoutError) throw error;
      throw new Error(`GitHub's answer (${response.status}) for ${pathname} wasn't valid JSON.`, { cause: error });
    }
  });
}
