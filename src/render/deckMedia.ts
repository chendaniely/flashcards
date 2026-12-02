// A deck's own media: the files its relative links name, beside the deck. They are fetched through
// GitHub's API the first time a card shows them, kept on the device under their media key, and
// shown from there, online or not (council G8, S3). Media at a full address is left to the browser.
import { decodePath, encodePath, FileTooLargeError, localMediaKey, mediaKey, NotFoundError, readBytes, repoPathFromRawUrl } from '../github';
import { getMedia, MediaTypeError, putMedia, type LoadedDeck } from '../store';
import { resolveUrl } from './classify';

/** The URL root of decks kept on this device only. `.invalid` never resolves, and SideValue never lets it load. */
export const LOCAL_MEDIA_ROOT = 'https://local.invalid/';

/** The URL a device-only deck's relative links resolve against. */
export function localDeckUrl(deckId: string, path: string): string {
  return `${LOCAL_MEDIA_ROOT}${encodeURIComponent(deckId)}/${encodePath(path)}`;
}

export interface DeckMediaRef {
  key: string;
  path: string;
}

/**
 * The media key and path for an absolute URL a deck names, when the URL is one of the deck's own
 * files: inside its repo branch (for a repo deck) or under its local root (for a device-only deck).
 * Null for anything else, a URL climbing into another repo included.
 */
export function deckMediaRef(deck: LoadedDeck, url: string): DeckMediaRef | null {
  if (deck.repo) {
    const branch = deck.repo.branch;
    if (!branch) return null;
    const path = repoPathFromRawUrl(url, { ...deck.repo, branch });
    return path ? { path, key: ownKey(deck, path) } : null;
  }
  const prefix = `${LOCAL_MEDIA_ROOT}${encodeURIComponent(deck.id)}/`;
  if (!url.startsWith(prefix)) return null;
  const path = decodePath(url.slice(prefix.length));
  return path ? { path, key: ownKey(deck, path) } : null;
}

/** The key a deck's own file is kept under: its repo's, with the SHA the deck names, or its device-only deck's. */
function ownKey(deck: LoadedDeck, path: string): string {
  return deck.repo ? mediaKey(deck.repo, path, deck.media?.[path] ?? null) : localMediaKey(deck.id, path);
}

/** A stored media file, from a link as the side writes it ("media/cat.png"). */
export async function getDeckMedia(deck: LoadedDeck, ref: string): Promise<Blob | undefined> {
  const url = resolveUrl(ref, deck.url);
  const found = url ? deckMediaRef(deck, url) : null;
  return found ? getMedia(found.key) : undefined;
}

const failures = new Map<string, string>();

const STORAGE_FULL = "This device's storage for the app is full, so no more pictures or sounds are kept this visit.";
/**
 * Set once the browser refuses to keep a file for lack of space: no file is fetched again this
 * session, since none could be kept, and each fetch spends one of GitHub's hourly requests (council
 * reliability 6).
 */
let storageFull = false;

/** Why a file was refused earlier this session (it is not fetched again), or undefined. */
export function mediaFailure(key: string): string | undefined {
  return failures.get(key);
}

/** The lookups (and fetches) under way, by media key. */
const pending = new Map<string, Promise<Blob | undefined>>();

/** Forgets the session's refusals, and stops joining lookups under way (tests: each starts afresh). */
export function forgetMediaFailures(): void {
  failures.clear();
  pending.clear();
  storageFull = false;
}

/**
 * The deck's media file: from the device if it's kept, otherwise (a repo deck, online, a file the
 * last refresh saw) fetched through the API, checked by its bytes, kept, and returned. Undefined
 * when it can't be had now. One lookup per media key at a time: a card drawn again while its file
 * is on the way (a settings change, a session restart) joins that lookup, so the file is fetched
 * once, not once per drawing (each fetch spends one of GitHub's hourly requests). The ref's key is
 * worked out from the deck again, never taken on trust: a ref made for another deck, or for an older
 * copy of this one, reads, fetches and keeps nothing, so one repo's deck can't fill another repo's
 * media (council S3).
 */
export function fetchDeckMedia(deck: LoadedDeck, ref: DeckMediaRef): Promise<Blob | undefined> {
  if (ref.key !== ownKey(deck, ref.path)) return Promise.resolve(undefined);
  const under = pending.get(ref.key);
  if (under) return under;
  const lookup = lookUpDeckMedia(deck, ref).finally(() => pending.delete(ref.key));
  pending.set(ref.key, lookup);
  return lookup;
}

async function lookUpDeckMedia(deck: LoadedDeck, ref: DeckMediaRef): Promise<Blob | undefined> {
  const kept = await getMedia(ref.key);
  if (kept) return kept;
  const branch = deck.repo?.branch;
  if (!deck.repo || !branch || deck.media?.[ref.path] === undefined) return undefined;
  if (failures.has(ref.key)) return undefined;
  if (storageFull) {
    failures.set(ref.key, STORAGE_FULL);
    return undefined;
  }
  if (globalThis.navigator?.onLine === false) return undefined;
  try {
    const { bytes } = await readBytes({ ...deck.repo, branch }, ref.path);
    // Kept under the key a showing looks up (the SHA the deck names; fetchDeckMedia checked it is the
    // deck's own), so a file that changed since the refresh is found next time rather than fetched on
    // every showing; putMedia gives it back typed, so it isn't read again (simplicity 10).
    return await putMedia(ref.key, new Blob([bytes as Uint8Array<ArrayBuffer>]));
  } catch (error) {
    // A refusal that would repeat is remembered; GitHub being unreachable or rate limited is not.
    if (error instanceof MediaTypeError || error instanceof FileTooLargeError || error instanceof NotFoundError) failures.set(ref.key, error.message);
    else if ((error as { name?: unknown } | null)?.name === 'QuotaExceededError') {
      storageFull = true;
      failures.set(ref.key, STORAGE_FULL);
    }
    return undefined;
  }
}

/** A URL to show a kept file from: a data: URL for SVG (never a blob: document), an object URL otherwise. */
export async function displayUrl(blob: Blob): Promise<{ url: string; revoke: boolean }> {
  if (blob.type !== 'image/svg+xml') return { url: URL.createObjectURL(blob), revoke: true };
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { url: `data:image/svg+xml;base64,${btoa(binary)}`, revoke: false };
}
