import { describe, expect, it } from "vitest";
import {
  READING_PROGRESS_STORAGE_KEY,
  computeProgressRatio,
  readBookProgress,
  readReadingMap,
  removeBookmark,
  resolveInitialPage,
  saveLastPage,
  toggleBookmark,
} from "./readingStore";
import type { StorageLike } from "./settingsStore";

function createMemoryStorage(initial?: Record<string, string>): StorageLike {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe("readingStore persistence", () => {
  it("returns empty map and null progress on missing, malformed, or throwing storage", () => {
    expect(readReadingMap(null)).toEqual({});
    expect(readReadingMap(createMemoryStorage())).toEqual({});
    expect(readReadingMap(createMemoryStorage({ [READING_PROGRESS_STORAGE_KEY]: "{bad" }))).toEqual(
      {},
    );
    expect(readReadingMap(createMemoryStorage({ [READING_PROGRESS_STORAGE_KEY]: "[]" }))).toEqual(
      {},
    );

    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(readBookProgress("malaga", 18, throwingStorage)).toBeNull();
    expect(saveLastPage("malaga", 5, 18, throwingStorage, 1000)).toEqual({
      lastPage: 5,
      bookmarks: [],
      updatedAt: 1000,
    });
  });

  it("saves lastPage, clamps out-of-range values, and preserves sorted unique bookmarks", () => {
    const storage = createMemoryStorage();
    expect(saveLastPage("malaga", 7, 18, storage, 100)).toEqual({
      lastPage: 7,
      bookmarks: [],
      updatedAt: 100,
    });

    expect(toggleBookmark("malaga", 12, 18, storage, 200)).toEqual({
      bookmarked: true,
      progress: { lastPage: 7, bookmarks: [12], updatedAt: 200 },
    });
    expect(toggleBookmark("malaga", 3, 18, storage, 300)).toEqual({
      bookmarked: true,
      progress: { lastPage: 7, bookmarks: [3, 12], updatedAt: 300 },
    });
    // Out-of-bounds page clamps to 18
    expect(toggleBookmark("malaga", 99, 18, storage, 400)).toEqual({
      bookmarked: true,
      progress: { lastPage: 7, bookmarks: [3, 12, 18], updatedAt: 400 },
    });
    // Save lastPage preserves existing bookmarks
    expect(saveLastPage("malaga", 25, 18, storage, 500)).toEqual({
      lastPage: 18,
      bookmarks: [3, 12, 18],
      updatedAt: 500,
    });
    // Toggle off & remove
    expect(toggleBookmark("malaga", 12, 18, storage, 600)).toEqual({
      bookmarked: false,
      progress: { lastPage: 18, bookmarks: [3, 18], updatedAt: 600 },
    });
    expect(removeBookmark("malaga", 3, 18, storage, 700)).toEqual({
      lastPage: 18,
      bookmarks: [18],
      updatedAt: 700,
    });
    expect(readBookProgress("malaga", 18, storage)).toEqual({
      lastPage: 18,
      bookmarks: [18],
      updatedAt: 700,
    });
  });
});

describe("resolveInitialPage", () => {
  it("applies precedence ?page= > #page- > savedLastPage > 1 and clamps to bounds", () => {
    expect(
      resolveInitialPage({
        search: "?book=malaga&page=4",
        hash: "#page-9",
        savedLastPage: 12,
        pageCount: 18,
      }),
    ).toBe(4);
    expect(
      resolveInitialPage({
        search: "?book=malaga",
        hash: "#page-9",
        savedLastPage: 12,
        pageCount: 18,
      }),
    ).toBe(9);
    expect(
      resolveInitialPage({
        search: "?book=malaga&page=abc",
        hash: "#bad",
        savedLastPage: 12,
        pageCount: 18,
      }),
    ).toBe(12);
    expect(
      resolveInitialPage({
        search: "?page=999",
        savedLastPage: null,
        pageCount: 18,
      }),
    ).toBe(18);
    expect(resolveInitialPage({ pageCount: 18 })).toBe(1);
    expect(resolveInitialPage({ search: "?page=5", pageCount: 1 })).toBe(1);
  });
});

describe("computeProgressRatio", () => {
  it("computes clamped [0, 1] ratios for unread, partial, single-page, and finished books", () => {
    expect(computeProgressRatio(null, 18)).toBe(0);
    expect(computeProgressRatio(undefined, 18)).toBe(0);
    expect(computeProgressRatio(0, 18)).toBe(0);
    expect(computeProgressRatio(9, 18)).toBe(0.5);
    expect(computeProgressRatio(18, 18)).toBe(1);
    expect(computeProgressRatio(99, 18)).toBe(1);
    expect(computeProgressRatio(1, 1)).toBe(1);
    expect(computeProgressRatio(2, 0)).toBe(0);
  });
});
