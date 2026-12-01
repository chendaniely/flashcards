import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadVoices, pickVoice, speak } from './speech';

const voice = (lang: string, localService: boolean, name = lang) => ({ lang, localService, name }) as SpeechSynthesisVoice;

class FakeUtterance {
  voice: SpeechSynthesisVoice | null = null;
  lang = '';
  rate = 1;
  constructor(public text: string) {}
}

function fakeSpeech(voices: SpeechSynthesisVoice[]) {
  const synth = {
    getVoices: () => voices,
    speak: vi.fn(),
    cancel: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  return synth;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('S59: tts: on a browser whose only Chinese voice is online', () => {
  it('says "no-voice" while "Allow online voices" is off, and speaks nothing', () => {
    const synth = fakeSpeech([voice('zh-CN', false, 'Google 普通话'), voice('en-US', true)]);
    expect(speak('你好', 'zh-CN', false)).toBe('no-voice');
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('speaks with the online voice once it is allowed', () => {
    const synth = fakeSpeech([voice('zh-CN', false, 'Google 普通话'), voice('en-US', true)]);
    expect(speak('你好', 'zh-CN', true)).toBe('spoken');
    const utterance = synth.speak.mock.calls[0][0] as FakeUtterance;
    expect(utterance.text).toBe('你好');
    expect(utterance.voice?.name).toBe('Google 普通话');
  });
});

describe('pickVoice', () => {
  it('prefers an exact on-device match, then the same language in another region', () => {
    expect(pickVoice([voice('zh-TW', true), voice('zh-CN', true)], 'zh-CN', false)?.lang).toBe('zh-CN');
    expect(pickVoice([voice('zh_TW', true)], 'zh-CN', false)?.lang).toBe('zh_TW');
  });

  it('never reads Mandarin with a Cantonese voice', () => {
    expect(pickVoice([voice('zh-HK', true)], 'zh-CN', false)).toBeNull();
    expect(pickVoice([voice('zh-HK', true)], 'zh-HK', false)?.lang).toBe('zh-HK');
  });
});

describe('speak and loadVoices without speech synthesis', () => {
  it('says "unsupported"', () => {
    vi.stubGlobal('speechSynthesis', undefined);
    expect(speak('你好', 'zh-CN', true)).toBe('unsupported');
  });

  it('waits for voices that load late', async () => {
    let listener: (() => void) | undefined;
    let voices: SpeechSynthesisVoice[] = [];
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => voices,
      addEventListener: (_: string, fn: () => void) => {
        listener = fn;
      },
      removeEventListener: vi.fn(),
    });
    const loading = loadVoices();
    voices = [voice('zh-CN', true)];
    listener?.();
    expect((await loading).map((v) => v.lang)).toEqual(['zh-CN']);
  });
});
