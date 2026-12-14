// Saves a file on the device: a blob: URL, a temporary <a download>, the URL revoked 40 s later.
// iOS Safari asks "Do you want to download …?" before it reads the blob, so a URL revoked sooner can
// save nothing; FileSaver.js waits 40 s for the same reason (final review, spec F2). The one download
// helper (council Y11): progress export here, Phase 3's exports too.
const REVOKE_AFTER_MS = 40_000;

export function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

/** Text as a file's Blob, in UTF-8, its type naming the charset: what every text download saves. */
export function textBlob(text: string, type: string): Blob {
  return new Blob([text], { type: `${type};charset=utf-8` });
}
