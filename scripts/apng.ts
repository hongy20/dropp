import { deflateSync } from "node:zlib";

export interface EncodeIndexedApngOptions {
  readonly width: number;
  readonly height: number;
  readonly frames: ReadonlyArray<Uint8Array>;
  readonly delayNum: number;
  readonly delayDen: number;
  readonly frameDelays?: ReadonlyArray<number>;
  readonly palette?: Uint8Array;
  readonly numPlays?: number;
}

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PALETTE_COLOR_COUNT = 256;
const PALETTE_BYTE_LENGTH = PALETTE_COLOR_COUNT * 3;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

/**
 * Computes IEEE 802.3 CRC32 over a byte buffer.
 */
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Builds a complete PNG chunk (`length + type + data + crc32`).
 */
export function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  if (type.length !== 4) {
    throw new Error(`Invalid PNG chunk type "${type}": expected 4 ASCII characters`);
  }
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i += 1) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const checksum = crc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, checksum, false);
  return chunk;
}

/**
 * Generates a 256-entry RGB palette spanning vintage silver-gelatin sepia ink to sunlit newsprint cream.
 */
export function createSepiaPalette(): Uint8Array {
  const stops: ReadonlyArray<readonly [number, number, number, number]> = [
    [0, 0x16, 0x11, 0x0b],
    [85, 0x5e, 0x49, 0x33],
    [175, 0xa8, 0x93, 0x75],
    [255, 0xef, 0xe4, 0xcc],
  ];
  const palette = new Uint8Array(PALETTE_BYTE_LENGTH);

  for (let i = 0; i < PALETTE_COLOR_COUNT; i += 1) {
    let left = stops[0];
    let right = stops[stops.length - 1];
    for (let s = 0; s < stops.length - 1; s += 1) {
      if (i >= stops[s][0] && i <= stops[s + 1][0]) {
        left = stops[s];
        right = stops[s + 1];
        break;
      }
    }
    const span = right[0] - left[0];
    const t = span > 0 ? (i - left[0]) / span : 0;
    const offset = i * 3;
    palette[offset] = Math.round(left[1] + (right[1] - left[1]) * t);
    palette[offset + 1] = Math.round(left[2] + (right[2] - left[2]) * t);
    palette[offset + 2] = Math.round(left[3] + (right[3] - left[3]) * t);
  }

  return palette;
}

function compressIndexedFrame(frame: Uint8Array, width: number, height: number): Uint8Array {
  const stride = width + 1;
  const raw = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const rawRowStart = y * stride;
    const srcRowStart = y * width;
    // PNG filter type 1 (Sub): encodes pixel deltas along each scanline for better deflate ratios.
    raw[rawRowStart] = 1;
    let prev = 0;
    for (let x = 0; x < width; x += 1) {
      const value = frame[srcRowStart + x];
      raw[rawRowStart + 1 + x] = (value - prev) & 0xff;
      prev = value;
    }
  }
  return new Uint8Array(deflateSync(raw, { level: 9 }));
}

function buildFctlData(
  sequenceNumber: number,
  width: number,
  height: number,
  delayNum: number,
  delayDen: number,
): Uint8Array {
  const data = new Uint8Array(26);
  const view = new DataView(data.buffer);
  view.setUint32(0, sequenceNumber, false);
  view.setUint32(4, width, false);
  view.setUint32(8, height, false);
  view.setUint32(12, 0, false);
  view.setUint32(16, 0, false);
  view.setUint16(20, delayNum, false);
  view.setUint16(22, delayDen, false);
  data[24] = 0;
  data[25] = 0;
  return data;
}

function concatUint8Arrays(parts: ReadonlyArray<Uint8Array>): Uint8Array {
  let totalLength = 0;
  for (const part of parts) {
    totalLength += part.length;
  }
  const output = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

/**
 * Encodes a sequence of 8-bit indexed frames into a standard APNG binary buffer.
 */
export function encodeIndexedApng(options: EncodeIndexedApngOptions): Uint8Array {
  const { width, height, frames, delayNum, delayDen } = options;
  if (!Number.isInteger(width) || width <= 0) {
    throw new Error(`Invalid APNG width: ${width}`);
  }
  if (!Number.isInteger(height) || height <= 0) {
    throw new Error(`Invalid APNG height: ${height}`);
  }
  if (frames.length === 0) {
    throw new Error("APNG requires at least one frame");
  }
  if (!Number.isInteger(delayNum) || delayNum < 0 || delayNum > 0xffff) {
    throw new Error(`Invalid APNG delayNum: ${delayNum}`);
  }
  if (!Number.isInteger(delayDen) || delayDen <= 0 || delayDen > 0xffff) {
    throw new Error(`Invalid APNG delayDen: ${delayDen}`);
  }

  const { frameDelays } = options;
  if (frameDelays !== undefined) {
    if (frameDelays.length !== frames.length) {
      throw new Error(
        `Invalid APNG frameDelays length ${frameDelays.length}; expected ${frames.length}`,
      );
    }
    for (let i = 0; i < frameDelays.length; i += 1) {
      const d = frameDelays[i];
      if (!Number.isInteger(d) || d < 0 || d > 0xffff) {
        throw new Error(`Invalid APNG frameDelays[${i}]: ${d}`);
      }
    }
  }

  const expectedFrameLen = width * height;
  for (let i = 0; i < frames.length; i += 1) {
    if (frames[i].length !== expectedFrameLen) {
      throw new Error(
        `Frame ${i} has length ${frames[i].length}; expected ${expectedFrameLen} (${width}x${height})`,
      );
    }
  }

  const palette = options.palette ?? createSepiaPalette();
  if (palette.length !== PALETTE_BYTE_LENGTH) {
    throw new Error(`Invalid palette length ${palette.length}; expected ${PALETTE_BYTE_LENGTH}`);
  }

  const numPlays = options.numPlays ?? 0;
  if (!Number.isInteger(numPlays) || numPlays < 0) {
    throw new Error(`Invalid APNG numPlays: ${numPlays}`);
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8;
  ihdr[9] = 3;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const actl = new Uint8Array(8);
  const actlView = new DataView(actl.buffer);
  actlView.setUint32(0, frames.length, false);
  actlView.setUint32(4, numPlays, false);

  const chunks: Uint8Array[] = [
    PNG_SIGNATURE,
    makePngChunk("IHDR", ihdr),
    makePngChunk("PLTE", palette),
    makePngChunk("acTL", actl),
  ];

  const firstDelay = frameDelays ? frameDelays[0] : delayNum;
  const firstCompressed = compressIndexedFrame(frames[0], width, height);
  chunks.push(
    makePngChunk("fcTL", buildFctlData(0, width, height, firstDelay, delayDen)),
    makePngChunk("IDAT", firstCompressed),
  );

  for (let i = 1; i < frames.length; i += 1) {
    const fctlSeq = 2 * i - 1;
    const fdatSeq = 2 * i;
    const frameDelay = frameDelays ? frameDelays[i] : delayNum;
    const compressed = compressIndexedFrame(frames[i], width, height);
    const fdat = new Uint8Array(4 + compressed.length);
    new DataView(fdat.buffer).setUint32(0, fdatSeq, false);
    fdat.set(compressed, 4);

    chunks.push(
      makePngChunk("fcTL", buildFctlData(fctlSeq, width, height, frameDelay, delayDen)),
      makePngChunk("fdAT", fdat),
    );
  }

  chunks.push(makePngChunk("IEND", new Uint8Array(0)));
  return concatUint8Arrays(chunks);
}

/**
 * Serializes an APNG binary buffer as a `data:image/png;base64,...` URI.
 */
export function apngToDataUri(bytes: Uint8Array): string {
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}
