// tts: values, spoken by the browser's speech synthesis. On-device voices only, unless Settings'
// "Allow online voices" is on: some browsers' voices send the text to an online service. Until the
// learner has answered, the first Play that finds only an online voice asks (SideValue).

export type SpeakResult = 'spoken' | 'no-voice' | 'unsupported';

const norm = (tag: string): string => tag.replace(/_/g, '-').toLowerCase();

/** Cantonese voices, which would read Mandarin text wrongly: yue, or Chinese for Hong Kong or Macau. */
function isCantonese(tag: string): boolean {
  const parts = norm(tag).split('-');
  return parts[0] === 'yue' || (parts[0] === 'zh' && (parts.includes('hk') || parts.includes('mo')));
}

/**
 * The voice to speak `lang` with: an exact language match first, then one with the same primary
 * language (never a Cantonese voice for Mandarin). Voices that aren't on the device count only
 * when allowOnline is true.
 */
export function pickVoice(voices: readonly SpeechSynthesisVoice[], lang: string, allowOnline: boolean): SpeechSynthesisVoice | null {
  const want = norm(lang);
  const primary = want.split('-')[0];
  // On-device voices first, so allowing online voices never displaces one that is on the device.
  const usable = voices.filter((voice) => allowOnline || voice.localService).sort((a, b) => Number(b.localService) - Number(a.localService));
  return (
    usable.find((voice) => norm(voice.lang) === want) ??
    usable.find((voice) => {
      const tag = norm(voice.lang);
      if (primary === 'zh' && !isCantonese(want) && isCantonese(tag)) return false;
      return tag.split('-')[0] === primary;
    }) ??
    null
  );
}

/** Speaks text in lang. 'no-voice' when no allowed voice speaks it; 'unsupported' without speech. */
export function speak(text: string, lang: string, allowOnline: boolean): SpeakResult {
  const synth = globalThis.speechSynthesis;
  if (!synth || typeof globalThis.SpeechSynthesisUtterance === 'undefined') return 'unsupported';
  const voice = pickVoice(synth.getVoices(), lang, allowOnline);
  if (!voice) return 'no-voice';
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.85;
  synth.speak(utterance);
  return 'spoken';
}

/** Whether a voice speaks lang once online voices are allowed: after speak said 'no-voice', an online one. */
export function onlineVoiceSpeaks(lang: string): boolean {
  const synth = globalThis.speechSynthesis;
  return !!synth && pickVoice(synth.getVoices(), lang, true) !== null;
}

/**
 * Runs `then` once the browser has listed its voices: at once when it has (so a press still counts
 * as the learner's own gesture), otherwise after loadVoices. Chrome lists none until shortly after
 * the page loads, so speaking before that would say there is no voice on a device that has one.
 */
export function whenVoicesReady(then: () => void): void {
  const synth = globalThis.speechSynthesis;
  if (!synth || synth.getVoices().length > 0) then();
  else void loadVoices().then(then);
}

/** The device's voices, waiting (up to timeoutMs) for browsers that load them after the page. */
export function loadVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  const synth = globalThis.speechSynthesis;
  if (!synth) return Promise.resolve([]);
  const now = synth.getVoices();
  if (now.length > 0) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => {
      synth.removeEventListener('voiceschanged', done);
      clearTimeout(timer);
      resolve(synth.getVoices());
    };
    const timer = setTimeout(done, timeoutMs);
    synth.addEventListener('voiceschanged', done);
  });
}
