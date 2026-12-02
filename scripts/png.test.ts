import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { makePngChunk } from "./apng";
import { decodePng, encodeGrayscalePng, resizeRgbaBilinear, rgbaToSepiaIndexed } from "./png";

function buildRgbPngWithFilter(
  width: number,
  height: number,
  rgb: Uint8Array,
  filterType: 0 | 1 | 2 | 3 | 4,
): Uint8Array {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width, false);
  view.setUint32(4, height, false);
  ihdr[8] = 8;
  ihdr[9] = 2;

  const bpp = 3;
  const rowBytes = width * bpp;
  const raw = new Uint8Array(height * (rowBytes + 1));

  const paeth = (a: number, b: number, c: number) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };

  for (let y = 0; y < height; y += 1) {
    const rawRow = y * (rowBytes + 1);
    raw[rawRow] = filterType;
    const rowIn = y * rowBytes;
    const prevRowIn = (y - 1) * rowBytes;
    for (let x = 0; x < rowBytes; x += 1) {
      const cur = rgb[rowIn + x];
      const a = x >= bpp ? rgb[rowIn + x - bpp] : 0;
      const b = y > 0 ? rgb[prevRowIn + x] : 0;
      const c = y > 0 && x >= bpp ? rgb[prevRowIn + x - bpp] : 0;
      let encoded = cur;
      if (filterType === 1) encoded = (cur - a) & 0xff;
      else if (filterType === 2) encoded = (cur - b) & 0xff;
      else if (filterType === 3) encoded = (cur - ((a + b) >> 1)) & 0xff;
      else if (filterType === 4) encoded = (cur - paeth(a, b, c)) & 0xff;
      raw[rawRow + 1 + x] = encoded;
    }
  }

  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrChunk = makePngChunk("IHDR", ihdr);
  const idatChunk = makePngChunk("IDAT", new Uint8Array(deflateSync(raw)));
  const iendChunk = makePngChunk("IEND", new Uint8Array(0));
  const out = new Uint8Array(sig.length + ihdrChunk.length + idatChunk.length + iendChunk.length);
  let pos = 0;
  for (const part of [sig, ihdrChunk, idatChunk, iendChunk]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

describe("scripts/png", () => {
  it("round-trips grayscale PNG encoding and decoding", () => {
    const width = 6;
    const height = 5;
    const pixels = new Uint8Array(width * height);
    for (let i = 0; i < pixels.length; i += 1) {
      pixels[i] = (i * 19 + 7) & 0xff;
    }

    const encoded = encodeGrayscalePng(pixels, width, height);
    const decoded = decodePng(encoded);
    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);

    for (let i = 0; i < pixels.length; i += 1) {
      expect(decoded.rgba[i * 4]).toBe(pixels[i]);
      expect(decoded.rgba[i * 4 + 1]).toBe(pixels[i]);
      expect(decoded.rgba[i * 4 + 2]).toBe(pixels[i]);
      expect(decoded.rgba[i * 4 + 3]).toBe(255);
    }
  });

  it("decodes RGB PNGs across all five scanline filter types", () => {
    const width = 4;
    const height = 4;
    const rgb = new Uint8Array(width * height * 3);
    for (let i = 0; i < rgb.length; i += 1) {
      rgb[i] = (i * 37 + 13) & 0xff;
    }

    for (const filterType of [0, 1, 2, 3, 4] as const) {
      const png = buildRgbPngWithFilter(width, height, rgb, filterType);
      const decoded = decodePng(png);
      expect(decoded.width).toBe(width);
      expect(decoded.height).toBe(height);
      for (let i = 0; i < width * height; i += 1) {
        expect(decoded.rgba[i * 4]).toBe(rgb[i * 3]);
        expect(decoded.rgba[i * 4 + 1]).toBe(rgb[i * 3 + 1]);
        expect(decoded.rgba[i * 4 + 2]).toBe(rgb[i * 3 + 2]);
        expect(decoded.rgba[i * 4 + 3]).toBe(255);
      }
    }
  });

  it("resizes RGBA buffers and quantizes to ordered sepia indices", () => {
    const srcW = 8;
    const srcH = 4;
    const rgba = new Uint8Array(srcW * srcH * 4);
    for (let i = 0; i < srcW * srcH; i += 1) {
      rgba[i * 4] = 200;
      rgba[i * 4 + 1] = 160;
      rgba[i * 4 + 2] = 120;
      rgba[i * 4 + 3] = 255;
    }

    const resized = resizeRgbaBilinear(rgba, srcW, srcH, 4, 4);
    expect(resized.length).toBe(4 * 4 * 4);
    expect(resized[0]).toBe(200);
    expect(resized[1]).toBe(160);
    expect(resized[2]).toBe(120);

    const indexed = rgbaToSepiaIndexed(resized, 4, 4);
    expect(indexed.length).toBe(16);
    for (const value of indexed) {
      expect(value).toBeGreaterThan(150);
      expect(value).toBeLessThan(220);
    }
  });
});
