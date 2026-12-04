import { describe, expect, it } from 'vitest';
import {
  decodePath,
  deckId,
  deckKey,
  deckPathOf,
  deckRepoOf,
  encodePath,
  entryKey,
  isDeckId,
  isLocalName,
  isRepoMedia,
  localDeckId,
  localMediaKey,
  MAX_LOCAL_NAME,
  mediaKey,
  mediaPrefixes,
  repoApiPath,
  repoKey,
  repoName,
  repoPrefix,
  safeBranch,
  safeSegments,
  sameRepo,
} from './ref';

describe('one home for repo ids, keys and paths (phase 1 end council, simplicity 2)', () => {
  it('names a repo as written, compares it in any case, and keys answers by it in lower case', () => {
    expect(repoName({ owner: 'Deck-Owner', repo: 'Decks' })).toBe('Deck-Owner/Decks');
    expect(repoKey({ owner: 'Deck-Owner', repo: 'Decks' })).toBe('deck-owner/decks');
    expect(sameRepo({ owner: 'Deck-Owner', repo: 'Decks' }, { owner: 'deck-owner', repo: 'decks', branch: 'main' })).toBe(true);
    expect(sameRepo({ owner: 'deck-owner', repo: 'decks' }, { owner: 'deck-owner', repo: 'decks-2' })).toBe(false);
    expect(repoApiPath({ owner: 'deck-owner', repo: 'my decks' })).toBe('/repos/deck-owner/my%20decks');
  });

  it("builds deck ids as written, and reads an id's path back", () => {
    const ref = { owner: 'Learner', repo: 'chinese' };
    expect(repoPrefix(ref, 'main')).toBe('Learner/chinese@main:');
    expect(deckId(ref, 'feature/x', 'hsk1/ch3.txt')).toBe('Learner/chinese@feature/x:hsk1/ch3.txt');
    expect(localDeckId('words.csv')).toBe('local:words.csv');
    expect(deckPathOf('Learner/chinese@feature/x:hsk1/ch3.txt')).toBe('hsk1/ch3.txt');
    expect(deckPathOf('local:words.csv')).toBe('words.csv');
  });

  it("reads a deck id's repo and branch back, as written; none for a deck on this device only (Task 9's review, standards I1)", () => {
    expect(deckRepoOf(deckId({ owner: 'Learner', repo: 'chinese.v2' }, 'feature/x', 'a@b:c/ch3.txt'))).toEqual({ owner: 'Learner', repo: 'chinese.v2', branch: 'feature/x' });
    expect(deckRepoOf(localDeckId('words.csv'))).toBeNull();
    expect(deckRepoOf(localDeckId('a/b@main:c.csv'))).toBeNull();
  });

  it("keys a deck by its id, the repo in any case, the branch and path as written (Task 9a's review, standards I4)", () => {
    expect(deckKey('Learner/Chinese@main:hsk1/Ch3.txt')).toBe('learner/chinese@main:hsk1/Ch3.txt');
    expect(deckKey('learner/chinese@main:hsk1/Ch3.txt')).toBe(deckKey('LEARNER/chinese@main:hsk1/Ch3.txt'));
    expect(deckKey('learner/chinese@Main:hsk1/Ch3.txt')).not.toBe(deckKey('learner/chinese@main:hsk1/Ch3.txt'));
    expect(deckKey('learner/chinese@main:hsk1/ch3.txt')).not.toBe(deckKey('learner/chinese@main:hsk1/Ch3.txt'));
    expect(deckKey(localDeckId('Words.csv'))).toBe('local:Words.csv');
  });

  it('knows a deck id this app could have made from any other text (Task 9a\'s review, standards I5)', () => {
    for (const id of [deckId({ owner: 'Learner', repo: 'chinese.v2' }, 'feature/x', 'a@b:c/ch3.txt'), localDeckId('words.csv'), localDeckId('my deck: 2.txt')]) expect(isDeckId(id)).toBe(true);
    for (const id of ['', 'local:', '=HYPERLINK("https://example.invalid/","x")', 'learner/chinese@main:', 'learner/chinese@main:../x.txt', 'learner/chinese@a..b/../c:x.txt', '-learner/chinese@main:x.txt', 'learner/chi nese@main:x.txt', 'learner/..@main:x.txt', 'learner/chinese@main:a\\b.txt']) {
      expect(isDeckId(id)).toBe(false);
    }
  });

  it("holds a local: deck id to the names the app makes: a safeSegments path of at most MAX_LOCAL_NAME characters (the Phase 2 end council's security F1)", () => {
    expect(MAX_LOCAL_NAME).toBe(1_000);
    for (const name of ['pasted-1.txt', 'languages/chinese.txt', 'my deck.txt', `${'x'.repeat(MAX_LOCAL_NAME - 4)}.txt`]) {
      expect(isLocalName(name)).toBe(true);
      expect(isDeckId(localDeckId(name))).toBe(true);
    }
    for (const name of ['', 'a\tb.txt', 'a\nb.txt', 'nul\u0000.txt', '../x.txt', 'a/./b.txt', 'a//b.txt', 'notes/', 'a\\b.txt', `${'x'.repeat(MAX_LOCAL_NAME - 3)}.txt`]) {
      expect(isLocalName(name)).toBe(false);
      expect(isDeckId(localDeckId(name))).toBe(false);
    }
  });

  it("refuses a C0 or C1 control character, and every mark or override that turns the text's direction, so a name can't reorder what the Library shows after it (the wave 4a reviews: spec M3, standards M3)", () => {
    const controls = ['\u007f', '\u0080', '\u0085', '\u009f'];
    const direction = ['؜', '‎', '‏', '‪', '‫', '‬', '‭', '‮', '⁦', '⁧', '⁨', '⁩'];
    for (const char of [...controls, ...direction]) {
      expect(isLocalName(`a${char}b.txt`)).toBe(false);
      expect(isDeckId(localDeckId(`a${char}b.txt`))).toBe(false);
    }
    expect(isLocalName('‮txt.exe')).toBe(false);
    // Other text, right-to-left scripts and joiners included, is a name.
    for (const name of ['قاموس.txt', 'עברית.txt', 'emoji 👩‍🔬.txt', 'é.txt']) expect(isLocalName(name)).toBe(true);
  });

  it('keys a Library entry by its repo in any case, and its branch and folder as typed', () => {
    expect(entryKey({ owner: 'Learner', repo: 'Chinese', branch: 'main', folder: 'hsk1' })).toBe('learner/chinese@main:hsk1');
    expect(entryKey({ owner: 'learner', repo: 'chinese' })).toBe('learner/chinese@:');
    expect(entryKey({ owner: 'learner', repo: 'chinese', branch: 'Main' })).not.toBe(entryKey({ owner: 'learner', repo: 'chinese', branch: 'main' }));
  });

  it("keys media by repo, branch, path and sha, or by local deck, and gives a repo's key ranges", () => {
    const repo = { owner: 'learner', repo: 'decks', branch: 'main' };
    expect(mediaKey(repo, 'hsk1/a b.mp3', 'abc')).toBe('learner/decks@main:hsk1/a%20b.mp3#abc');
    expect(mediaKey(repo, 'a.png', null)).toBe('learner/decks@main:a.png');
    expect(localMediaKey('local:pasted.txt', 'media/cat.png')).toBe('local:local:pasted.txt:media/cat.png');
    expect(mediaPrefixes(repo)).toEqual(['learner/decks@main:']);
    expect(mediaPrefixes({ owner: 'learner', repo: 'decks' })).toEqual(['learner/decks:', 'learner/decks@']);
  });

  it("tells a repo's media keys, the repo in any case and the branch as written, from every other repo's", () => {
    const key = mediaKey({ owner: 'Learner', repo: 'Decks', branch: 'main' }, 'a b.png', 'abc');
    expect(isRepoMedia(key, { owner: 'learner', repo: 'decks' })).toBe(true);
    expect(isRepoMedia(key, { owner: 'learner', repo: 'decks', branch: 'main' })).toBe(true);
    expect(isRepoMedia(key, { owner: 'learner', repo: 'decks', branch: 'Main' })).toBe(false);
    expect(isRepoMedia(key, { owner: 'learner', repo: 'decks', branch: 'dev' })).toBe(false);
    expect(isRepoMedia(key, { owner: 'learner', repo: 'dec' })).toBe(false);
    expect(isRepoMedia(mediaKey({ owner: 'learner', repo: 'decks-2', branch: 'main' }, 'a.png', null), { owner: 'learner', repo: 'decks' })).toBe(false);
    expect(isRepoMedia(localMediaKey('local:decks.txt', 'a.png'), { owner: 'learner', repo: 'decks' })).toBe(false);
  });

  it('encodes a path segment by segment, and decodes one back only when no segment climbs', () => {
    expect(encodePath('hsk 1/猫.svg')).toBe('hsk%201/%E7%8C%AB.svg');
    expect(decodePath('hsk%201/%E7%8C%AB.svg?raw=1#top')).toBe('hsk 1/猫.svg');
    for (const climbing of ['../x', 'a/%2e%2e/x', 'a//b', '', 'a/./b', 'a%5Cb', '%E0%A4%A']) expect(decodePath(climbing)).toBeNull();
  });

  it('one rule for a path a learner types: no empty, . or .. segment, backslash or control character', () => {
    expect(safeSegments('hsk1/chapter-3')).toBe(true);
    expect(safeSegments('feature/x')).toBe(true);
    for (const bad of ['', 'a//b', './a', 'a/..', 'a\\b', 'a\tb', 'a\u007fb']) expect(safeSegments(bad)).toBe(false);
  });

  it('a branch is a safe path with no ":", which git forbids in a ref and ids and entry keys use as a separator (standards M5)', () => {
    expect(safeBranch('main')).toBe(true);
    expect(safeBranch('feature/x')).toBe(true);
    for (const bad of ['a:b', ':', 'a/..', 'a\\b', '']) expect(safeBranch(bad)).toBe(false);
  });
});
