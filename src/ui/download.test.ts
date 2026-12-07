import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadBlob, textBlob } from './download';

afterEach(() => {
  vi.useRealTimers();
});

describe('downloadBlob', () => {
  it("saves the blob under the name through a temporary link, and frees the URL 40 s later, once iOS Safari's prompt has had time to read it (final review, spec F2)", async () => {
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
    // iOS Safari asks "Do you want to download …?" before it reads the blob; FileSaver.js waits 40 s for the same reason.
    await vi.advanceTimersByTimeAsync(39_999);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:progress');
  });
});

describe('textBlob', () => {
  it('holds the text in UTF-8, its type naming the charset, a byte-order mark kept', async () => {
    const blob = textBlob('\uFEFF你好', 'text/csv');
    expect(blob.type).toBe('text/csv;charset=utf-8');
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([0xef, 0xbb, 0xbf, 0xe4, 0xbd, 0xa0, 0xe5, 0xa5, 0xbd]);
  });
});
