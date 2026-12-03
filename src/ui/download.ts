// Saves a file on the device: a blob: URL, a temporary <a download>, the URL revoked after a
// second. The one download helper (council Y11): progress export here, Phase 3's exports too.
export function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
