import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadBlob } from './download';

afterEach(() => {
  vi.useRealTimers();
});

describe('downloadBlob', () => {
  it('saves the blob under the name through a temporary link, and frees the URL a second later', async () => {
    vi.useFakeTimers();
    const blob = new Blob(['a\tb\n'], { type: 'text/tab-separated-values' });
    URL.createObjectURL = vi.fn(() => 'blob:progress');
    URL.revokeObjectURL = vi.fn();
    const clicked: { href: string; download: string; attached: boolean }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.href, download: this.download, attached: this.isConnected });
    });
    downloadBlob('words.reviews.tsv', blob);
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(clicked).toEqual([{ href: 'blob:progress', download: 'words.reviews.tsv', attached: true }]);
    expect(document.querySelector('a[download]')).toBeNull();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:progress');
  });
});
