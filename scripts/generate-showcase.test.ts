import { readFileSync } from "node:fs";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildNewspaperPages, SHOWCASE_BOOK_ID } from "./generate-showcase";

function extractEmbeddedApngBytes(svg: string): Uint8Array {
  const match = svg.match(/href="data:image\/png;base64,([A-Za-z0-9+/=]+)"/);
  expect(match).not.toBeNull();
  return new Uint8Array(Buffer.from(match![1], "base64"));
}

function stripApngPayload(svg: string): string {
  return svg.replace(
    /href="data:image\/png;base64,[A-Za-z0-9+/=]+"/,
    'href="data:image/png;base64,<APNG>"',
  );
}

function unfilterIndexedScanlines(raw: Uint8Array, width: number, height: number): Uint8Array {
  const stride = width + 1;
  expect(raw.length).toBe(height * stride);
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const rawRowStart = y * stride;
    const dstRowStart = y * width;
    const filterType = raw[rawRowStart];
    if (filterType === 0) {
      pixels.set(raw.subarray(rawRowStart + 1, rawRowStart + 1 + width), dstRowStart);
    } else if (filterType === 1) {
      let prev = 0;
      for (let x = 0; x < width; x += 1) {
        const value = (raw[rawRowStart + 1 + x] + prev) & 0xff;
        pixels[dstRowStart + x] = value;
        prev = value;
      }
    } else {
      throw new Error(`Unsupported PNG scanline filter type ${filterType}`);
    }
  }
  return pixels;
}

function decodeIndexedApngForComparison(bytes: Uint8Array): {
  readonly ihdr: Uint8Array;
  readonly plte: Uint8Array;
  readonly actl: Uint8Array;
  readonly fctlList: ReadonlyArray<Uint8Array>;
  readonly frames: ReadonlyArray<Uint8Array>;
} {
  let ihdr: Uint8Array | null = null;
  let plte: Uint8Array | null = null;
  let actl: Uint8Array | null = null;
  const fctlList: Uint8Array[] = [];
  const frames: Uint8Array[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let width = 0;
  let height = 0;
  let offset = 8;

  while (offset < bytes.length) {
    const length = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    const data = bytes.slice(offset + 8, offset + 8 + length);

    if (type === "IHDR") {
      ihdr = data;
      const ihdrView = new DataView(data.buffer, data.byteOffset, data.byteLength);
      width = ihdrView.getUint32(0, false);
      height = ihdrView.getUint32(4, false);
    } else if (type === "PLTE") {
      plte = data;
    } else if (type === "acTL") {
      actl = data;
    } else if (type === "fcTL") {
      fctlList.push(data);
    } else if (type === "IDAT") {
      frames.push(unfilterIndexedScanlines(new Uint8Array(inflateSync(data)), width, height));
    } else if (type === "fdAT") {
      frames.push(
        unfilterIndexedScanlines(new Uint8Array(inflateSync(data.subarray(4))), width, height),
      );
    }

    offset += 12 + length;
  }

  expect(ihdr).not.toBeNull();
  expect(plte).not.toBeNull();
  expect(actl).not.toBeNull();
  return {
    ihdr: ihdr!,
    plte: plte!,
    actl: actl!,
    fctlList,
    frames,
  };
}

function inspectApngTiming(bytes: Uint8Array): {
  readonly chunkTypes: string[];
  readonly frameCount: number;
  readonly totalDurationMs: number;
} {
  const chunkTypes: string[] = [];
  let frameCount = 0;
  let totalDurationMs = 0;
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
    chunkTypes.push(type);
    if (type === "fcTL") {
      frameCount += 1;
      const delayNum = view.getUint16(offset + 8 + 20, false);
      const delayDen = view.getUint16(offset + 8 + 22, false) || 100;
      totalDurationMs += (delayNum / delayDen) * 1000;
    }
    offset += 12 + length;
  }
  return { chunkTypes, frameCount, totalDurationMs };
}

describe("generate-showcase", () => {
  it("builds 4 deterministic Daily Prophet pages with embedded WOFF2 fonts, multi-second APNGs, and scoped IDs", () => {
    const pagesA = buildNewspaperPages();
    const pagesB = buildNewspaperPages();

    expect(SHOWCASE_BOOK_ID).toBe("daily-prophet");
    expect(pagesA.map((p) => p.fileName)).toEqual([
      "page_1.svg",
      "page_2.svg",
      "page_3.svg",
      "page_4.svg",
    ]);
    expect(pagesA).toEqual(pagesB);
    expect(pagesA[0].svg).toContain("The Daily Prophet");
    expect(pagesA[0].svg).toContain("HAVE YOU SEEN");

    const seenIds = new Set<string>();
    pagesA.forEach((page, index) => {
      const expectedPrefix = `p${index + 1}-`;
      expect(page.svg).toContain('data-animated="true"');
      expect(page.svg).toContain(`data-frame-ms="${page.frameMs}"`);
      expect(page.svg).toContain("<style>");
      expect(page.svg).toContain("@font-face");
      expect(page.svg).toContain("data:font/woff2;base64,");
      expect(page.svg).toContain(`"${expectedPrefix}masthead"`);
      expect(page.svg).toContain(`"${expectedPrefix}display"`);
      expect(page.svg).toContain(`"${expectedPrefix}body"`);
      // Ensure no raw unescaped ampersands or double-escaped entities appear.
      expect(page.svg).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/);
      expect(page.svg).not.toContain("&amp;amp;");

      const idMatches = [...page.svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      expect(idMatches.length).toBeGreaterThan(0);
      for (const id of idMatches) {
        expect(id.startsWith(expectedPrefix)).toBe(true);
        expect(seenIds.has(id)).toBe(false);
        seenIds.add(id);
      }

      const apngBytes = extractEmbeddedApngBytes(page.svg);
      expect(Array.from(apngBytes.subarray(0, 8))).toEqual([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]);
      const { chunkTypes, frameCount, totalDurationMs } = inspectApngTiming(apngBytes);
      expect(chunkTypes).toContain("IHDR");
      expect(chunkTypes).toContain("PLTE");
      expect(chunkTypes).toContain("acTL");
      expect(chunkTypes).toContain("fcTL");
      expect(chunkTypes).toContain("IDAT");
      expect(chunkTypes).toContain("fdAT");
      expect(chunkTypes).toContain("IEND");
      expect(frameCount).toBeGreaterThanOrEqual(12);
      expect(totalDurationMs).toBeGreaterThanOrEqual(3500);
    });
  });

  it("matches the committed static SVG files under public/books/daily-prophet/", () => {
    const pages = buildNewspaperPages();
    const bookDir = path.resolve(process.cwd(), "public", "books", SHOWCASE_BOOK_ID);
    for (const page of pages) {
      const committed = readFileSync(path.join(bookDir, page.fileName), "utf8");
      const generated = `${page.svg}\n`;
      expect(stripApngPayload(committed)).toBe(stripApngPayload(generated));

      // Compressed zlib bytes (and 1-ULP libm trigonometric rounding) can vary across OS/architectures,
      // so compare decoded APNG headers, per-frame timings, and 8-bit indexed pixel buffers directly.
      const committedApng = decodeIndexedApngForComparison(extractEmbeddedApngBytes(committed));
      const generatedApng = decodeIndexedApngForComparison(extractEmbeddedApngBytes(generated));

      expect(committedApng.ihdr).toEqual(generatedApng.ihdr);
      expect(committedApng.plte).toEqual(generatedApng.plte);
      expect(committedApng.actl).toEqual(generatedApng.actl);
      expect(committedApng.fctlList).toEqual(generatedApng.fctlList);
      expect(committedApng.frames.length).toBe(generatedApng.frames.length);

      for (let f = 0; f < generatedApng.frames.length; f += 1) {
        const cFrame = committedApng.frames[f];
        const gFrame = generatedApng.frames[f];
        expect(cFrame.length).toBe(gFrame.length);
        let maxDiff = 0;
        for (let i = 0; i < gFrame.length; i += 1) {
          const diff = Math.abs(cFrame[i] - gFrame[i]);
          if (diff > maxDiff) {
            maxDiff = diff;
          }
        }
        expect(maxDiff).toBeLessThanOrEqual(1);
      }
    }
  });
});
