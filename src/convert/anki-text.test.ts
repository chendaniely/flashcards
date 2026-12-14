// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { isAnkiText, MEDIA_FILE, readAnkiText, writeAnkiText } from './anki-text';
import * as html from './html';
import { CHECK_DECK, checkDeck, content, sampleDeck } from './test-decks';

// Each call to the field converters is a cell made, so a test can count the work a refusal saves.
vi.mock('./html', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./html')>();
  return { ...actual, htmlToMarkdown: vi.fn(actual.htmlToMarkdown), ttsFromAnki: vi.fn(actual.ttsFromAnki) };
});

/** What Anki 2.1.55+ writes for "Notes in Plain Text" with every option ticked. */
const ANKI_EXPORT = [
  '#separator:tab',
  '#html:true',
  '#guid column:1',
  '#notetype column:2',
  '#deck column:3',
  '#tags column:6',
  'a1B2c3D4e5\tBasic\tChinese::HSK 1\t你好\thello<br><b>greeting</b>\thsk1 greeting',
  'f6G7h8I9j0\tBasic\tChinese::HSK 1\t谢谢&nbsp;\tthanks [sound:xiexie.mp3]\thsk1',
  'k1L2m3N4o5\tCloze\tChinese::Grammar\t"{{c1::是}} is ""to be"""\t\\(x_1\\)\t',
  'p6Q7r8S9t0\tBasic\tChemistry\tester\t<img src="ester.png">\t',
  '',
].join('\n');

describe('readAnkiText', () => {
  it("reads Anki's export as one deck per Anki deck and note type, HTML as Markdown (S31)", () => {
    const read = readAnkiText(ANKI_EXPORT, 'All Decks.txt');
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.decks.map((d) => [d.deck.settings.deck, d.suggestedPath, d.deck.settings.sides])).toEqual([
      ['Chinese::HSK 1', 'chinese-hsk-1.txt', ['Front', 'Back', 'Tags']],
      ['Chinese::Grammar', 'chinese-grammar.txt', ['Text', 'Back Extra']],
      ['Chemistry', 'chemistry.txt', ['Front', 'Back']],
    ]);
    const [hsk, grammar, chemistry] = read.decks;
    expect(hsk?.deck.cards).toEqual([
      { values: { Front: '你好', Back: 'hello\n**greeting**' }, tags: ['hsk1', 'greeting'] },
      { values: { Front: '谢谢', Back: 'thanks [sound:xiexie.mp3]' }, tags: ['hsk1'] },
    ]);
    expect(hsk?.deck.settings.key).toEqual(['Front']);
    expect(grammar?.deck.cards[0]?.values).toEqual({ Text: '{{c1::是}} is "to be"', 'Back Extra': '$x_1$' });
    expect(chemistry?.deck.cards[0]?.values).toEqual({ Front: 'ester', Back: '![](ester.png)' });
  });

  it('warns that media files named by the fields are not in a text export', () => {
    const read = readAnkiText(ANKI_EXPORT, 'All Decks.txt');
    const warnings = read.ok ? read.decks.map((d) => d.warnings.map((w) => w.message)) : [];
    const note = (n: number) => `Images and sounds that name files in Anki's media folder won't show: a text export doesn't include the files (${n} found).`;
    expect(warnings).toEqual([[note(1)], [], [note(1)]]);
  });

  it('reads an export without HTML or column headers, naming fields by position', () => {
    const read = readAnkiText('#separator:tab\n#html:false\nalpha\tone\ttwo\nbeta\tthree\t\n', 'plain.txt');
    expect(read.ok && read.decks.map((d) => [d.deck.settings.deck, d.deck.settings.sides, d.deck.cards.map((c) => c.values)])).toEqual([
      ['plain', ['Field 1', 'Field 2', 'Field 3'], [{ 'Field 1': 'alpha', 'Field 2': 'one', 'Field 3': 'two' }, { 'Field 1': 'beta', 'Field 2': 'three', 'Field 3': '' }]],
    ]);
  });

  it('keys homographs on the next field that differs, and on an Anki ID side from the GUIDs when none does (G2)', () => {
    const homographs = readAnkiText('#separator:tab\n#html:false\n#notetype:Basic\n行\txíng\n行\tháng\n', 'h.txt');
    expect(homographs.ok && homographs.decks[0]?.deck.settings.key).toEqual(['Back']);
    const twins = readAnkiText('#separator:tab\n#html:false\n#guid column:1\n#notetype:Basic\ng1\t行\tx\ng2\t行\tx\n', 't.txt');
    expect(twins.ok).toBe(true);
    if (!twins.ok) return;
    const [deck] = twins.decks;
    expect(deck?.deck.settings.sides).toEqual(['Front', 'Back', 'Anki ID']);
    expect(deck?.deck.settings.key).toEqual(['Anki ID']);
    expect(deck?.deck.settings.directions).toEqual([{ prompt: 'Front', reveal: ['Back'] }]);
    expect(deck?.deck.cards.map((c) => c.values['Anki ID'])).toEqual(['g1', 'g2']);
    expect(deck?.warnings.map((w) => w.message)).toEqual([
      "No field is filled in and different on every note, so the key is a new side, Anki ID, holding each note's Anki ID.",
    ]);
  });

  it("gives two Anki decks whose names make one file name their own, so neither replaces the other (the Phase 3 start council, reliability 4)", () => {
    const read = readAnkiText('#separator:tab\n#html:false\n#deck column:1\nVerbs (irregular)\t走\twalk\nVerbs irregular\t跑\trun\n', 'v.txt');
    expect(read.ok && read.decks.map((d) => [d.deck.settings.deck, d.suggestedPath])).toEqual([
      ['Verbs (irregular)', 'verbs-irregular.txt'],
      ['Verbs irregular', 'verbs-irregular-2.txt'],
    ]);
  });

  it("skips rows that Anki reads as comments, but not a quoted field that opens with #", () => {
    const read = readAnkiText('#separator:tab\n#html:false\n#notetype:Basic\n# a comment\n"#tag"\tone\n', 'c.txt');
    expect(read.ok && read.decks[0]?.deck.cards.map((c) => c.values.Front)).toEqual(['#tag']);
  });

  it('opens a quote only where a cell starts, as Anki and readRows do, so a mid-cell " neither hides a comment nor fakes one (S-M1)', () => {
    const head = '#separator:tab\n#html:false\n#notetype:Basic\n';
    const comment = readAnkiText(`${head}5" screen\tfive inch\n# a comment\nplain\tone\n`, 'm1.txt');
    expect(comment.ok && comment.decks[0]?.deck.cards.map((c) => c.values.Front)).toEqual(['5" screen', 'plain']);
    const quoted = readAnkiText(`${head}5" screen\tfive inch\n"two\n#include"\tx\n`, 'm1b.txt');
    expect(quoted.ok && quoted.decks[0]?.deck.cards.map((c) => c.values.Front)).toEqual(['5" screen', 'two\n#include']);
  });

  it('refuses a note whose quoted field never closes, naming its line in the file', () => {
    expect(readAnkiText('#separator:tab\n#html:false\nhello\tworld\nbye\t"see you\n', 'open.txt')).toEqual({
      ok: false,
      errors: [{ line: 4, message: 'Line 4 opens a quoted cell that never closes.' }],
    });
  });

  it('reads 50,000 lines, the most an import takes, as one deck (the Phase 3 start council, reliability 3)', () => {
    const notes = Array.from({ length: 49_998 }, (_, i) => `word ${i}\tmeaning ${i}`);
    const read = readAnkiText(['#separator:tab', '#html:false', ...notes, ''].join('\n'), 'big.txt');
    expect(read.ok && read.decks[0]?.deck.cards.length).toBe(49_998);
  });
});

describe('readAnkiText and what Markdown cannot hold', () => {
  it('names the fields whose subscripts or superscripts read as plain text (the end council, reliability 5)', () => {
    const file = (html: boolean) =>
      ['#separator:tab', `#html:${html}`, '#columns:Formula\tName\tNotes', 'H<sub>2</sub>SO<sub>4</sub>\tsulfuric acid\tstrong', 'Fe<sup>3+</sup>\tiron(III)\tx<SUP class="a">2</SUP>', 'NaCl\tsalt\tplain', ''].join('\n');
    const read = readAnkiText(file(true), 'acids.txt');
    expect(read.ok && read.decks[0]?.deck.cards.map((c) => c.values.Formula)).toEqual(['H2SO4', 'Fe3+', 'NaCl']);
    expect(read.ok && read.decks[0]?.warnings).toContainEqual({
      line: 0,
      message: '3 values in Formula and Notes held subscripts or superscripts, kept as plain text: H<sub>2</sub>O reads as H2O.',
    });
    // In a file that isn't HTML, the tags are the value's own text, kept as written.
    const plain = readAnkiText(file(false), 'acids.txt');
    expect(plain.ok && plain.decks[0]?.warnings.map((w) => w.message)).not.toContainEqual(expect.stringMatching(/subscripts/));
  });
});

describe('readAnkiText caps', () => {
  it('refuses a #columns: line naming more than 64 fields before any cell is made (S-I1)', () => {
    vi.mocked(html.htmlToMarkdown).mockClear();
    vi.mocked(html.ttsFromAnki).mockClear();
    const notes = Array.from({ length: 300 }, () => 'x');
    const text = ['#separator:tab', '#html:true', `#columns:${'\t'.repeat(300)}y`, ...notes, ''].join('\n');
    const read = readAnkiText(text, 'wide.txt');
    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(read.errors[0]?.message).toBe('wide.txt has 301 fields; a deck from a file can have 64 sides. Delete the extra columns and import it again.');
    expect(vi.mocked(html.htmlToMarkdown)).not.toHaveBeenCalled();
    expect(vi.mocked(html.ttsFromAnki)).not.toHaveBeenCalled();
  });

  it('walks a #deck: or #notetype: value once, not once per note (the Task 5a re-review, N2; a longer one meets the name cap)', () => {
    const deck = 'D'.repeat(200);
    const notetype = 'N'.repeat(200);
    const notes = Array.from({ length: 2_000 }, (_, i) => `word ${i}\tmeaning ${i}`);
    const replace = vi.spyOn(String.prototype, 'replace');
    const stringify = vi.spyOn(JSON, 'stringify');
    try {
      const read = readAnkiText(['#separator:tab', '#html:false', `#deck:${deck}`, `#notetype:${notetype}`, ...notes, ''].join('\n'), 'long.txt');
      expect(read.ok && read.decks.map((d) => d.deck.cards.length)).toEqual([2_000]);
      // Each walk of either value is one replace on a string that starts with it.
      const walks = replace.mock.contexts.filter((s) => /^(D{100}|N{100})/.test(String(s))).length;
      expect(walks).toBeLessThanOrEqual(10);
      expect(stringify.mock.calls.length).toBeLessThanOrEqual(10);
    } finally {
      replace.mockRestore();
      stringify.mockRestore();
    }
  });

  it('refuses field and deck names that, copied into each of its decks, would pass what a file may hold, before any cell is made (the Task 5a re-review, O2; wave 4b review, I2)', () => {
    vi.mocked(html.htmlToMarkdown).mockClear();
    // Names within the name cap: the labels alone, 404 characters in 17,000 decks, are 6,868,000; with
    // each deck's own 200-character name they pass 10,000,000.
    const labels = `#columns:Deck\t${'L'.repeat(200)}\t${'M'.repeat(200)}`;
    const file = (decks: number) =>
      ['#separator:tab', '#html:true', '#deck column:1', labels, ...Array.from({ length: decks }, (_, i) => `${'D'.repeat(194)}${String(i).padStart(6, '0')}\tfront\tback`), ''].join('\n');
    expect(readAnkiText(file(17_000), 'labels.txt')).toEqual({
      ok: false,
      errors: [
        {
          line: 0,
          message:
            "labels.txt's field names (#columns:) and deck names, copied into each of its 17,000 decks, come to 10,268,000 characters: more than a file may hold. Shorten them, or import fewer decks at a time, and import it again.",
        },
      ],
    });
    expect(vi.mocked(html.htmlToMarkdown)).not.toHaveBeenCalled();
    const fewer = readAnkiText(file(40), 'labels.txt');
    expect(fewer.ok && fewer.decks).toHaveLength(40);
  });

  it('refuses a note wider than 64 fields, and counts a field column only (S-I1)', () => {
    const wide = readAnkiText(`#separator:tab\n#html:false\n${'x\t'.repeat(65)}x\n`, 'wide.txt');
    expect(wide.ok).toBe(false);
    const roles = readAnkiText(`#separator:tab\n#html:false\n#guid column:1\n${'x\t'.repeat(63)}x\n`, 'ok.txt');
    expect(roles.ok).toBe(true);
  });
});

describe('readAnkiText global tags', () => {
  it('refuses a tags line that, copied into every note, would pass the size of a file (S-I2)', () => {
    vi.mocked(html.htmlToMarkdown).mockClear();
    const tags = Array.from({ length: 4000 }, (_, i) => `tag${i}`).join(' ');
    const notes = Array.from({ length: 4000 }, (_, i) => `n${i}\tx`);
    const read = readAnkiText(['#separator:tab', '#html:true', `#tags:${tags}`, ...notes, ''].join('\n'), 'tags.txt');
    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(read.errors[0]?.message).toMatch(/^tags\.txt gives every note 4000 tags/);
    expect(vi.mocked(html.htmlToMarkdown)).not.toHaveBeenCalled();
  });

  it('copies a few global tags into each note, from #tags: and from tags:, once each', () => {
    for (const head of ['tags:a b a\n#separator:tab\n#html:false', '#separator:tab\n#html:false\n#tags:a b a']) {
      const read = readAnkiText(`${head}\nx\ty\n`, 't.txt');
      expect(read.ok && read.decks[0]?.deck.cards[0]?.tags).toEqual(['a', 'b']);
    }
  });
});

describe('readAnkiText header lines', () => {
  it('names the fields from a #columns: line, in its place among the note columns', () => {
    const read = readAnkiText('#separator:tab\n#html:false\n#columns:Word\tMeaning\n#notetype:Basic\nhi\tgreeting\n', 'cols.txt');
    expect(read.ok && read.decks[0]?.deck.settings.sides).toEqual(['Word', 'Meaning']);
  });

  it('refuses a #columns: line whose quote never closes, on its own line, as a result not a throw (S-M3)', () => {
    expect(readAnkiText('#separator:tab\n#html:false\n#notetype:Basic\n#columns:"Front\tBack\nhi\tthere\n', 'q.txt')).toEqual({
      ok: false,
      errors: [{ line: 4, message: 'Line 4 opens a quoted cell that never closes.' }],
    });
  });

  it('keeps two Anki decks apart whose names differ only where one holds a line break, and names no deck with one (S-M2)', () => {
    const text = '#separator:tab\n#html:false\n#deck column:1\n#notetype column:2\n"a\nb"\tc\tone\ttwo\na\t"b\nc"\tthree\tfour\n';
    const read = readAnkiText(text, 'm.txt');
    expect(read.ok && read.decks.map((d) => d.deck.settings.deck)).toEqual(['a b', 'a']);
  });
});

describe('readAnkiText speech languages', () => {
  it("keeps each deck's own speech language, and gives a deck with no speech none (S-I5)", () => {
    const text = [
      '#separator:tab',
      '#html:true',
      '#deck column:1',
      'Chinese\t[anki:tts lang=zh_CN]你好[/anki:tts]\thello',
      'Japanese\t[anki:tts lang=ja_JP]こんにちは[/anki:tts]\thello',
      'Chemistry\tester\ta compound',
      '',
    ].join('\n');
    const read = readAnkiText(text, 'all.txt');
    expect(read.ok && read.decks.map((d) => [d.deck.settings.deck, d.deck.settings.tts])).toEqual([
      ['Chinese', 'zh-CN'],
      ['Japanese', 'ja-JP'],
      ['Chemistry', undefined],
    ]);
  });
});

describe('MEDIA_FILE', () => {
  it('counts media the same, in a pattern whose scans stop at the next tag or bracket (S-I4)', () => {
    const count = (cell: string) => cell.match(MEDIA_FILE)?.length ?? 0;
    expect(count('<img src="a.png"><img src="b.png">')).toBe(2);
    expect(count('<img class="x" src=a.png> [sound:a.mp3] [sound:b.mp3]')).toBe(3);
    expect(count('<img src="https://x.test/a.png"> [sound:https://x.test/a.mp3]')).toBe(0);
    // A scan that runs to the end of the cell from every opening is quadratic in the cell's length.
    expect(MEDIA_FILE.source).not.toContain('[^>]*');
    expect(MEDIA_FILE.source).toContain('[^<>]*?');
    expect(MEDIA_FILE.source).toContain('[^[\\]\\n]+');
    expect(count('<img '.repeat(20_000) + '[sound:'.repeat(20_000))).toBe(0);
  });
});

describe('isAnkiText', () => {
  it("tells Anki's text from the app's table format", () => {
    expect(isAnkiText(ANKI_EXPORT)).toBe(true);
    expect(isAnkiText(CHECK_DECK)).toBe(false);
    expect(isAnkiText('English|Hanzi\nhello|你好\n')).toBe(false);
  });

  it('reads a table deck with a blank line among its header lines, or an oddly spaced #columns line, as a table (S-I6)', () => {
    const blank = '#separator:Pipe\n#deck:HSK 1\n\n#columns:English|Hanzi\n#key:Hanzi\nhello|你好\n';
    expect(isAnkiText(blank)).toBe(false);
    expect(isAnkiText('#separator:Pipe\n# Columns :English|Hanzi\nhello|你好\n')).toBe(false);
    expect(isAnkiText('#separator:tab\n\n#html:true\nhello\tworld\n')).toBe(true);
    expect(isAnkiText('\n\nhello\tworld\n')).toBe(false);
  });

  it("reads a deck file that says #html:true as a table, unless its separator line is Anki's own, #separator:tab (Task 6)", () => {
    const head = (separator: string) => `#separator:${separator}\n#html:true\n#deck:Chem\n#columns:Term${separator === 'Pipe' ? '|' : '\t'}Meaning\n`;
    expect(isAnkiText(`${head('Pipe')}ester|**R**COOR\n`)).toBe(false);
    expect(isAnkiText(`${head('Tab')}ester\t**R**COOR\n`)).toBe(false);
    expect(isAnkiText(`${head('tab')}ester\t<b>R</b>COOR\n`)).toBe(true);
    expect(isAnkiText(`#separator:tab\n#html:false\n#columns:Term\tMeaning\nester\tRCOOR\n`)).toBe(false);
  });

  it("reads only Anki's shape as Anki's text: its own headers, and its export's lines or a column header (Task 6, S-I6)", () => {
    expect(isAnkiText('#separator:tab\n#html:false\nester\tRCOOR\n')).toBe(true);
    expect(isAnkiText('#separator:Pipe\n#tags column:3\nester|RCOOR|chem\n')).toBe(true);
    // Neither Anki's export lines nor a column header: the table reader says to add #columns.
    expect(isAnkiText('#separator:Tab\n#html:true\nester\t<b>R</b>COOR\n')).toBe(false);
    expect(isAnkiText('#,English,Hanzi\n1,hello,你好\n')).toBe(false);
    expect(isAnkiText('#deck:HSK 1\nEnglish|Hanzi\nhello|你好\n')).toBe(false);
    expect(isAnkiText('#separator:tab\n#html:true\n#colour:red\nester\tRCOOR\n')).toBe(false);
  });
});

describe('writeAnkiText', () => {
  it("writes Anki's headers, named columns, HTML fields and speech tags, then the app's headers, and quotes a field that opens with #", () => {
    expect(writeAnkiText(checkDeck())).toEqual({
      text: [
        '#separator:tab',
        '#html:true',
        '#deck:flashcards Anki check',
        '#columns:Front\tBack\tTags',
        '#tags column:3',
        '#key:Front',
        '#tts:zh-CN',
        '#directions:Front>Back; Back>Front',
        '你好\thello <strong>friend</strong>\thsk1 greeting',
        '谢谢\tthanks \\(x_1\\)\thsk1',
        '"#hashtag"\t井号\t',
        '茶\t[anki:tts lang=zh_CN]茶[/anki:tts]\thsk1',
        '',
      ].join('\n'),
      warnings: [],
    });
  });

  it("reads back as the same deck: the sample's line break, quotes, | and a leading = and # included (the Phase 3 start council, reliability 7)", () => {
    for (const deck of [checkDeck(), sampleDeck()]) {
      const written = writeAnkiText(deck);
      expect(written.warnings).toEqual([]);
      const read = readAnkiText(written.text, 'back.txt');
      expect(read.ok && read.decks.length).toBe(1);
      if (read.ok && read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(deck));
    }
  });

  it("names the first value that wouldn't come back as written", () => {
    const deck = structuredClone(checkDeck());
    const second = deck.cards[1];
    if (second) second.values.Back = '__strong__ and _em_';
    expect(writeAnkiText(deck).warnings).toEqual([{ line: 0, card: 1, message: "Card 2 (谢谢): its Back side doesn't read back the same." }]);
  });

  it("leaves out a tts setting that isn't a language tag, writing its tts: values as text, with a warning (security F1)", () => {
    const deck = structuredClone(checkDeck());
    deck.settings.tts = 'zh]<img src=x onerror=alert(document.title)>[x';
    const { text, warnings } = writeAnkiText(deck);
    expect(text).not.toContain('<img');
    expect(text).not.toMatch(/^#tts:/m);
    expect(text).toContain('茶\ttts:茶\thsk1');
    expect(warnings).toEqual([
      { line: 0, setting: 'tts', message: 'The deck\'s tts setting, "zh]<img src=x onerror=alert(document.title)>[x", isn\'t a language tag such as zh-CN, so it was left out, and its tts: values are written as text.' },
    ]);
  });

  it("escapes a deck's name and tags as every field is, and reads them back the same (the Task 5b standards review, I1)", () => {
    const deck = structuredClone(checkDeck());
    deck.settings.deck = '<img src=x onerror=alert(1)> & "q"';
    const first = deck.cards[0];
    if (first) first.tags = ['<b>x</b>', 'a&b'];
    const written = writeAnkiText(deck);
    expect(written.warnings).toEqual([]);
    expect(written.text).not.toContain('<img');
    expect(written.text).not.toContain('<b>');
    expect(written.text).toContain('#deck:&lt;img src=x onerror=alert(1)&gt; & &quot;q&quot;');
    expect(written.text).toContain('a&b');
    expect(written.text).not.toContain('&amp;');
    const read = readAnkiText(written.text, 'back.txt');
    expect(read.ok && read.decks.length).toBe(1);
    if (read.ok && read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(deck));
  });

  it('writes a bare & in a deck name or tag as it is, since Anki stores names literally (the Task 5b re-review, N1)', () => {
    const deck = structuredClone(checkDeck());
    deck.settings.deck = 'Math & Science';
    const first = deck.cards[0];
    if (first) first.tags = ['R&D'];
    const written = writeAnkiText(deck);
    expect(written.warnings).toEqual([]);
    expect(written.text).toContain('#deck:Math & Science');
    expect(written.text).toContain('R&D');
    const read = readAnkiText(written.text, 'back.txt');
    if (read.ok && read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(deck));
  });

  it('names a card whose first Anki field is empty, which Anki skips (the Task 5b standards review, I2)', () => {
    const deck = structuredClone(checkDeck());
    const second = deck.cards[1];
    if (second) second.values.Front = '';
    deck.settings.key = ['Back'];
    const { warnings } = writeAnkiText(deck);
    expect(warnings).toContainEqual({
      line: 0,
      card: 1,
      message: 'Card 2 (thanks $x_1$): its Front side is empty, and Anki skips a note whose first field is empty.',
    });
  });

  it("is Anki's text to isAnkiText, so Import reads it with the Anki reader", () => {
    expect(isAnkiText(writeAnkiText(checkDeck()).text)).toBe(true);
  });
});
