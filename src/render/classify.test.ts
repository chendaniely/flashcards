import { describe, expect, it } from 'vitest';
import { classifyValue, mediaRefs, resolveUrl, valueBody } from './classify';

describe('classifyValue', () => {
  it.each([
    ['tts:你好', 'tts'],
    ['TTS: 谢谢', 'tts'],
    ['[sound:audio/nihao.mp3]', 'sound'],
    ['smiles:CC(=O)O.OCC>>CC(=O)OCC.O', 'smiles'],
    ['茶', 'hanzi'],
    ['中华人民共和', 'hanzi'],
    ['中华人民共和国', 'markdown'],
    ['你好！', 'markdown'],
    ['nǐ hǎo', 'markdown'],
    ['$\\sigma(z)$', 'markdown'],
    ['![a cat](media/cat.png)', 'markdown'],
  ])('%s is %s', (value, kind) => {
    expect(classifyValue(value)).toBe(kind);
  });

  it('gives the body after the prefix', () => {
    expect(valueBody('tts: 你好')).toBe('你好');
    expect(valueBody('[sound:a b.mp3]')).toBe('a b.mp3');
    expect(valueBody('smiles:CCO')).toBe('CCO');
  });
});

describe('resolveUrl', () => {
  const deck = 'https://raw.githubusercontent.com/learner/decks/main/hsk1/chapter-3.txt';

  it('S06: resolves a relative URL against the deck file', () => {
    expect(resolveUrl('audio/nihao.mp3', deck)).toBe('https://raw.githubusercontent.com/learner/decks/main/hsk1/audio/nihao.mp3');
    expect(resolveUrl('../shared/bell.mp3', deck)).toBe('https://raw.githubusercontent.com/learner/decks/main/shared/bell.mp3');
  });

  it('keeps a full https address and drops every other scheme', () => {
    expect(resolveUrl('https://example.org/cat.png', deck)).toBe('https://example.org/cat.png');
    expect(resolveUrl('http://example.org/cat.png', deck)).toBe('');
    expect(resolveUrl('javascript:alert(1)', deck)).toBe('');
    expect(resolveUrl('JavaScript:alert(1)', deck)).toBe('');
    expect(resolveUrl('data:image/png;base64,AAAA', deck)).toBe('');
    expect(resolveUrl('', deck)).toBe('');
  });

  it('S4: resolves first, so control characters and backslashes hide nothing', () => {
    expect(resolveUrl('java\tscript:alert(1)', deck)).toBe('');
    expect(resolveUrl('java\nscript:alert(1)', deck)).toBe('');
    expect(resolveUrl('\u0001javascript:alert(1)', deck)).toBe('');
    expect(resolveUrl(' \u0000data:text/html,x', deck)).toBe('');
    expect(resolveUrl('htt\tp://example.org/x.png', deck)).toBe('');
    // A backslash or // start is another https host: allowed as a picture, never as the deck's own file.
    expect(resolveUrl('\\\\evil.example/x.png', deck)).toBe('https://evil.example/x.png');
    expect(resolveUrl('//evil.example/x.png', deck)).toBe('https://evil.example/x.png');
  });

  it("drops a relative path when the deck isn't https and isn't on the app's site", () => {
    expect(resolveUrl('media/x.png', 'http://example.org/deck.txt')).toBe('');
  });

  it("resolves a built-in deck's relative path against the site", () => {
    const site = `${window.location.origin}/flashcards/decks/ml/ml-concepts.md`;
    expect(resolveUrl('media/sigmoid.svg', site)).toBe(`${window.location.origin}/flashcards/decks/ml/media/sigmoid.svg`);
    // Only the app's own http(s) origin: not another host, not a blob: URL.
    expect(resolveUrl('http://evil.example/x.png', site)).toBe('');
    expect(resolveUrl('\\\\evil.example/x.png', site)).toBe('');
    expect(resolveUrl(`blob:${window.location.origin}/x`, site)).toBe('');
  });

  it('fails closed when the deck URL does not parse', () => {
    expect(resolveUrl('media/x.png', 'not a url')).toBe('');
    expect(resolveUrl('https://example.org/x.png', 'not a url')).toBe('');
  });
});

describe('mediaRefs', () => {
  it('lists the images and sounds a value names, unresolved, once each', () => {
    expect(mediaRefs('[sound:audio/nihao.mp3]')).toEqual(['audio/nihao.mp3']);
    expect(mediaRefs('See ![cat](media/cat.png "a cat") and ![](<media/dog 2.png>) and ![cat](media/cat.png)')).toEqual([
      'media/cat.png',
      'media/dog 2.png',
    ]);
    expect(mediaRefs('<img alt="x" src="media/x.png"><audio src=\'a.mp3\'></audio>')).toEqual(['media/x.png', 'a.mp3']);
    expect(mediaRefs('plain text')).toEqual([]);
  });

  it('stays fast on a value built to make a regex backtrack', () => {
    const start = performance.now();
    for (const unit of ['![', '![](<', '![](a', '<img ']) mediaRefs(unit.repeat(2_000_000 / unit.length));
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
