import { deflateSync, inflateSync } from "node:zlib";
import { makePngChunk } from "./apng.ts";

export interface DecodedPng {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

export interface SepiaQuantizeOptions {
  readonly brightnessOffset?: number;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const BAYER_4X4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function clampByte(value: number): number {
  const rounded = Math.round(value);
  return rounded < 0 ? 0 : rounded > 255 ? 255 : rounded;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) {
    return a;
  }
  if (pb <= pc) {
    return b;
  }
  return c;
}

function samplesPerPixel(colorType: number): number {
  switch (colorType) {
    case 0:
      return 1;
    case 2:
      return 3;
    case 3:
      return 1;
    case 4:
      return 2;
    case 6:
      return 4;
    default:
      throw new Error(`Unsupported PNG colorType: ${colorType}`);
  }
}

/**
 * Decodes an 8-bit non-interlaced PNG buffer into tightly packed RGBA pixels.
 */
export function decodePng(bytes: Uint8Array): DecodedPng {
  if (bytes.length < 8) {
    throw new Error("Invalid PNG: buffer shorter than 8 bytes");
  }
  for (let i = 0; i < 8; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      throw new Error("Invalid PNG signature");
    }
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idatChunks: Uint8Array[] = [];
  let sawIhdr = false;

  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) {
      throw new Error("Truncated PNG chunk header");
    }
    const length = view.getUint32(offset, false);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.length) {
      throw new Error("Truncated PNG chunk payload");
    }
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    const data = bytes.subarray(dataStart, dataEnd);

    if (type === "IHDR") {
      if (length !== 13) {
        throw new Error(`Invalid IHDR length: ${length}`);
      }
      const ihdrView = new DataView(data.buffer, data.byteOffset, data.byteLength);
      width = ihdrView.getUint32(0, false);
      height = ihdrView.getUint32(4, false);
      bitDepth = data[8];
      colorType = data[9];
      const compression = data[10];
      const filter = data[11];
      const interlace = data[12];
      if (bitDepth !== 8) {
        throw new Error(`Unsupported PNG bitDepth ${bitDepth}; expected 8`);
      }
      if (compression !== 0 || filter !== 0) {
        throw new Error("Unsupported PNG compression/filter method");
      }
      if (interlace !== 0) {
        throw new Error("Interlaced PNGs are not supported");
      }
      sawIhdr = true;
    } else if (type === "PLTE") {
      palette = data;
    } else if (type === "tRNS") {
      trns = data;
    } else if (type === "IDAT") {
      idatChunks.push(data);
    } else if (type === "IEND") {
      break;
    }

    offset = dataEnd + 4;
  }

  if (!sawIhdr || width <= 0 || height <= 0 || idatChunks.length === 0) {
    throw new Error("Invalid PNG: missing IHDR or IDAT");
  }

  let totalIdatLen = 0;
  for (const chunk of idatChunks) {
    totalIdatLen += chunk.length;
  }
  const compressed = new Uint8Array(totalIdatLen);
  let idatPos = 0;
  for (const chunk of idatChunks) {
    compressed.set(chunk, idatPos);
    idatPos += chunk.length;
  }

  const bpp = samplesPerPixel(colorType);
  const scanlineBytes = width * bpp;
  const raw = new Uint8Array(inflateSync(compressed));
  const expectedRawLen = height * (scanlineBytes + 1);
  if (raw.length !== expectedRawLen) {
    throw new Error(`Unexpected inflated PNG size ${raw.length}; expected ${expectedRawLen}`);
  }

  const reconstructed = new Uint8Array(height * scanlineBytes);
  for (let y = 0; y < height; y += 1) {
    const rawRow = y * (scanlineBytes + 1);
    const filterType = raw[rawRow];
    const rowOut = y * scanlineBytes;
    const prevRowOut = (y - 1) * scanlineBytes;

    for (let x = 0; x < scanlineBytes; x += 1) {
      const filt = raw[rawRow + 1 + x];
      const a = x >= bpp ? reconstructed[rowOut + x - bpp] : 0;
      const b = y > 0 ? reconstructed[prevRowOut + x] : 0;
      const c = y > 0 && x >= bpp ? reconstructed[prevRowOut + x - bpp] : 0;

      let recon: number;
      switch (filterType) {
        case 0:
          recon = filt;
          break;
        case 1:
          recon = (filt + a) & 0xff;
          break;
        case 2:
          recon = (filt + b) & 0xff;
          break;
        case 3:
          recon = (filt + ((a + b) >> 1)) & 0xff;
          break;
        case 4:
          recon = (filt + paethPredictor(a, b, c)) & 0xff;
          break;
        default:
          throw new Error(`Unsupported PNG scanline filter type: ${filterType}`);
      }
      reconstructed[rowOut + x] = recon;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const dst = i * 4;
    if (colorType === 0) {
      const g = reconstructed[i];
      rgba[dst] = g;
      rgba[dst + 1] = g;
      rgba[dst + 2] = g;
      rgba[dst + 3] = 255;
    } else if (colorType === 2) {
      const src = i * 3;
      rgba[dst] = reconstructed[src];
      rgba[dst + 1] = reconstructed[src + 1];
      rgba[dst + 2] = reconstructed[src + 2];
      rgba[dst + 3] = 255;
    } else if (colorType === 3) {
      if (!palette) {
        throw new Error("Indexed PNG missing PLTE chunk");
      }
      const idx = reconstructed[i];
      const palOffset = idx * 3;
      rgba[dst] = palette[palOffset] ?? 0;
      rgba[dst + 1] = palette[palOffset + 1] ?? 0;
      rgba[dst + 2] = palette[palOffset + 2] ?? 0;
      rgba[dst + 3] = trns && idx < trns.length ? trns[idx] : 255;
    } else if (colorType === 4) {
      const src = i * 2;
      const g = reconstructed[src];
      rgba[dst] = g;
      rgba[dst + 1] = g;
      rgba[dst + 2] = g;
      rgba[dst + 3] = reconstructed[src + 1];
    } else {
      const src = i * 4;
      rgba[dst] = reconstructed[src];
      rgba[dst + 1] = reconstructed[src + 1];
      rgba[dst + 2] = reconstructed[src + 2];
      rgba[dst + 3] = reconstructed[src + 3];
    }
  }

  return { width, height, rgba };
}

/**
 * Resizes RGBA pixels using center-crop aspect matching and box/bilinear sampling.
 */
export function resizeRgbaBilinear(
  rgba: Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Uint8Array {
  if (srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0) {
    throw new Error(`Invalid resize dimensions: ${srcW}x${srcH} -> ${dstW}x${dstH}`);
  }
  const expectedSrcLen = srcW * srcH * 4;
  if (rgba.length !== expectedSrcLen) {
    throw new Error(`Invalid RGBA buffer length ${rgba.length}; expected ${expectedSrcLen}`);
  }

  const srcAspect = srcW / srcH;
  const dstAspect = dstW / dstH;
  let cropW = srcW;
  let cropH = srcH;
  let cropX = 0;
  let cropY = 0;

  if (srcAspect > dstAspect) {
    cropW = srcH * dstAspect;
    cropX = (srcW - cropW) * 0.5;
  } else if (srcAspect < dstAspect) {
    cropH = srcW / dstAspect;
    cropY = (srcH - cropH) * 0.5;
  }

  const out = new Uint8Array(dstW * dstH * 4);
  const scaleX = cropW / dstW;
  const scaleY = cropH / dstH;
  const superSamplesX = Math.max(1, Math.min(4, Math.ceil(scaleX)));
  const superSamplesY = Math.max(1, Math.min(4, Math.ceil(scaleY)));
  const invSamples = 1 / (superSamplesX * superSamplesY);

  for (let y = 0; y < dstH; y += 1) {
    for (let x = 0; x < dstW; x += 1) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;

      for (let sy = 0; sy < superSamplesY; sy += 1) {
        const fy = cropY + (y + (sy + 0.5) / superSamplesY) * scaleY - 0.5;
        const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(fy)));
        const y1 = Math.max(0, Math.min(srcH - 1, y0 + 1));
        const ty = clamp01(fy - y0);

        for (let sx = 0; sx < superSamplesX; sx += 1) {
          const fx = cropX + (x + (sx + 0.5) / superSamplesX) * scaleX - 0.5;
          const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(fx)));
          const x1 = Math.max(0, Math.min(srcW - 1, x0 + 1));
          const tx = clamp01(fx - x0);

          const i00 = (y0 * srcW + x0) * 4;
          const i10 = (y0 * srcW + x1) * 4;
          const i01 = (y1 * srcW + x0) * 4;
          const i11 = (y1 * srcW + x1) * 4;

          const w00 = (1 - tx) * (1 - ty);
          const w10 = tx * (1 - ty);
          const w01 = (1 - tx) * ty;
          const w11 = tx * ty;

          sumR += rgba[i00] * w00 + rgba[i10] * w10 + rgba[i01] * w01 + rgba[i11] * w11;
          sumG +=
            rgba[i00 + 1] * w00 + rgba[i10 + 1] * w10 + rgba[i01 + 1] * w01 + rgba[i11 + 1] * w11;
          sumB +=
            rgba[i00 + 2] * w00 + rgba[i10 + 2] * w10 + rgba[i01 + 2] * w01 + rgba[i11 + 2] * w11;
          sumA +=
            rgba[i00 + 3] * w00 + rgba[i10 + 3] * w10 + rgba[i01 + 3] * w01 + rgba[i11 + 3] * w11;
        }
      }

      const dst = (y * dstW + x) * 4;
      out[dst] = clampByte(sumR * invSamples);
      out[dst + 1] = clampByte(sumG * invSamples);
      out[dst + 2] = clampByte(sumB * invSamples);
      out[dst + 3] = clampByte(sumA * invSamples);
    }
  }

  return out;
}

/**
 * Converts RGBA pixels into 8-bit luminance indices (`0..255`) for the sepia palette
 * using vintage S-curve contrast and ordered 4x4 Bayer dithering.
 */
export function rgbaToSepiaIndexed(
  rgba: Uint8Array,
  width: number,
  height: number,
  options?: SepiaQuantizeOptions,
): Uint8Array {
  const expectedLen = width * height * 4;
  if (rgba.length !== expectedLen) {
    throw new Error(`Invalid RGBA buffer length ${rgba.length}; expected ${expectedLen}`);
  }
  const brightnessOffset = options?.brightnessOffset ?? 0;
  const out = new Uint8Array(width * height);

  for (let y = 0; y < height; y += 1) {
    const bayerRow = (y & 3) * 4;
    for (let x = 0; x < width; x += 1) {
      const px = y * width + x;
      const src = px * 4;
      const lum = (0.299 * rgba[src] + 0.587 * rgba[src + 1] + 0.114 * rgba[src + 2]) / 255;
      // Gentle vintage S-curve contrast around midtones.
      const contrasted = clamp01((lum - 0.5) * 1.12 + 0.5 + brightnessOffset);
      const bayer = (BAYER_4X4[bayerRow + (x & 3)] / 16 - 0.5) / 64;
      out[px] = clampByte(clamp01(contrasted + bayer) * 255);
    }
  }

  return out;
}

/**
 * Encodes an 8-bit single-channel grayscale image (`colorType = 0`, Sub-filtered) into a compact PNG.
 */
export function encodeGrayscalePng(pixels: Uint8Array, width: number, height: number): Uint8Array {
  if (width <= 0 || height <= 0 || pixels.length !== width * height) {
    throw new Error(`Invalid grayscale PNG input (${width}x${height}, len=${pixels.length})`);
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8;
  ihdr[9] = 0;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width + 1;
  const raw = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const rawRow = y * stride;
    const srcRow = y * width;
    raw[rawRow] = 1;
    let prev = 0;
    for (let x = 0; x < width; x += 1) {
      const val = pixels[srcRow + x];
      raw[rawRow + 1 + x] = (val - prev) & 0xff;
      prev = val;
    }
  }

  const idat = new Uint8Array(deflateSync(raw, { level: 9 }));
  const sig = new Uint8Array(PNG_SIGNATURE);
  const ihdrChunk = makePngChunk("IHDR", ihdr);
  const idatChunk = makePngChunk("IDAT", idat);
  const iendChunk = makePngChunk("IEND", new Uint8Array(0));

  const out = new Uint8Array(sig.length + ihdrChunk.length + idatChunk.length + iendChunk.length);
  let pos = 0;
  for (const part of [sig, ihdrChunk, idatChunk, iendChunk]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}
