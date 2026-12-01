// The errors src/github throws, so screens can say what happened.

/** GitHub's hourly request limit is used up (60 an hour per device without a token). */
export class RateLimitError extends Error {
  readonly resetAt: Date;

  constructor(resetAt: Date) {
    // The reset time in the device's own time, as the Library says it.
    super(`GitHub's hourly request limit is used up; it resets at ${resetAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
    this.name = 'RateLimitError';
    this.resetAt = resetAt;
  }
}

/** The repo, branch or file isn't there (or, for a private repo, can't be seen). */
export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

/** Any other answer GitHub refused with: its status and the path, never a header or the body. */
export class StatusError extends Error {
  readonly status: number;

  constructor(status: number, path: string) {
    super(`GitHub answered ${status} for ${path}.`);
    this.name = 'StatusError';
    this.status = status;
  }
}

/** Nothing came from GitHub for REQUEST_TIMEOUT_MS, before the headers or between parts of the body; the request was abandoned. */
export class RequestTimeoutError extends Error {
  constructor() {
    super('GitHub sent nothing for 30 seconds. Check the connection, then try again.');
    this.name = 'RequestTimeoutError';
  }
}

/** A file over MAX_FILE_BYTES, which the app won't read. */
export class FileTooLargeError extends Error {
  readonly bytes: number;

  constructor(path: string, bytes: number) {
    super(`${path} is ${(bytes / 1_000_000).toFixed(1)} MB; the app reads files up to 10 MB.`);
    this.name = 'FileTooLargeError';
    this.bytes = bytes;
  }
}
