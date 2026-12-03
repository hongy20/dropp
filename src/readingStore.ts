import type { StorageLike } from "./settingsStore";

export const READING_PROGRESS_STORAGE_KEY = "dropp:reading-progress";

export interface BookReadingProgress {
  readonly lastPage: number;
  readonly bookmarks: ReadonlyArray<number>;
  readonly updatedAt: number;
}

export type ReadingProgressMap = Record<string, BookReadingProgress>;

export interface ResolveInitialPageOptions {
  readonly search?: string;
  readonly hash?: string;
  readonly savedLastPage?: number | null;
  readonly pageCount: number;
}

export interface ToggleBookmarkResult {
  readonly progress: BookReadingProgress;
  readonly bookmarked: boolean;
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) {
    return storage;
  }
  try {
    return typeof globalThis !== "undefined" && "localStorage" in globalThis
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

function clampPage(page: number, pageCount: number): number {
  const safeTotal = Math.floor(pageCount);
  const rounded = Math.floor(page);
  if (rounded < 1) {
    return 1;
  }
  if (rounded > safeTotal) {
    return safeTotal;
  }
  return rounded;
}

function normalizeBookmarks(raw: unknown, pageCount: number): number[] {
  if (!Array.isArray(raw) || pageCount <= 0) {
    return [];
  }
  const safeTotal = Math.floor(pageCount);
  const unique = new Set<number>();
  for (const item of raw) {
    if (typeof item === "number" && Number.isInteger(item) && item >= 1 && item <= safeTotal) {
      unique.add(item);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function sanitizeBookProgress(raw: unknown, pageCount: number): BookReadingProgress | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const rawLastPage = record.lastPage;
  if (typeof rawLastPage !== "number" || !Number.isFinite(rawLastPage) || rawLastPage < 1) {
    return null;
  }
  const lastPage = clampPage(rawLastPage, pageCount);
  const bookmarks = normalizeBookmarks(record.bookmarks, pageCount);
  const updatedAt =
    typeof record.updatedAt === "number" && Number.isFinite(record.updatedAt)
      ? record.updatedAt
      : 0;
  return { lastPage, bookmarks, updatedAt };
}

/**
 * Reads the persisted per-book reading progress dictionary from localStorage.
 */
export function readReadingMap(storage?: StorageLike | null): ReadingProgressMap {
  const target = resolveStorage(storage);
  if (!target) {
    return {};
  }

  try {
    const raw = target.getItem(READING_PROGRESS_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    const result: ReadingProgressMap = {};
    for (const [bookId, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
        continue;
      }
      const rec = entry as Record<string, unknown>;
      if (typeof rec.lastPage !== "number" || !Number.isFinite(rec.lastPage) || rec.lastPage < 1) {
        continue;
      }
      const bookmarks = Array.isArray(rec.bookmarks)
        ? Array.from(
            new Set(
              rec.bookmarks.filter(
                (n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1,
              ),
            ),
          ).sort((a, b) => a - b)
        : [];
      const updatedAt =
        typeof rec.updatedAt === "number" && Number.isFinite(rec.updatedAt) ? rec.updatedAt : 0;
      result[bookId] = {
        lastPage: Math.floor(rec.lastPage),
        bookmarks,
        updatedAt,
      };
    }
    return result;
  } catch {
    return {};
  }
}

function writeReadingMap(map: ReadingProgressMap, storage?: StorageLike | null): void {
  const target = resolveStorage(storage);
  if (!target) {
    return;
  }
  try {
    target.setItem(READING_PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private-browsing write failures.
  }
}

/**
 * Reads and bounds-clamps saved reading progress for a single book ID.
 */
export function readBookProgress(
  bookId: string,
  pageCount: number,
  storage?: StorageLike | null,
): BookReadingProgress | null {
  if (!bookId || !Number.isFinite(pageCount) || pageCount <= 0) {
    return null;
  }
  const map = readReadingMap(storage);
  return sanitizeBookProgress(map[bookId], pageCount);
}

/**
 * Saves the active 1-based page number for a book while preserving existing bookmarks.
 */
export function saveLastPage(
  bookId: string,
  page: number,
  pageCount: number,
  storage?: StorageLike | null,
  now = Date.now(),
): BookReadingProgress | null {
  if (!bookId || !Number.isFinite(pageCount) || pageCount <= 0 || !Number.isFinite(page)) {
    return null;
  }
  const safeTotal = Math.floor(pageCount);
  const map = readReadingMap(storage);
  const existing = sanitizeBookProgress(map[bookId], safeTotal);
  const next: BookReadingProgress = {
    lastPage: clampPage(page, safeTotal),
    bookmarks: existing?.bookmarks ?? [],
    updatedAt: Number.isFinite(now) ? now : 0,
  };
  writeReadingMap({ ...map, [bookId]: next }, storage);
  return next;
}

/**
 * Toggles a 1-based page bookmark for a book and persists the sorted unique list.
 */
export function toggleBookmark(
  bookId: string,
  page: number,
  pageCount: number,
  storage?: StorageLike | null,
  now = Date.now(),
): ToggleBookmarkResult | null {
  if (!bookId || !Number.isFinite(pageCount) || pageCount <= 0 || !Number.isFinite(page)) {
    return null;
  }
  const safeTotal = Math.floor(pageCount);
  const targetPage = clampPage(page, safeTotal);
  const map = readReadingMap(storage);
  const existing = sanitizeBookProgress(map[bookId], safeTotal);
  const bookmarks = new Set(existing?.bookmarks ?? []);

  let bookmarked: boolean;
  if (bookmarks.has(targetPage)) {
    bookmarks.delete(targetPage);
    bookmarked = false;
  } else {
    bookmarks.add(targetPage);
    bookmarked = true;
  }

  const next: BookReadingProgress = {
    lastPage: existing?.lastPage ?? targetPage,
    bookmarks: Array.from(bookmarks).sort((a, b) => a - b),
    updatedAt: Number.isFinite(now) ? now : 0,
  };
  writeReadingMap({ ...map, [bookId]: next }, storage);
  return { progress: next, bookmarked };
}

/**
 * Removes a saved 1-based bookmark for a book if present.
 */
export function removeBookmark(
  bookId: string,
  page: number,
  pageCount: number,
  storage?: StorageLike | null,
  now = Date.now(),
): BookReadingProgress | null {
  if (!bookId || !Number.isFinite(pageCount) || pageCount <= 0 || !Number.isFinite(page)) {
    return null;
  }
  const safeTotal = Math.floor(pageCount);
  const targetPage = clampPage(page, safeTotal);
  const map = readReadingMap(storage);
  const existing = sanitizeBookProgress(map[bookId], safeTotal);
  if (!existing) {
    return null;
  }
  const next: BookReadingProgress = {
    lastPage: existing.lastPage,
    bookmarks: existing.bookmarks.filter((b) => b !== targetPage),
    updatedAt: Number.isFinite(now) ? now : 0,
  };
  writeReadingMap({ ...map, [bookId]: next }, storage);
  return next;
}

function parseStrictPositiveInt(raw: string | null | undefined): number | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}

/**
 * Resolves the initial 1-based page on reader open with precedence:
 * `?page=<n>` > `#page-<n>` > `savedLastPage` > `1`, clamped to `[1, pageCount]`.
 */
export function resolveInitialPage(options: ResolveInitialPageOptions): number {
  const safeTotal = Number.isFinite(options.pageCount) ? Math.floor(options.pageCount) : 1;
  if (safeTotal <= 1) {
    return 1;
  }

  if (options.search) {
    const queryRaw = new URLSearchParams(options.search).get("page");
    const queryPage = parseStrictPositiveInt(queryRaw);
    if (queryPage !== null) {
      return clampPage(queryPage, safeTotal);
    }
  }

  if (options.hash) {
    const match = options.hash.trim().match(/^#page-(\d+)$/i);
    const hashPage = parseStrictPositiveInt(match?.[1]);
    if (hashPage !== null) {
      return clampPage(hashPage, safeTotal);
    }
  }

  if (
    typeof options.savedLastPage === "number" &&
    Number.isFinite(options.savedLastPage) &&
    options.savedLastPage >= 1
  ) {
    return clampPage(options.savedLastPage, safeTotal);
  }

  return 1;
}

/**
 * Computes a `[0, 1]` progress fill ratio for bookshelf cards (`0` when unread).
 */
export function computeProgressRatio(
  lastPage: number | null | undefined,
  pageCount: number,
): number {
  if (
    lastPage === null ||
    lastPage === undefined ||
    !Number.isFinite(lastPage) ||
    lastPage < 1 ||
    !Number.isFinite(pageCount) ||
    pageCount <= 0
  ) {
    return 0;
  }
  const safeTotal = Math.floor(pageCount);
  if (safeTotal === 1) {
    return 1;
  }
  return clampPage(lastPage, safeTotal) / safeTotal;
}
