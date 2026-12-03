import { describe, expect, it } from "vitest";
import { resolveSvgUrl } from "../svgLoader";
import { BOOKS, getBookPagePaths, resolveBook } from "./catalog";

describe("BOOKS catalog", () => {
  it("contains Málaga, The Daily Prophet, and Celestia showcase books", () => {
    expect(BOOKS.length).toBeGreaterThanOrEqual(3);
    expect(BOOKS[0]).toEqual({
      id: "malaga",
      title: "Málaga",
      subtitle: "Illustrated Travel Brochure",
      pageCount: 18,
      aspectRatio: "2115 / 2990",
      basePath: "books/malaga",
      coverPath: "books/malaga/page_1.svg",
    });
    expect(BOOKS[1]).toEqual({
      id: "daily-prophet",
      title: "The Daily Prophet",
      subtitle: "The Wizard World’s Beguiling Broadsheet",
      pageCount: 4,
      aspectRatio: "1000 / 1414",
      basePath: "books/daily-prophet",
      coverPath: "books/daily-prophet/page_1.svg",
    });
    expect(BOOKS[2]).toEqual({
      id: "celestia",
      title: "Celestia",
      subtitle: "A Kinetic Star Atlas",
      pageCount: 6,
      aspectRatio: "1000 / 1414",
      basePath: "books/celestia",
      coverPath: "books/celestia/page_1.svg",
    });
  });
});

describe("resolveBook", () => {
  it("resolves a known book by ID", () => {
    expect(resolveBook("malaga")).toEqual(BOOKS[0]);
    expect(resolveBook("daily-prophet")).toEqual(BOOKS[1]);
    expect(resolveBook("celestia")).toEqual(BOOKS[2]);
  });

  it("defaults to the first catalog entry when ID is omitted or empty", () => {
    expect(resolveBook(null)).toEqual(BOOKS[0]);
    expect(resolveBook(undefined)).toEqual(BOOKS[0]);
    expect(resolveBook("")).toEqual(BOOKS[0]);
    expect(resolveBook("   ")).toEqual(BOOKS[0]);
  });

  it("returns undefined for an unknown book ID", () => {
    expect(resolveBook("missing")).toBeUndefined();
  });
});

describe("getBookPagePaths", () => {
  it("builds 1..N relative SVG paths for Málaga", () => {
    const malaga = resolveBook("malaga");
    expect(malaga).toBeDefined();
    const paths = getBookPagePaths(malaga!);
    expect(paths).toHaveLength(18);
    expect(paths[0]).toBe("books/malaga/page_1.svg");
    expect(paths[17]).toBe("books/malaga/page_18.svg");
  });

  it("builds 1..N relative SVG paths for The Daily Prophet", () => {
    const prophet = resolveBook("daily-prophet");
    expect(prophet).toBeDefined();
    expect(getBookPagePaths(prophet!)).toEqual([
      "books/daily-prophet/page_1.svg",
      "books/daily-prophet/page_2.svg",
      "books/daily-prophet/page_3.svg",
      "books/daily-prophet/page_4.svg",
    ]);
  });

  it("builds 1..N relative SVG paths for Celestia", () => {
    const celestia = resolveBook("celestia");
    expect(celestia).toBeDefined();
    expect(getBookPagePaths(celestia!)).toEqual([
      "books/celestia/page_1.svg",
      "books/celestia/page_2.svg",
      "books/celestia/page_3.svg",
      "books/celestia/page_4.svg",
      "books/celestia/page_5.svg",
      "books/celestia/page_6.svg",
    ]);
  });

  it("normalizes leading and trailing slashes and handles zero pages", () => {
    expect(getBookPagePaths({ basePath: "/books/demo/", pageCount: 2 })).toEqual([
      "books/demo/page_1.svg",
      "books/demo/page_2.svg",
    ]);
    expect(getBookPagePaths({ basePath: "", pageCount: 1 })).toEqual(["page_1.svg"]);
    expect(getBookPagePaths({ basePath: "books/empty", pageCount: 0 })).toEqual([]);
  });

  it("produces paths compatible with resolveSvgUrl across root and subpath bases", () => {
    const paths = getBookPagePaths(BOOKS[0]);
    expect(resolveSvgUrl(paths[0], "/")).toBe("/books/malaga/page_1.svg");
    expect(resolveSvgUrl(paths[17], "/dropp/")).toBe("/dropp/books/malaga/page_18.svg");
  });
});
