import { describe, expect, it } from "vitest";
import { buildSpreadPairs, computeLandscapeSpreadRects } from "./spreadLayout";

describe("buildSpreadPairs", () => {
  it("handles empty, single-page, odd, and 18-page magazine counts", () => {
    expect(buildSpreadPairs(0)).toEqual([]);
    expect(buildSpreadPairs(-2)).toEqual([]);
    expect(buildSpreadPairs(1)).toEqual([{ leftPageIndex: null, rightPageIndex: 0 }]);
    expect(buildSpreadPairs(2)).toEqual([
      { leftPageIndex: null, rightPageIndex: 0 },
      { leftPageIndex: 1, rightPageIndex: null },
    ]);
    expect(buildSpreadPairs(3)).toEqual([
      { leftPageIndex: null, rightPageIndex: 0 },
      { leftPageIndex: 1, rightPageIndex: 2 },
    ]);

    const malaga = buildSpreadPairs(18);
    expect(malaga).toHaveLength(10);
    expect(malaga[0]).toEqual({ leftPageIndex: null, rightPageIndex: 0 });
    expect(malaga[1]).toEqual({ leftPageIndex: 1, rightPageIndex: 2 });
    expect(malaga[8]).toEqual({ leftPageIndex: 15, rightPageIndex: 16 });
    expect(malaga[9]).toEqual({ leftPageIndex: 17, rightPageIndex: null });
  });
});

describe("computeLandscapeSpreadRects", () => {
  it("aligns left and right halves symmetrically on the central spine", () => {
    const rects = computeLandscapeSpreadRects(
      { left: 10, top: 20, width: 1200, height: 800 },
      400,
      560,
    );

    expect(rects.leftRect.left).toBe(210);
    expect(rects.leftRect.right).toBe(610);
    expect(rects.rightRect.left).toBe(610);
    expect(rects.rightRect.right).toBe(1010);
    expect(rects.leftRect.top).toBe(140);
    expect(rects.rightRect.top).toBe(140);
    expect(rects.spreadRect.left).toBe(210);
    expect(rects.spreadRect.width).toBe(800);
    expect(rects.spreadRect.height).toBe(560);
  });
});
