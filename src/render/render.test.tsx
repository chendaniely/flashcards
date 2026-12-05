// S06: every kind of side drawn as its kind; a relative URL resolves against the deck file, and
// media the store keeps is shown from the device.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../format';
import { FakeGitHub } from '../test/fake-github';
import { getMedia, mediaKey, putMedia, resetDb, type LoadedDeck } from '../store';
import { fetchDeckMedia, forgetMediaFailures } from './deckMedia';
import { SideValue } from './SideValue';

vi.mock('../store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../store')>();
  return { ...actual, putMedia: vi.fn(actual.putMedia) };
});

vi.mock('./smiles', () => ({
  drawSmiles: vi.fn(async (code: string) => {
    if (code === 'not-smiles') throw new Error('bad');
    return `<svg viewBox="0 0 10 10"><style>.element{}</style></svg>`;
  }),
}));

const deckFile = 'https://raw.githubusercontent.com/learner/decks/main/hsk1/chapter-1.txt';
const deck: Deck = {
  format: 'table',
  settings: { deck: 'HSK', sides: ['English', 'Hanzi'], key: ['Hanzi'], tts: 'zh-CN', directions: [{ prompt: 'English', reveal: ['Hanzi'] }] },
  cards: [],
};
const repo = { owner: 'learner', repo: 'decks', branch: 'main' };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const loaded: LoadedDeck = {
  id: 'learner/decks@main:hsk1/chapter-1.txt',
  repo,
  path: 'hsk1/chapter-1.txt',
  url: deckFile,
  sha: 'b1',
  media: { 'hsk1/media/cat.png': 'catsha', 'hsk1/audio/nihao.mp3': 'mp3sha' },
  deck,
  flagged: [],
  fetchedAt: '2026-11-30T00:00:00Z',
};

/** Play's note when online voices are off (Settings holds no). */
const NO_ONLINE = 'No on-device voice speaks zh-CN. Online voices are off: "Allow online voices" in Settings turns them on.';

beforeEach(async () => {
  await resetDb();
  forgetMediaFailures();
  Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:https://app/1'), configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
});

describe('S06: SideValue draws each kind of value', () => {
  it('tts: a Play button that speaks in the deck language, or says why it can\'t', async () => {
    const synth = { getVoices: () => [{ lang: 'zh-CN', localService: false, name: 'online' }], speak: vi.fn(), cancel: vi.fn() };
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    const { rerender } = render(<SideValue value="tts:你好" deck={loaded} />);
    await userEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByRole('status').textContent).toBe(NO_ONLINE);
    rerender(<SideValue value="tts:你好" deck={loaded} allowOnlineVoices />);
    await userEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });

  /** Chrome's speech: no voices listed until shortly after the page loads, then voiceschanged. */
  function lateVoices() {
    let voices: SpeechSynthesisVoice[] = [];
    const synth = Object.assign(new EventTarget(), { getVoices: () => voices, speak: vi.fn(), cancel: vi.fn() });
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    const arrive = () => {
      voices = [{ lang: 'zh-CN', localService: true, name: 'Tingting' } as SpeechSynthesisVoice];
      synth.dispatchEvent(new Event('voiceschanged'));
    };
    return { synth, arrive };
  }

  it('I2: Play before the browser has listed its voices waits for the list, then speaks, with no note', async () => {
    const { synth, arrive } = lateVoices();
    render(<SideValue value="tts:你好" deck={loaded} />);
    await userEvent.click(screen.getByRole('button', { name: 'Play' }));
    arrive();
    await waitFor(() => expect(synth.speak).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('I2: autoplay before the browser has listed its voices speaks once they are listed', async () => {
    const { synth, arrive } = lateVoices();
    render(<SideValue value="tts:你好" deck={loaded} autoplay />);
    arrive();
    await waitFor(() => expect(synth.speak).toHaveBeenCalledTimes(1));
  });

  describe('phase Q&A 1: the first Play with no on-device voice asks before using an online one', () => {
    function onlineOnly(local = false) {
      const synth = { getVoices: () => [{ lang: 'zh-CN', localService: local, name: 'Google 普通话' }], speak: vi.fn(), cancel: vi.fn() };
      vi.stubGlobal('speechSynthesis', synth);
      vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
      return synth;
    }
    const question = () => screen.queryByRole('group', { name: 'Allow online voices?' });

    it("asks, naming the side's text and who it goes to; yes is kept and speaks at once", async () => {
      const synth = onlineOnly();
      const answer = vi.fn();
      render(<SideValue value="tts:你好" deck={loaded} allowOnlineVoices={null} onOnlineVoices={answer} />);
      await userEvent.click(screen.getByRole('button', { name: 'Play' }));
      expect(question()?.textContent).toContain('sends this side\'s text (你好) to its maker, for example Google or Apple');
      expect(synth.speak).not.toHaveBeenCalled();
      await userEvent.click(within(question()!).getByRole('button', { name: 'Allow online voices' }));
      expect(answer).toHaveBeenCalledWith(true);
      expect(synth.speak).toHaveBeenCalledTimes(1);
      expect(question()).toBeNull();
    });

    it('no is kept, and the note says no on-device voice speaks it and where to change that', async () => {
      const synth = onlineOnly();
      const answer = vi.fn();
      const { rerender } = render(<SideValue value="tts:你好" deck={loaded} allowOnlineVoices={null} onOnlineVoices={answer} />);
      await userEvent.click(screen.getByRole('button', { name: 'Play' }));
      await userEvent.click(within(question()!).getByRole('button', { name: 'Keep to this device' }));
      expect(answer).toHaveBeenCalledWith(false);
      expect(screen.getByRole('status').textContent).toBe(NO_ONLINE);
      // Settings now holds no: Play says the same, and never asks again.
      rerender(<SideValue value="tts:你好" deck={loaded} allowOnlineVoices={false} onOnlineVoices={answer} />);
      await userEvent.click(screen.getByRole('button', { name: 'Play' }));
      expect(question()).toBeNull();
      expect(answer).toHaveBeenCalledTimes(1);
      expect(synth.speak).not.toHaveBeenCalled();
    });

    it('asks nothing when a voice on the device speaks the language, or when no voice at all does', async () => {
      const synth = onlineOnly(true);
      render(<SideValue value="tts:你好" deck={loaded} allowOnlineVoices={null} onOnlineVoices={vi.fn()} />);
      await userEvent.click(screen.getByRole('button', { name: 'Play' }));
      expect(synth.speak).toHaveBeenCalledTimes(1);
      expect(question()).toBeNull();
      vi.stubGlobal('speechSynthesis', { getVoices: () => [{ lang: 'en-US', localService: false, name: 'online English' }], speak: vi.fn(), cancel: vi.fn() });
      await userEvent.click(screen.getByRole('button', { name: 'Play' }));
      expect(question()).toBeNull();
      expect(screen.getByRole('status').textContent).toBe('No voice in this browser speaks zh-CN.');
    });

    it('autoplay never asks; once yes is kept, the side is spoken once, not again for the new setting', async () => {
      const synth = onlineOnly();
      const { rerender } = render(<SideValue value="tts:你好" deck={loaded} autoplay allowOnlineVoices={null} onOnlineVoices={vi.fn()} />);
      expect(question()).toBeNull();
      expect(synth.speak).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole('button', { name: 'Play' }));
      await userEvent.click(within(question()!).getByRole('button', { name: 'Allow online voices' }));
      rerender(<SideValue value="tts:你好" deck={loaded} autoplay allowOnlineVoices onOnlineVoices={vi.fn()} />);
      expect(synth.speak).toHaveBeenCalledTimes(1);
    });
  });

  // The deck's own media comes through the API: these two use the fake GitHub, and wait for it, so
  // no request reaches api.github.com or runs on into the next test (council security F8).
  it("[sound:]: the deck's own sound waits for the device's copy, never loading from its URL", async () => {
    const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/audio/nihao.mp3', bytes: Buffer.from([0x49, 0x44, 0x33, 4, 0, 0]) }] }] });
    vi.stubGlobal('fetch', fake.fetch);
    const { container } = render(<SideValue value="[sound:audio/nihao.mp3]" deck={loaded} />);
    const audio = container.querySelector('audio');
    expect(audio?.getAttribute('src')).toBeNull();
    expect(audio?.dataset.mediaPath).toBe('hsk1/audio/nihao.mp3');
    await waitFor(() => expect(audio?.getAttribute('src')).toBe('blob:https://app/1'));
    expect(fake.requests).toEqual(['/repos/learner/decks/contents/hsk1/audio/nihao.mp3?ref=main']);
  });

  it("an image at a full address loads from it; the deck's own image is held back", async () => {
    const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/media/cat.png', bytes: Buffer.from(PNG) }] }] });
    vi.stubGlobal('fetch', fake.fetch);
    render(<SideValue value="![a cat](https://example.org/cat.png) ![a dog](media/cat.png)" deck={loaded} />);
    expect(screen.getByRole('img', { name: 'a cat' }).getAttribute('src')).toBe('https://example.org/cat.png');
    expect(screen.getByRole('img', { name: 'a dog' }).getAttribute('src')).toBeNull();
    expect(screen.getByRole('img', { name: 'a dog' }).dataset.mediaKey).toBe('learner/decks@main:hsk1/media/cat.png#catsha');
    await waitFor(() => expect(screen.getByRole('img', { name: 'a dog' }).getAttribute('src')).toBe('blob:https://app/1'));
    expect(fake.requests).toEqual(['/repos/learner/decks/contents/hsk1/media/cat.png?ref=main']);
  });

  it('smiles: a drawn structure, or a message when it is not SMILES', async () => {
    render(<SideValue value="smiles:CCO" deck={loaded} />);
    expect(await screen.findByRole('img', { name: 'Structure drawn from the SMILES CCO' })).toBeTruthy();
    render(<SideValue value="smiles:not-smiles" deck={loaded} />);
    expect(await screen.findByText("Couldn't draw the SMILES not-smiles")).toBeTruthy();
  });

  it('R1: a value that fails to draw shows as its text with a note, and the rest of the page stays', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined); // React reports the caught error
    const broken = { ...loaded, deck: {} as Deck }; // a stored deck that lost its settings
    render(
      <>
        <p>beside it</p>
        <SideValue value="tts:你好" deck={broken} />
      </>,
    );
    expect(screen.getByText("This side couldn't be drawn, so it shows as plain text.")).toBeTruthy();
    expect(screen.getByText('tts:你好')).toBeTruthy();
    expect(screen.getByText('beside it')).toBeTruthy();
  });

  it('1 to 6 Hanzi: one 田字格 cell per character', () => {
    const { container } = render(<SideValue value="谢谢" deck={loaded} />);
    expect([...container.querySelectorAll('.tzg')].map((cell) => cell.textContent)).toEqual(['谢', '谢']);
  });

  it('a formula and a code block', () => {
    const { container } = render(<SideValue value={'$e^{i\\pi} + 1 = 0$\n\n```sql\nSELECT 1;\n```'} deck={loaded} />);
    expect(container.querySelector('.katex')).toBeTruthy();
    expect(container.querySelector('code.hljs.language-sql')).toBeTruthy();
  });

  it('S12: media the device keeps is shown from it, and a re-render keeps it', async () => {
    await putMedia(mediaKey(repo, 'hsk1/media/cat.png', 'catsha'), new Blob([PNG]));
    const { rerender } = render(<SideValue value="![a cat](media/cat.png)" deck={loaded} />);
    await waitFor(() => expect(screen.getByRole('img', { name: 'a cat' }).getAttribute('src')).toBe('blob:https://app/1'));
    // A re-render (the card revealing another side) keeps the device copy.
    rerender(<SideValue value="![a cat](media/cat.png)" deck={loaded} autoplay />);
    expect(screen.getByRole('img', { name: 'a cat' }).getAttribute('src')).toBe('blob:https://app/1');
  });

  it('G8: fetches a deck file through the API the first time it shows, keeps it, and shows an SVG as data:', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"/>';
    const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/media/dot.svg', text: svg }] }] });
    vi.stubGlobal('fetch', fake.fetch);
    const sha = fake.sha('learner', 'decks', 'hsk1/media/dot.svg') ?? '';
    const withSvg = { ...loaded, media: { 'hsk1/media/dot.svg': sha } };
    render(<SideValue value="![a dot](media/dot.svg)" deck={withSvg} />);
    await waitFor(() => expect(screen.getByRole('img', { name: 'a dot' }).getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,/));
    expect(fake.requests).toEqual(['/repos/learner/decks/contents/hsk1/media/dot.svg?ref=main']);
    expect((await getMedia(mediaKey(repo, 'hsk1/media/dot.svg', sha)))?.type).toBe('image/svg+xml');
  });

  it("G5: offline, a deck file never shown isn't there, and says so", async () => {
    vi.stubGlobal('navigator', { ...navigator, onLine: false });
    render(<SideValue value="![a cat](media/cat.png)" deck={loaded} />);
    const img = screen.getByRole('img', { name: 'a cat' });
    await waitFor(() => expect(img.classList.contains('media-missing')).toBe(true));
    expect(img.getAttribute('src')).toBeNull();
  });

  it("S3: a link climbing out of the repo is not the deck's media, and keeps its own URL", () => {
    render(<SideValue value="![elsewhere](../../../../other/repo/main/cat.png)" deck={loaded} />);
    const img = screen.getByRole('img', { name: 'elsewhere' });
    expect(img.dataset.mediaKey).toBeUndefined();
    expect(img.getAttribute('src')).toBe('https://raw.githubusercontent.com/other/repo/main/cat.png');
  });

  it('S12: a kept [sound:] file gets its device URL, and plays once it arrives when autoplay is on', async () => {
    await putMedia(mediaKey(repo, 'hsk1/audio/nihao.mp3', 'mp3sha'), new Blob([new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0])]));
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const quiet = render(<SideValue value="[sound:audio/nihao.mp3]" deck={loaded} />);
    await waitFor(() => expect(quiet.container.querySelector('audio')?.getAttribute('src')).toBe('blob:https://app/1'));
    expect(play).not.toHaveBeenCalled();
    quiet.unmount();
    const loud = render(<SideValue value="[sound:audio/nihao.mp3]" deck={loaded} autoplay />);
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(loud.container.querySelector('audio')?.getAttribute('src')).toBe('blob:https://app/1');
    play.mockRestore();
  });

  it('T15: a side whose sound changes plays the new sound once, never the old one again', async () => {
    await putMedia(mediaKey(repo, 'hsk1/audio/a.mp3', 'asha'), new Blob([new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0])]));
    await putMedia(mediaKey(repo, 'hsk1/audio/b.mp3', 'bsha'), new Blob([new Uint8Array([0x49, 0x44, 0x33, 4, 0, 1])]));
    let made = 0;
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => `blob:https://app/${(made += 1)}`), configurable: true });
    const played: (string | null)[] = [];
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      played.push(this.getAttribute('src'));
      return Promise.resolve();
    });
    const sounds = { ...loaded, media: { 'hsk1/audio/a.mp3': 'asha', 'hsk1/audio/b.mp3': 'bsha' } };
    const { rerender } = render(<SideValue value="[sound:audio/a.mp3]" deck={sounds} autoplay />);
    await waitFor(() => expect(played).toEqual(['blob:https://app/1']));
    rerender(<SideValue value="[sound:audio/b.mp3]" deck={sounds} autoplay />);
    await waitFor(() => expect(played).toContain('blob:https://app/2'));
    expect(played).toEqual(['blob:https://app/1', 'blob:https://app/2']);
  });

  it("a held sound already showing plays once when autoplay turns on at Practice's first tap, its URL kept", async () => {
    await putMedia(mediaKey(repo, 'hsk1/audio/nihao.mp3', 'mp3sha'), new Blob([new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0])]));
    let made = 0;
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => `blob:https://app/${(made += 1)}`), configurable: true });
    const played: (string | null)[] = [];
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      played.push(this.getAttribute('src'));
      return Promise.resolve();
    });
    // Practice draws the card with autoplay off, and turns it on at the first tap.
    const { container, rerender } = render(<SideValue value="[sound:audio/nihao.mp3]" deck={loaded} />);
    await waitFor(() => expect(container.querySelector('audio')?.getAttribute('src')).toBe('blob:https://app/1'));
    rerender(<SideValue value="[sound:audio/nihao.mp3]" deck={loaded} autoplay />);
    await new Promise((resolve) => setTimeout(resolve, 50)); // time for a second play to arrive, if one would
    expect(played).toEqual(['blob:https://app/1']);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    expect(container.querySelector('audio')?.getAttribute('src')).toBe('blob:https://app/1');
  });

  it('a held sound whose copy arrives after autoplay turned on plays once, when it arrives', async () => {
    await putMedia(mediaKey(repo, 'hsk1/audio/nihao.mp3', 'mp3sha'), new Blob([new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0])]));
    const played: (string | null)[] = [];
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      played.push(this.getAttribute('src'));
      return Promise.resolve();
    });
    const { container, rerender } = render(<SideValue value="[sound:audio/nihao.mp3]" deck={loaded} />);
    expect(container.querySelector('audio')?.getAttribute('src')).toBeNull();
    rerender(<SideValue value="[sound:audio/nihao.mp3]" deck={loaded} autoplay />);
    await waitFor(() => expect(played).toEqual(['blob:https://app/1']));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(played).toEqual(['blob:https://app/1']);
  });

  it('T15: an object URL made after the side is gone is revoked, not left behind', async () => {
    await putMedia(mediaKey(repo, 'hsk1/media/cat.png', 'catsha'), new Blob([PNG]));
    let unmount = () => {};
    // The side goes away while its URL is being made: the last moment the old code could leak it.
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => {
        unmount();
        return 'blob:https://app/late';
      }),
      configurable: true,
    });
    const shown = render(<SideValue value="![a cat](media/cat.png)" deck={loaded} />);
    unmount = shown.unmount;
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:https://app/late'));
  });

  it('a file that changed since the refresh is kept under the sha the deck names, and not fetched again', async () => {
    const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/media/dot.svg', text: '<svg xmlns="http://www.w3.org/2000/svg"/>' }] }] });
    vi.stubGlobal('fetch', fake.fetch);
    const stale = { ...loaded, media: { 'hsk1/media/dot.svg': 'oldsha' } };
    const first = render(<SideValue value="![a dot](media/dot.svg)" deck={stale} />);
    await waitFor(() => expect(first.container.querySelector('img')?.getAttribute('src')).toMatch(/^data:/));
    first.unmount();
    const second = render(<SideValue value="![a dot](media/dot.svg)" deck={stale} />);
    await waitFor(() => expect(second.container.querySelector('img')?.getAttribute('src')).toMatch(/^data:/));
    expect(fake.requests).toHaveLength(1);
    expect(await getMedia(mediaKey(repo, 'hsk1/media/dot.svg', 'oldsha'))).toBeTruthy();
  });

  it("S3: a ref whose key isn't the deck's own reads, fetches and keeps nothing, so one repo's deck can't fill another's media", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
    const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/media/dot.svg', text: svg }] }] });
    vi.stubGlobal('fetch', fake.fetch);
    const sha = fake.sha('learner', 'decks', 'hsk1/media/dot.svg') ?? '';
    const withSvg = { ...loaded, media: { 'hsk1/media/dot.svg': sha } };
    // A ref made for another repo's deck, at the same path and SHA.
    const foreign = { path: 'hsk1/media/dot.svg', key: mediaKey({ owner: 'other', repo: 'decks', branch: 'main' }, 'hsk1/media/dot.svg', sha) };
    expect(await fetchDeckMedia(withSvg, foreign)).toBeUndefined();
    expect(fake.requests).toEqual([]);
    expect(await getMedia(foreign.key)).toBeUndefined();
    // Nor is the other repo's kept file handed to this deck.
    await putMedia(foreign.key, new Blob([PNG]));
    expect(await fetchDeckMedia(withSvg, foreign)).toBeUndefined();
  });

  it('M4: a card redrawn for a settings change, or mounted again, while its media is on the way joins that fetch', async () => {
    const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/media/dot.svg', text: '<svg xmlns="http://www.w3.org/2000/svg"/>' }] }] });
    vi.stubGlobal('fetch', fake.fetch);
    const sha = fake.sha('learner', 'decks', 'hsk1/media/dot.svg') ?? '';
    const withSvg = { ...loaded, media: { 'hsk1/media/dot.svg': sha } };
    const first = render(<SideValue value="![a dot](media/dot.svg)" deck={withSvg} />);
    // Autoplay turns on (the first tap), then a study setting changes and the session mounts it again.
    first.rerender(<SideValue value="![a dot](media/dot.svg)" deck={withSvg} autoplay />);
    first.unmount();
    const second = render(<SideValue value="![a dot](media/dot.svg)" deck={withSvg} />);
    await waitFor(() => expect(second.container.querySelector('img')?.getAttribute('src')).toMatch(/^data:/));
    expect(fake.requests).toEqual(['/repos/learner/decks/contents/hsk1/media/dot.svg?ref=main']);
  });

  it('R6: once the browser has no room to keep a file, no file is fetched again this session, and each says why', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
    const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/media/a.svg', text: svg }, { path: 'hsk1/media/b.svg', text: svg }] }] });
    vi.stubGlobal('fetch', fake.fetch);
    vi.mocked(putMedia).mockRejectedValueOnce(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
    const full = { ...loaded, media: { 'hsk1/media/a.svg': 'asha', 'hsk1/media/b.svg': 'bsha' } };
    for (const value of ['![a](media/a.svg)', '![a](media/a.svg)', '![b](media/b.svg)']) {
      const shown = render(<SideValue value={value} deck={full} />);
      const img = shown.getByRole('img');
      await waitFor(() => expect(img.classList.contains('media-missing')).toBe(true));
      expect(img.title).toBe("This device's storage for the app is full, so no more pictures or sounds are kept this visit.");
      shown.unmount();
    }
    expect(fake.requests).toEqual(['/repos/learner/decks/contents/hsk1/media/a.svg?ref=main']);
  });

  it('a file refused by its bytes is not fetched again this session, and says why', async () => {
    const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/media/bad.png', text: '<html>not a picture</html>' }] }] });
    vi.stubGlobal('fetch', fake.fetch);
    const bad = { ...loaded, media: { 'hsk1/media/bad.png': 'badsha' } };
    for (let i = 0; i < 2; i++) {
      const shown = render(<SideValue value="![bad](media/bad.png)" deck={bad} />);
      await waitFor(() => expect(shown.getByRole('img', { name: 'bad' }).classList.contains('media-missing')).toBe(true));
      expect(shown.getByRole('img', { name: 'bad' }).title).toContain("isn't a picture or sound");
      expect(shown.getByRole('img', { name: 'bad' }).getAttribute('src')).toBeNull();
      shown.unmount();
    }
    expect(fake.requests).toHaveLength(1);
  });
});
