import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { encodePng, iconPixel } from './icons';

describe('the install icons', () => {
  it('are valid RGBA PNGs of the asked size', () => {
    const png = encodePng(192, 192, iconPixel(192));
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(png.subarray(12, 16).toString('ascii')).toBe('IHDR');
    expect(png.readUInt32BE(16)).toBe(192);
    expect(png.readUInt32BE(20)).toBe(192);
    const idatLength = png.readUInt32BE(33);
    expect(png.subarray(37, 41).toString('ascii')).toBe('IDAT');
    expect(inflateSync(png.subarray(41, 41 + idatLength)).length).toBe(192 * (1 + 192 * 4));
  });

  it('draw blue round a white grid square with a red border, inside the maskable safe zone', () => {
    const pixel = iconPixel(512);
    expect(pixel(10, 10)).toEqual([0x1e, 0x4f, 0x8f, 255]);
    expect(pixel(110, 256)).toEqual([0xcf, 0x4a, 0x42, 255]);
    expect(pixel(180, 180)).toEqual([255, 255, 255, 255]);
    expect(pixel(256, 140)).toEqual([0xcf, 0x4a, 0x42, 255]);
    expect(pixel(256, 125)).toEqual([255, 255, 255, 255]);
  });
});
