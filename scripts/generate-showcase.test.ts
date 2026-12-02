import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildNewspaperPages, SHOWCASE_BOOK_ID } from "./generate-showcase";

function extractEmbeddedApngBytes(svg: string): Uint8Array {
  const match = svg.match(/href="data:image\/png;base64,([A-Za-z0-9+/=]+)"/);
  expect(match).not.toBeNull();
  return new Uint8Array(Buffer.from(match![1], "base64"));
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
      expect(committed).toBe(`${page.svg}\n`);
    }
  });
});
