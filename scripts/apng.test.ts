import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { apngToDataUri, crc32, createSepiaPalette, encodeIndexedApng } from "./apng";

interface ParsedChunk {
  readonly type: string;
  readonly data: Uint8Array;
  readonly crc: number;
  readonly computedCrc: number;
}

function parsePngChunks(bytes: Uint8Array): ParsedChunk[] {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  expect(Array.from(bytes.subarray(0, 8))).toEqual(signature);

  const chunks: ParsedChunk[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;

  while (offset < bytes.length) {
    const length = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    const crc = view.getUint32(offset + 8 + length, false);
    const computedCrc = crc32(bytes.subarray(offset + 4, offset + 8 + length));
    chunks.push({ type, data, crc, computedCrc });
    offset += 12 + length;
  }

  expect(offset).toBe(bytes.length);
  return chunks;
}

describe("encodeIndexedApng", () => {
  it("encodes valid indexed APNG chunks with consecutive sequence numbers and valid CRCs", () => {
    const width = 16;
    const height = 12;
    const frames = Array.from({ length: 4 }, (_, frameIdx) => {
      const pixels = new Uint8Array(width * height);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          pixels[y * width + x] = (x * 11 + y * 17 + frameIdx * 23) & 0xff;
        }
      }
      return pixels;
    });

    const bytes = encodeIndexedApng({
      width,
      height,
      frames,
      delayNum: 80,
      delayDen: 1000,
    });
    const chunks = parsePngChunks(bytes);

    expect(chunks.map((c) => c.type)).toEqual([
      "IHDR",
      "PLTE",
      "acTL",
      "fcTL",
      "IDAT",
      "fcTL",
      "fdAT",
      "fcTL",
      "fdAT",
      "fcTL",
      "fdAT",
      "IEND",
    ]);

    for (const chunk of chunks) {
      expect(chunk.crc).toBe(chunk.computedCrc);
    }

    const ihdrView = new DataView(
      chunks[0].data.buffer,
      chunks[0].data.byteOffset,
      chunks[0].data.byteLength,
    );
    expect(ihdrView.getUint32(0, false)).toBe(width);
    expect(ihdrView.getUint32(4, false)).toBe(height);
    expect(chunks[0].data[8]).toBe(8);
    expect(chunks[0].data[9]).toBe(3);

    expect(chunks[1].data.length).toBe(768);

    const actlView = new DataView(
      chunks[2].data.buffer,
      chunks[2].data.byteOffset,
      chunks[2].data.byteLength,
    );
    expect(actlView.getUint32(0, false)).toBe(4);
    expect(actlView.getUint32(4, false)).toBe(0);

    const seqNumbers: number[] = [];
    for (const chunk of chunks) {
      if (chunk.type === "fcTL" || chunk.type === "fdAT") {
        const view = new DataView(chunk.data.buffer, chunk.data.byteOffset, chunk.data.byteLength);
        seqNumbers.push(view.getUint32(0, false));
      }
    }
    expect(seqNumbers).toEqual([0, 1, 2, 3, 4, 5, 6]);

    const idatRaw = inflateSync(chunks[4].data);
    expect(idatRaw.length).toBe(height * (width + 1));

    for (const chunk of chunks) {
      if (chunk.type === "fdAT") {
        const fdatRaw = inflateSync(chunk.data.subarray(4));
        expect(fdatRaw.length).toBe(height * (width + 1));
      }
    }
  });

  it("produces deterministic output and valid sepia palette ramp", () => {
    const palette = createSepiaPalette();
    expect(palette.length).toBe(768);
    expect(Array.from(palette.subarray(0, 3))).toEqual([0x16, 0x11, 0x0b]);
    expect(Array.from(palette.subarray(765, 768))).toEqual([0xef, 0xe4, 0xcc]);

    const frameA = new Uint8Array(8 * 8).fill(42);
    const frameB = new Uint8Array(8 * 8).fill(180);

    const first = encodeIndexedApng({
      width: 8,
      height: 8,
      frames: [frameA, frameB],
      delayNum: 80,
      delayDen: 1000,
    });
    const second = encodeIndexedApng({
      width: 8,
      height: 8,
      frames: [frameA, frameB],
      delayNum: 80,
      delayDen: 1000,
    });

    expect(first).toEqual(second);
    expect(apngToDataUri(first).startsWith("data:image/png;base64,")).toBe(true);
  });

  it("writes distinct per-frame fcTL delays when frameDelays is provided and validates bounds", () => {
    const frames = [
      new Uint8Array(8 * 8).fill(10),
      new Uint8Array(8 * 8).fill(80),
      new Uint8Array(8 * 8).fill(150),
    ];
    const frameDelays = [420, 140, 310];

    const bytes = encodeIndexedApng({
      width: 8,
      height: 8,
      frames,
      delayNum: 140,
      delayDen: 1000,
      frameDelays,
    });
    const chunks = parsePngChunks(bytes);
    const fctlDelays = chunks
      .filter((chunk) => chunk.type === "fcTL")
      .map((chunk) => {
        const view = new DataView(chunk.data.buffer, chunk.data.byteOffset, chunk.data.byteLength);
        return {
          delayNum: view.getUint16(20, false),
          delayDen: view.getUint16(22, false),
        };
      });

    expect(fctlDelays).toEqual([
      { delayNum: 420, delayDen: 1000 },
      { delayNum: 140, delayDen: 1000 },
      { delayNum: 310, delayDen: 1000 },
    ]);

    expect(() =>
      encodeIndexedApng({
        width: 8,
        height: 8,
        frames,
        delayNum: 140,
        delayDen: 1000,
        frameDelays: [100, 200],
      }),
    ).toThrow(/frameDelays length/);

    expect(() =>
      encodeIndexedApng({
        width: 8,
        height: 8,
        frames,
        delayNum: 140,
        delayDen: 1000,
        frameDelays: [100, -1, 200],
      }),
    ).toThrow(/Invalid APNG frameDelays\[1\]/);
  });
});
