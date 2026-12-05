// Media files kept for offline study. Only pictures and sounds on one allowlist are kept, checked
// by their bytes, never by name or by the type a file claims (council S5); each is stored under a
// key naming where it came from (repo, branch, path and blob SHA; council S3).
import { isRepoMedia, type RepoRef } from '../github';
import { openDb } from './db';

/** The media types the app keeps, everywhere media is stored. */
export const MEDIA_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'] as const;

export type MediaType = (typeof MEDIA_TYPES)[number];

/** A file whose bytes aren't one of MEDIA_TYPES. */
export class MediaTypeError extends Error {
  constructor(key: string) {
    super(`${key} isn't a picture or sound the app keeps (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV).`);
    this.name = 'MediaTypeError';
  }
}

const AUDIO_BRANDS = ['M4A ', 'M4B ', 'M4P ', 'F4A ', 'F4B '];
const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte);
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** The media type a file's bytes show, or null when it isn't one the app keeps. */
export function sniffMediaType(bytes: Uint8Array): MediaType | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, ascii('GIF87a')) || startsWith(bytes, ascii('GIF89a'))) return 'image/gif';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WAVE'), 8)) return 'audio/wav';
  if (startsWith(bytes, ascii('OggS'))) return 'audio/ogg';
  if (startsWith(bytes, ascii('ftyp'), 4)) {
    // An MP4 container: audio brands only, so a video is refused.
    const brand = String.fromCharCode(...bytes.subarray(8, 12));
    return AUDIO_BRANDS.includes(brand) ? 'audio/mp4' : null;
  }
  if (startsWith(bytes, ascii('ID3')) || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)) return 'audio/mpeg';
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 1024)).replace(/^\uFEFF/, '').trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return 'image/svg+xml';
  return null;
}

/** Keeps a media file under its key (src/github's mediaKey or localMediaKey), typed by its bytes, and gives it back so typed; MediaTypeError for anything else. */
export async function putMedia(key: string, blob: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const type = sniffMediaType(bytes);
  if (!type) throw new MediaTypeError(key);
  await (await openDb()).put('media', { url: key, type, bytes });
  return new Blob([bytes], { type });
}

export async function getMedia(key: string): Promise<Blob | undefined> {
  const record = await (await openDb()).get('media', key);
  return record ? new Blob([record.bytes as Uint8Array<ArrayBuffer>], { type: record.type }) : undefined;
}

/**
 * Deletes the media kept for a repo, on the ref's branch or on every branch when it names none, the
 * repo in any case (src/github's isRepoMedia), so a repo the Library once spelled two ways leaves no
 * file behind. Reads keys only, in one transaction.
 */
export async function forgetMedia(repo: RepoRef): Promise<void> {
  const tx = (await openDb()).transaction('media', 'readwrite');
  for (const key of await tx.store.getAllKeys()) if (isRepoMedia(key, repo)) await tx.store.delete(key);
  await tx.done;
}

/**
 * Deletes the repo's media on every branch, the repo in any case (isRepoMedia, as forgetMedia),
 * except the keys in `keep` and a file kept under no SHA (named before a refresh saw it): a full
 * refresh's pruning (phase 1 end council, reliability 6). Reads keys only, in one transaction.
 * Returns how many files it deleted.
 */
export async function pruneMedia(repo: RepoRef, keep: Set<string>): Promise<number> {
  const tx = (await openDb()).transaction('media', 'readwrite');
  let removed = 0;
  for (const key of await tx.store.getAllKeys()) {
    if (!isRepoMedia(key, { owner: repo.owner, repo: repo.repo }) || keep.has(key) || !key.includes('#')) continue;
    await tx.store.delete(key);
    removed += 1;
  }
  await tx.done;
  return removed;
}
