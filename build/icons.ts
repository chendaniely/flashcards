// The app's install icons, drawn as PNGs when the site is built, so the repo holds no binary
// file: a white 田字格 square (red border, dashed red cross) on the app's blue.
import { crc32, deflateSync } from 'node:zlib';
import type { Plugin } from 'vite';

type Rgba = [number, number, number, number];

const BLUE: Rgba = [0x1e, 0x4f, 0x8f, 255];
const WHITE: Rgba = [255, 255, 255, 255];
const RED: Rgba = [0xcf, 0x4a, 0x42, 255];

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** An RGBA PNG of width × height, one pixel colour at a time. */
export function encodePng(width: number, height: number, pixel: (x: number, y: number) => Rgba): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA, no interlace
  const rows = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const start = y * (1 + width * 4);
    rows[start] = 0; // filter: none
    for (let x = 0; x < width; x += 1) rows.set(pixel(x, y), start + 1 + x * 4);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

/** The icon's colour at (x, y): the grid square spans the middle 60%, inside a maskable safe zone. */
export function iconPixel(size: number): (x: number, y: number) => Rgba {
  const lo = Math.round(size * 0.2);
  const hi = size - lo;
  const border = Math.max(2, Math.round(size * 0.035));
  const line = Math.max(1, Math.round(size * 0.012));
  const dash = Math.max(2, Math.round(size * 0.03));
  const mid = size / 2;
  return (x, y) => {
    if (x < lo || x >= hi || y < lo || y >= hi) return BLUE;
    if (x < lo + border || x >= hi - border || y < lo + border || y >= hi - border) return RED;
    const onVertical = Math.abs(x + 0.5 - mid) <= line && Math.floor((y - lo) / dash) % 2 === 0;
    const onHorizontal = Math.abs(y + 0.5 - mid) <= line && Math.floor((x - lo) / dash) % 2 === 0;
    return onVertical || onHorizontal ? RED : WHITE;
  };
}

export const ICONS: { fileName: string; size: number }[] = [
  { fileName: 'icons/icon-192.png', size: 192 },
  { fileName: 'icons/icon-512.png', size: 512 },
  { fileName: 'icons/apple-touch-icon.png', size: 180 },
];

/** Emits the icons into the build, where the manifest and the service worker find them. */
export function appIcons(): Plugin {
  return {
    name: 'app-icons',
    apply: 'build',
    generateBundle() {
      for (const icon of ICONS) this.emitFile({ type: 'asset', fileName: icon.fileName, source: encodePng(icon.size, icon.size, iconPixel(icon.size)) });
    },
  };
}
