import { readFileSync } from "node:fs";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { CELESTIA_BOOK_ID, CELESTIA_FRAME_MS, buildCelestiaPages } from "./generate-celestia";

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

function decodeIndexedApng(bytes: Uint8Array): {
  readonly chunkTypes: string[];
  readonly ihdr: Uint8Array;
  readonly plte: Uint8Array;
  readonly actl: Uint8Array;
  readonly fctlList: ReadonlyArray<Uint8Array>;
  readonly frames: ReadonlyArray<Uint8Array>;
} {
  const chunkTypes: string[] = [];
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
    chunkTypes.push(type);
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
    chunkTypes,
    ihdr: ihdr!,
    plte: plte!,
    actl: actl!,
    fctlList,
    frames,
  };
}

describe("generate-celestia", () => {
  it("deterministically generates 6 compact Celestia SVG pages with valid APNGs, scoped IDs, and links", () => {
    const pagesA = buildCelestiaPages();
    const pagesB = buildCelestiaPages();

    expect(CELESTIA_BOOK_ID).toBe("celestia");
    expect(pagesA.map((p) => p.fileName)).toEqual([
      "page_1.svg",
      "page_2.svg",
      "page_3.svg",
      "page_4.svg",
      "page_5.svg",
      "page_6.svg",
    ]);
    expect(pagesA).toEqual(pagesB);
    expect(pagesA[0].svg).toContain("CELESTIA");

    const seenIds = new Set<string>();
    let totalBytes = 0;

    pagesA.forEach((page, index) => {
      const pageBytes = Buffer.byteLength(`${page.svg}\n`, "utf8");
      totalBytes += pageBytes;
      expect(pageBytes).toBeLessThanOrEqual(120 * 1024);

      const expectedPrefix = `celestia-p${index + 1}-`;
      expect(page.svg).toContain('data-animated="true"');
      expect(page.svg).toContain(`data-frame-ms="${CELESTIA_FRAME_MS}"`);
      expect(page.svg).toContain('<a href="https://science.nasa.gov/');
      expect(page.svg).not.toContain("@font-face");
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
      const decoded = decodeIndexedApng(apngBytes);
      expect(decoded.chunkTypes).toContain("IHDR");
      expect(decoded.chunkTypes).toContain("PLTE");
      expect(decoded.chunkTypes).toContain("acTL");
      expect(decoded.chunkTypes).toContain("fcTL");
      expect(decoded.chunkTypes).toContain("IDAT");
      expect(decoded.chunkTypes).toContain("fdAT");
      expect(decoded.chunkTypes).toContain("IEND");
      expect(decoded.fctlList.length).toBeGreaterThanOrEqual(12);
    });

    expect(totalBytes).toBeLessThanOrEqual(500 * 1024);
  });

  it("matches committed static SVG files under public/books/celestia/", () => {
    const pages = buildCelestiaPages();
    const bookDir = path.resolve(process.cwd(), "public", "books", CELESTIA_BOOK_ID);
    for (const page of pages) {
      const committed = readFileSync(path.join(bookDir, page.fileName), "utf8");
      const generated = `${page.svg}\n`;
      expect(stripApngPayload(committed)).toBe(stripApngPayload(generated));

      const committedApng = decodeIndexedApng(extractEmbeddedApngBytes(committed));
      const generatedApng = decodeIndexedApng(extractEmbeddedApngBytes(generated));
      expect(committedApng.ihdr).toEqual(generatedApng.ihdr);
      expect(committedApng.plte).toEqual(generatedApng.plte);
      expect(committedApng.actl).toEqual(generatedApng.actl);
      expect(committedApng.fctlList).toEqual(generatedApng.fctlList);
      expect(committedApng.frames).toEqual(generatedApng.frames);
    }
  });
});
