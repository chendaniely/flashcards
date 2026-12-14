// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { exportTarget, htmlToMarkdown, markdownToHtml, ttsFromAnki, ttsToAnki, unescapeWork } from './html';

describe('htmlToMarkdown', () => {
  it('turns Anki field HTML into Markdown', () => {
    expect(htmlToMarkdown('<b>bold</b> and <i>it</i>')).toBe('**bold** and *it*');
    expect(htmlToMarkdown('你好<br>nǐ hǎo')).toBe('你好\nnǐ hǎo');
    expect(htmlToMarkdown('<div>Protonate</div><div>Attack</div>')).toBe('Protonate\n\nAttack');
    expect(htmlToMarkdown('<ol><li>one</li><li>two</li></ol>')).toBe('1. one\n2. two');
    expect(htmlToMarkdown('<ul><li>one</li><li>two</li></ul>')).toBe('- one\n- two');
  });

  it("keeps a backslash only where the value would show differently without it (the Phase 3 start council's reliability 7)", () => {
    expect(htmlToMarkdown('a_b_c x * y [x] #hashtag')).toBe('a_b_c x * y [x] #hashtag');
    expect(htmlToMarkdown('=SUM(A1:A3) @dataclass')).toBe('=SUM(A1:A3) @dataclass');
    expect(htmlToMarkdown('C:\\Users\\dan')).toBe('C:\\Users\\dan');
    expect(htmlToMarkdown('2026. a year')).toBe('2026\\. a year');
    expect(htmlToMarkdown('*not emphasis*')).toBe('*not emphasis\\*');
  });

  it('turns MathJax into $ maths, decoding entities, with nothing escaped inside', () => {
    expect(htmlToMarkdown('x \\(a_1 &lt; b_{2}\\) and \\[\\frac{1}{2}\\]')).toBe(
      'x $a_1 < b_{2}$ and $$\\frac{1}{2}$$',
    );
  });

  it('keeps [sound:] tags and image sources as written', () => {
    expect(htmlToMarkdown('[sound:hello_1.mp3]')).toBe('[sound:hello_1.mp3]');
    expect(htmlToMarkdown('<img src="https://example.org/a%20b.png?q=1&amp;r=2">')).toBe(
      '![](https://example.org/a%20b.png?q=1&r=2)',
    );
    expect(htmlToMarkdown('<img src="hello world.jpg">')).toBe('![](<hello world.jpg>)');
  });

  it('keeps a literal < as text, drops <script> and <style> elements, and turns no-break spaces into spaces', () => {
    expect(htmlToMarkdown('List&lt;String&gt;')).toBe('List\\<String>');
    expect(htmlToMarkdown('<script>alert(1)</script><style>p{}</style>keep')).toBe('keep');
    expect(htmlToMarkdown('nǐ&nbsp;hǎo&nbsp;')).toBe('nǐ hǎo');
  });

  it('leaves the app’s own value kinds alone', () => {
    expect(htmlToMarkdown('tts:你好')).toBe('tts:你好');
    expect(htmlToMarkdown('smiles:CC(=O)O')).toBe('smiles:CC(=O)O');
  });
});

describe('markdownToHtml', () => {
  it('writes one paragraph without <p>, and blocks as HTML', () => {
    expect(markdownToHtml('**bold**')).toBe('<strong>bold</strong>');
    expect(markdownToHtml('1. a\n2. b')).toBe('<ol>\n<li>a</li>\n<li>b</li>\n</ol>');
    expect(markdownToHtml('a & b < c')).toBe('a &amp; b &lt; c');
    expect(markdownToHtml('line1\nline2')).toBe('line1<br>line2');
  });

  it('turns $ maths into MathJax, and leaves code and prices alone', () => {
    expect(markdownToHtml('$x_1 < 2$ and $$\\frac{1}{2}$$')).toBe('\\(x_1 &lt; 2\\) and \\[\\frac{1}{2}\\]');
    expect(markdownToHtml('`$HOME/$PATH`')).toBe('<code>$HOME/$PATH</code>');
    expect(markdownToHtml('costs $5 and $6')).toBe('costs $5 and $6');
  });

  it('escapes raw HTML instead of passing it to Anki', () => {
    expect(markdownToHtml('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
    expect(markdownToHtml('a <b>raw</b> c')).toBe('a &lt;b&gt;raw&lt;/b&gt; c');
  });

  it('keeps only https and relative link and image targets (S15)', () => {
    expect(markdownToHtml('[x](javascript:alert(1))')).toBe('x');
    expect(markdownToHtml('[site](https://example.org/a?b=1&c=2)')).toBe('<a href="https://example.org/a?b=1&amp;c=2">site</a>');
    expect(markdownToHtml('![a](media/a.png)')).toBe('<img src="media/a.png" alt="a">');
    expect(markdownToHtml('![a](data:image/png;base64,AAAA)')).toBe('a');
    expect(['//evil.example/x', 'http://x.org', 'a\\b', ' https://x.org/ok '].map(exportTarget)).toEqual([null, null, null, 'https://x.org/ok']);
  });

  it('leaves [sound:], tts: and smiles: values as text', () => {
    expect(markdownToHtml('[sound:x.mp3]')).toBe('[sound:x.mp3]');
    expect(markdownToHtml('tts:你好')).toBe('tts:你好');
  });

  it('round-trips plain values, emphasis, maths and sound tags through HTML', () => {
    for (const md of ['你好', '**bold** and *it*', 'x $a_1$ y', 'List\\<String>', '[sound:x.mp3]']) {
      expect(htmlToMarkdown(markdownToHtml(md))).toBe(md);
    }
  });

  it("round-trips what turndown would otherwise change: _, \\, <, >, line breaks, a leading =, lists and bare links (reliability 7)", () => {
    for (const md of ['a_b_c', 'C:\\Users\\dan', 'x * y', 'a < b > c', 'line one\nline two', '=SUM(A1:A3) @dataclass', '1. step\n2. next', '- item', '[x]', 'https://example.org/a_b']) {
      expect(htmlToMarkdown(markdownToHtml(md))).toBe(md);
    }
  });
});

describe('Anki speech tags', () => {
  it('writes a tts: text as Anki\'s tag and reads a whole-field tag back (G14)', () => {
    expect(ttsToAnki('你好', 'zh-CN')).toBe('[anki:tts lang=zh_CN]你好[/anki:tts]');
    expect(ttsFromAnki(' [anki:tts lang=zh_CN]你好[/anki:tts] ')).toEqual({ text: '你好', lang: 'zh-CN' });
    expect(ttsFromAnki('say [anki:tts lang=zh_CN]你好[/anki:tts]')).toBeNull();
  });

  it("writes no tag for a language that isn't a BCP 47 tag, and escapes the text (security F1)", () => {
    expect(ttsToAnki('你好', 'zh]<img src=x onerror=alert(1)>[x')).toBeNull();
    expect(ttsToAnki('你好', 'zh CN')).toBeNull();
    expect(ttsToAnki('<b>hi</b>', 'yue-Hant-HK')).toBe('[anki:tts lang=yue_Hant_HK]&lt;b&gt;hi&lt;/b&gt;[/anki:tts]');
  });
});

describe('htmlToMarkdown work bound (the Task 4 review, standards I1)', () => {
  const parsesFor = (html: string): number => {
    unescapeWork.parses = 0;
    htmlToMarkdown(html);
    return unescapeWork.parses;
  };

  it('re-parses a block a bounded number of times, not once per backslash', () => {
    const html = 'snake_case '.repeat(364); // 4,000 characters, 364 backslashes to judge
    expect(parsesFor(html)).toBeLessThanOrEqual(4);
  });

  it('caps the trials in a block where each backslash matters, and keeps the escapes past the cap', () => {
    const html = '2026. a<br>'.repeat(400); // every line would turn into a list item without its backslash
    expect(parsesFor(html)).toBeLessThanOrEqual(24);
    expect(htmlToMarkdown(html).split('\n').length).toBe(400);
  });

  it('judges each block on its own: parses grow with the blocks, not the backslashes', () => {
    const html = '<div>a_b_c_d_e</div>'.repeat(50);
    expect(parsesFor(html)).toBeLessThanOrEqual(50 * 4);
  });

  it('leaves a block longer than it judges as turndown wrote it, with no parse (the Task 4 re-review, S-I1)', () => {
    const html = 'snake_case '.repeat(460); // 5,060 characters in one block
    expect(parsesFor(html)).toBe(0);
    expect(htmlToMarkdown(html)).toContain('snake\\_case');
  });

  it('judges a value holding a code fence whole, so a blank line inside the fence keeps its backslashes (the Task 4 re-review)', () => {
    expect(htmlToMarkdown('<pre><code>re = r"\\."\n\nm = r"\\.txt"</code></pre>')).toContain('m = r"\\.txt"');
  });
});

describe('maths with inner spaces (the Task 4 review, standards I2)', () => {
  it('trims the TeX, so Anki \\( x^2 \\) is $x^2$ and \\[ … \\] is $$…$$', () => {
    expect(htmlToMarkdown('\\( x^2 \\)')).toBe('$x^2$');
    expect(htmlToMarkdown('\\[ \\frac{1}{2} \\]')).toBe('$$\\frac{1}{2}$$');
    expect(htmlToMarkdown('\\(&nbsp;x&nbsp;\\)')).toBe('$x$');
    expect(htmlToMarkdown('\\(a<br>b\\)')).toBe('$a b$');
  });

  it('writes the trimmed maths back as MathJax', () => {
    expect(markdownToHtml(htmlToMarkdown('\\( x^2 \\) and \\[ y \\]'))).toBe('\\(x^2\\) and \\[y\\]');
  });
});

describe('a literal $ pair is not maths (the Task 4 review, standards I3)', () => {
  it('comes back to Anki as it was written, while real maths still becomes maths', () => {
    for (const html of ['$x=$y;', 'cost: $a/$b', '$HOME/$PATH']) {
      expect(markdownToHtml(htmlToMarkdown(html))).toBe(html);
    }
    expect(htmlToMarkdown('\\(x\\) and $5')).toBe('$x$ and $5');
  });
});

describe('placeholders never collide with the input (the Task 4 review, standards M2)', () => {
  const open = String.fromCharCode(0xe000);
  const close = String.fromCharCode(0xe001);
  const replacement = String.fromCharCode(0xfffd);

  it('keeps an icon-font character as a replacement character instead of deleting text', () => {
    expect(htmlToMarkdown(`icon ${open}0${close} here`)).toBe(`icon ${replacement}0${replacement} here`);
  });

  it('never copies a formula into the text', () => {
    expect(htmlToMarkdown(`\\(x\\) and ${open}0${close}`)).toBe(`$x$ and ${replacement}0${replacement}`);
  });
});

describe('raw HTML does not ride through sound tags, maths or bare links (the Task 4 review, standards M3)', () => {
  it('leaves no raw tag in the Markdown from a sound tag', () => {
    expect(htmlToMarkdown('[sound:<script>alert(1)</script>]')).not.toContain('<');
    expect(htmlToMarkdown('[sound:a.mp3 <b>x</b>]')).not.toContain('<');
    expect(htmlToMarkdown('[sound:a.mp3]')).toBe('[sound:a.mp3]');
  });

  it('checks a sound tag after decoding its entities (the automated security review)', () => {
    expect(htmlToMarkdown('[sound:&lt;script&gt;alert(1)&lt;/script&gt;]')).not.toMatch(/(^|[^\\\\])<script/); // text, its < escaped
    expect(htmlToMarkdown('[sound:a&amp;b.mp3]')).toBe('[sound:a&b.mp3]');
  });

  it('turns maths holding a tag into $ maths, which the renderer draws as TeX text', () => {
    expect(htmlToMarkdown('\\(&lt;img src=x onerror=alert(1)&gt;\\)')).toBe('$<img src=x onerror=alert(1)>$');
  });

  it('keeps a link whose text is a tag from becoming a raw tag, and keeps an https address bare', () => {
    const tag = '&lt;img src=x onerror=alert(1)&gt;';
    const md = htmlToMarkdown(`<a href="${tag}">${tag}</a>`);
    expect(md).not.toMatch(/^<img/); // not bare: it stays a Markdown link, its text and target escaped
    expect(markdownToHtml(md)).not.toContain('<img');
    expect(htmlToMarkdown('<a href="https://example.org/a_b">https://example.org/a_b</a>')).toBe('https://example.org/a_b');
  });
});

describe('exportTarget keeps a relative target only if it names a media file (the Task 4 review, standards M7)', () => {
  it('refuses a rooted path, a .. segment, and a query or fragment alone', () => {
    for (const url of ['/_anki/x', '/media/a.png', '../x.png', 'a/../b.png', 'a/..', '?q=1', '#f']) {
      expect(exportTarget(url), url).toBeNull();
    }
  });

  it('still passes a media file name and a path under the media folder', () => {
    expect(exportTarget('media/a.png')).toBe('media/a.png');
    expect(exportTarget('a.png')).toBe('a.png');
    expect(exportTarget('a..b.png')).toBe('a..b.png');
  });
});

describe('exportTarget reads a relative target as the URL parser will (the automated security review)', () => {
  it('refuses percent-encoded dot segments, backslashes, bad encodings and Anki\'s own folder', () => {
    for (const url of ['%2e%2e/_anki/x', '.%2E/x', 'media/%2e%2e/x', './x.png', '_ANKI/x', '_anki/x', 'a%ZZ.png', '%5C..%5Cx', '%2F_anki/x', 'a%5Cb.png']) {
      expect(exportTarget(url), url).toBeNull();
    }
  });

  it('still passes names and paths that decode to a plain media path, as written', () => {
    expect(exportTarget('media/a%20b.png')).toBe('media/a%20b.png');
    expect(exportTarget('a.png')).toBe('a.png');
    expect(exportTarget('media/a.png')).toBe('media/a.png');
  });
});

describe('an ordered list with a bad start (the Task 4 review, standards M8)', () => {
  it('numbers from 1 when start is not a number, and from start when it is', () => {
    expect(htmlToMarkdown('<ol start="x"><li>a</li><li>b</li></ol>')).toBe('1. a\n2. b');
    expect(htmlToMarkdown('<ol start="-3"><li>a</li></ol>')).toBe('1. a');
    expect(htmlToMarkdown('<ol start="3"><li>a</li><li>b</li></ol>')).toBe('3. a\n4. b');
  });
});
