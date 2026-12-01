// Draws one side's value by its kind (docs/deck-format.md, "Side values"). Deck text reaches the
// DOM only as cleaned HTML from renderMarkdown or cleanSvg, or as React text. The deck's own media
// never loads from its URL: renderMarkdown holds its src back, and SideValue puts in a URL to the
// copy on the device, fetching it first if this is its first showing.
import 'katex/dist/katex.min.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LoadedDeck } from '../store';
import { classifyValue, resolveUrl, valueBody } from './classify';
import { deckMediaRef, displayUrl, fetchDeckMedia, mediaFailure } from './deckMedia';
import { ErrorBoundary } from './ErrorBoundary';
import { renderMarkdown, UNDRAWN } from './markdown';
import { drawSmiles } from './smiles';
import { onlineVoiceSpeaks, speak, whenVoicesReady, type SpeakResult } from './speech';

export interface SideValueProps {
  value: string;
  deck: LoadedDeck;
  /** Speak a tts: value, or play a sound, as soon as it is drawn. */
  autoplay?: boolean;
  /** Settings' "Allow online voices": null until the learner answers the first Play's question. */
  allowOnlineVoices?: boolean | null;
  /**
   * Keeps the answer when Play asks whether to allow online voices (phase Q&A item 1). Play asks only
   * when there is one: absent, as until the stored settings are read, it doesn't ask.
   */
  onOnlineVoices?(allow: boolean): void;
}

/** Play's note when it can't speak: online voices off or not yet allowed, no voice at all, or no speech. */
function speechNote(result: Exclude<SpeakResult, 'spoken'>, lang: string, allowOnline: boolean | null): string {
  if (result === 'unsupported') return "This browser can't speak text.";
  if (allowOnline === false) return `No on-device voice speaks ${lang}. Online voices are off: "Allow online voices" in Settings turns them on.`;
  if (allowOnline === null && onlineVoiceSpeaks(lang)) return `No on-device voice speaks ${lang}.`;
  return `No voice in this browser speaks ${lang}.`;
}

function currentTheme(): 'light' | 'dark' {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Puts a URL to the device's copy into every held media element; marks the ones it can't have yet. */
function useDeckMedia(box: React.RefObject<HTMLElement | null>, deck: LoadedDeck, key: string, autoplay: boolean) {
  // Read when a sound's copy arrives, so autoplay turning on (Practice's first tap) doesn't fetch
  // the media again and play a sound that is already there a second time; DrawnValue plays that one.
  const autoplaying = useRef(autoplay);
  useEffect(() => {
    autoplaying.current = autoplay;
  }, [autoplay]);
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const made: string[] = [];
    let cancelled = false;
    for (const element of root.querySelectorAll<HTMLElement>('[data-media-key]')) {
      const ref = { key: element.dataset.mediaKey ?? '', path: element.dataset.mediaPath ?? '' };
      void fetchDeckMedia(deck, ref).then(async (blob) => {
        if (cancelled) return;
        if (!blob) {
          element.classList.add('media-missing');
          element.title = mediaFailure(ref.key) ?? 'Not on this device yet: it is kept the first time it shows while online.';
          return;
        }
        const shown = await displayUrl(blob);
        if (cancelled) {
          // The side went away while its URL was made: the cleanup has run, so revoke it here.
          if (shown.revoke) URL.revokeObjectURL(shown.url);
          return;
        }
        if (shown.revoke) made.push(shown.url);
        element.setAttribute('src', shown.url);
        // The deck's own sound has no src until now, so autoplay starts here.
        if (autoplaying.current && element instanceof HTMLAudioElement) void element.play().catch(() => undefined);
      });
    }
    return () => {
      cancelled = true;
      for (const url of made) URL.revokeObjectURL(url);
    };
  }, [box, deck, key]);
}

interface SpeechProps {
  text: string;
  lang: string;
  autoplay: boolean;
  allowOnlineVoices: boolean | null;
  onOnlineVoices?(allow: boolean): void;
}

function Speech({ text, lang, autoplay, allowOnlineVoices, onOnlineVoices }: SpeechProps) {
  const [note, setNote] = useState('');
  const [asking, setAsking] = useState(false);
  // Autoplay reads the setting without re-running for it: answering the question speaks already.
  const allowed = useRef(allowOnlineVoices === true);
  useEffect(() => {
    allowed.current = allowOnlineVoices === true;
  }, [allowOnlineVoices]);

  // Both wait for the browser's voice list (whenVoicesReady), so a first Play doesn't say no voice exists.
  const say = (allowOnline: boolean | null) =>
    whenVoicesReady(() => {
      const result = speak(text, lang, allowOnline === true);
      // Not yet decided, and only an online voice speaks it: ask before sending the text anywhere.
      const ask = result === 'no-voice' && allowOnline === null && onOnlineVoices !== undefined && onlineVoiceSpeaks(lang);
      setAsking(ask);
      setNote(result === 'spoken' || ask ? '' : speechNote(result, lang, allowOnline));
    });
  const answer = (allow: boolean) => {
    setAsking(false);
    onOnlineVoices?.(allow);
    say(allow);
  };
  // Autoplay stays quiet when it can't speak, and never asks; pressing Play says why, or asks.
  useEffect(() => {
    if (!autoplay) return;
    let cancelled = false;
    whenVoicesReady(() => {
      if (!cancelled) speak(text, lang, allowed.current);
    });
    return () => {
      cancelled = true;
    };
  }, [autoplay, text, lang]);
  return (
    <>
      <button
        type="button"
        className="play"
        onClick={(event) => {
          event.stopPropagation();
          say(allowOnlineVoices);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
        </svg>
        <span>Play</span>
      </button>
      {asking && allowOnlineVoices === null && (
        // A tap on the question doesn't turn the card.
        <div className="ask" role="group" aria-label="Allow online voices?" onClick={(event) => event.stopPropagation()}>
          <p>
            {`No voice on this device speaks ${lang}, but an online one does. To use it, your browser sends this side's text (${text}) to its maker, for example Google or Apple, to be spoken. Allow online voices? Settings keeps the answer, and can change it.`}
          </p>
          <div className="row">
            <button type="button" className="btn primary" onClick={() => answer(true)}>
              Allow online voices
            </button>
            <button type="button" className="btn" onClick={() => answer(false)}>
              Keep to this device
            </button>
          </div>
        </div>
      )}
      {note && <p className="note" role="status">{note}</p>}
    </>
  );
}

function Smiles({ code }: { code: string }) {
  const [drawn, setDrawn] = useState<{ code: string; svg: string | null; reason?: string } | null>(null);
  const markup = useMemo(() => ({ __html: drawn?.svg ?? '' }), [drawn]);
  useEffect(() => {
    let cancelled = false;
    drawSmiles(code, currentTheme()).then(
      (svg) => !cancelled && setDrawn({ code, svg }),
      (error: unknown) => !cancelled && setDrawn({ code, svg: null, reason: error instanceof Error ? error.message : undefined }),
    );
    return () => {
      cancelled = true;
    };
  }, [code]);
  if (!drawn || drawn.code !== code) return <code className="smiles-source">{code}</code>;
  if (drawn.svg === null) {
    // drawSmiles refuses a value over 400 characters, or over its ring-closure digits (Task 12): its message says why.
    return (
      <p className="note">
        {`Couldn't draw the SMILES ${code}`}
        {drawn.reason ? <span className="note-reason">{` (${drawn.reason})`}</span> : null}
      </p>
    );
  }
  return <div className="smiles-drawing" role="img" aria-label={`Structure drawn from the SMILES ${code}`} dangerouslySetInnerHTML={markup} />;
}

/**
 * One side's value, drawn as its kind. If drawing it throws, the value shows as its own text with a
 * note, and the card and the page around it stay (council reliability 1).
 */
export function SideValue(props: SideValueProps) {
  return (
    <ErrorBoundary resetKey={props.value} fallback={<ValueAsText value={props.value} />}>
      <DrawnValue {...props} />
    </ErrorBoundary>
  );
}

function ValueAsText({ value }: { value: string }) {
  return (
    <div className="value v-text">
      <p className="note">{UNDRAWN}</p>
      <p className="plain">{value}</p>
    </div>
  );
}

function DrawnValue({ value, deck, autoplay = false, allowOnlineVoices = false, onOnlineVoices }: SideValueProps) {
  const box = useRef<HTMLDivElement>(null);
  const kind = classifyValue(value);
  const body = valueBody(value);
  const html = useMemo(() => (kind === 'markdown' ? renderMarkdown(value, deck.url, (url) => deckMediaRef(deck, url)) : ''), [kind, value, deck]);
  // One object per html: React re-sets innerHTML whenever this prop is a new object, which would
  // undo the media URLs on every re-render.
  const markup = useMemo(() => ({ __html: html }), [html]);
  const soundUrl = kind === 'sound' ? resolveUrl(body, deck.url) : '';
  const soundRef = soundUrl ? deckMediaRef(deck, soundUrl) : null;
  useDeckMedia(box, deck, `${kind}:${html}:${soundUrl}`, autoplay);

  useEffect(() => {
    if (!autoplay || kind !== 'sound') return;
    // A held sound has no src yet; useDeckMedia plays it once the device copy arrives.
    const audio = box.current?.querySelector('audio');
    if (audio?.hasAttribute('src')) void audio.play().catch(() => undefined);
  }, [autoplay, kind, soundUrl]);

  return (
    <div className={`value v-${kind}`} ref={box}>
      {kind === 'tts' && (
        <Speech text={body} lang={deck.deck.settings.tts ?? 'en'} autoplay={autoplay} allowOnlineVoices={allowOnlineVoices} onOnlineVoices={onOnlineVoices} />
      )}
      {/* Keyed by its URL: a new sound gets a new element, so the old one's src (set outside React)
          can't play again when autoplay starts the new one (Task 15's Minor). */}
      {kind === 'sound' &&
        (soundRef ? (
          <audio key={soundUrl} controls preload="none" data-media-key={soundRef.key} data-media-path={soundRef.path} />
        ) : soundUrl ? (
          <audio key={soundUrl} controls preload="none" src={soundUrl} />
        ) : (
          <p className="note">{`Can't play ${body}: use an https address or a path beside the deck.`}</p>
        ))}
      {kind === 'smiles' && <Smiles code={body} />}
      {kind === 'hanzi' && (
        <span className="hanzi-grid" lang="zh">
          {[...body].map((character, index) => (
            <span className="tzg" key={index}>
              {character}
            </span>
          ))}
        </span>
      )}
      {kind === 'markdown' && <div className="md" dangerouslySetInnerHTML={markup} />}
    </div>
  );
}
