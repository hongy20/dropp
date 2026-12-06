import "./style.css";
import { type BookManifest, getBookPagePaths, resolveBook } from "./books/catalog";
import { createChromeIdleController } from "./chromeIdle";
import { createFullscreenController } from "./fullscreen";
import { detectHtmlInCanvas, showUnsupportedMessage } from "./gl/featureDetect";
import { createMotionLightingController } from "./gl/motionLighting";
import { DEFAULT_LIGHT_POS, type BookRendererHandle, initBookRenderer } from "./gl/renderer";
import { buildSpreadPairs } from "./gl/spreadLayout";
import { createPageIndicatorController, formatPageIndicator } from "./pageIndicator";
import {
  readBookProgress,
  removeBookmark,
  resolveInitialPage,
  saveLastPage,
  toggleBookmark,
} from "./readingStore";
import { type ReaderSettings, readSettings } from "./settingsStore";
import { mountInlineSvgs } from "./svgLoader";
import { attachReaderViewTransitions } from "./viewTransition";

interface AppliedPreferences {
  readonly settings: ReaderSettings;
  readonly effectiveMode: ReaderSettings["mode"];
}

function applyPersistedPreferences(): AppliedPreferences {
  const settings = readSettings();
  const supportsViewTimeline =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("animation-timeline", "view()");
  const effectiveMode =
    settings.mode !== "slide" && !supportsViewTimeline ? "slide" : settings.mode;

  document.documentElement.dataset.theme = settings.theme;
  document.body.dataset.theme = settings.theme;
  document.body.dataset.mode = effectiveMode;
  document.body.dataset.layout = settings.portraitLayout;

  return { settings, effectiveMode };
}

const { settings, effectiveMode } = applyPersistedPreferences();

function setupReaderChrome(bookEl: HTMLElement | null): void {
  const chromeEl = document.getElementById("reader-chrome");
  const fullscreenBtn = document.getElementById("controls-fullscreen");

  const fullscreen =
    fullscreenBtn instanceof HTMLButtonElement
      ? createFullscreenController({ button: fullscreenBtn })
      : null;
  const chromeIdle = chromeEl ? createChromeIdleController({ element: chromeEl }) : null;

  if (!chromeEl || !chromeIdle) {
    if (fullscreen) {
      window.addEventListener("pagehide", () => fullscreen.dispose(), { once: true });
    }
    return;
  }

  let hovered = false;
  let focused = false;
  const syncHeld = (): void => {
    chromeIdle.setHeld(hovered || focused);
  };

  const chromeButtons = Array.from(chromeEl.querySelectorAll<HTMLElement>(".chrome-btn"));
  const onBtnEnter = (): void => {
    hovered = true;
    syncHeld();
  };
  const onBtnLeave = (): void => {
    hovered = false;
    syncHeld();
  };
  for (const btn of chromeButtons) {
    btn.addEventListener("pointerenter", onBtnEnter);
    btn.addEventListener("pointerleave", onBtnLeave);
  }

  const onFocusIn = (): void => {
    focused = true;
    syncHeld();
  };
  const onFocusOut = (event: FocusEvent): void => {
    const nextTarget = event.relatedTarget;
    focused = nextTarget instanceof Node && chromeEl.contains(nextTarget);
    syncHeld();
  };
  chromeEl.addEventListener("focusin", onFocusIn);
  chromeEl.addEventListener("focusout", onFocusOut);

  const onWake = (): void => {
    chromeIdle.reveal();
  };
  window.addEventListener("pointerdown", onWake, { passive: true });
  window.addEventListener("pointermove", onWake, { passive: true });
  window.addEventListener("wheel", onWake, { passive: true });
  window.addEventListener("keydown", onWake, { passive: true });
  bookEl?.addEventListener("scroll", onWake, { passive: true });

  window.addEventListener(
    "pagehide",
    () => {
      for (const btn of chromeButtons) {
        btn.removeEventListener("pointerenter", onBtnEnter);
        btn.removeEventListener("pointerleave", onBtnLeave);
      }
      chromeEl.removeEventListener("focusin", onFocusIn);
      chromeEl.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("pointerdown", onWake);
      window.removeEventListener("pointermove", onWake);
      window.removeEventListener("wheel", onWake);
      window.removeEventListener("keydown", onWake);
      bookEl?.removeEventListener("scroll", onWake);
      chromeIdle.dispose();
      fullscreen?.dispose();
    },
    { once: true },
  );
}

function showBookNotFound(requestedId: string | null): void {
  document.title = "Book Not Found — Dropp";

  const aside = document.createElement("aside");
  aside.className = "unsupported";
  aside.setAttribute("role", "alert");

  const card = document.createElement("div");
  card.className = "unsupported__card";

  const heading = document.createElement("h1");
  heading.textContent = "Book not found";

  const message = document.createElement("p");
  if (requestedId) {
    const code = document.createElement("code");
    code.textContent = requestedId;
    message.append("No book matching ", code, " was found in the library catalog.");
  } else {
    message.textContent = "No books are available in the library catalog.";
  }

  const backLink = document.createElement("a");
  backLink.className = "not-found__link";
  backLink.href = "./";
  backLink.textContent = "Back to library";

  card.append(heading, message, backLink);
  aside.append(card);
  document.body.append(aside);
}

function createPageSection(
  index: number,
  svgPath: string,
  totalPages: number,
  slot: "left" | "right",
): HTMLElement {
  const pageNumber = index + 1;

  const section = document.createElement("section");
  section.className = "page";
  section.id = `page-${pageNumber}`;
  section.dataset.page = String(pageNumber);
  section.setAttribute("aria-label", `Page ${pageNumber}`);
  section.dataset.slot = slot;
  section.style.setProperty("--page-z", String(totalPages - index));

  const frame = document.createElement("div");
  frame.className = "page__frame";

  const content = document.createElement("article");
  content.className = "page__content";
  content.setAttribute("drawable", "");

  const slotEl = document.createElement("div");
  slotEl.className = "page__svg-slot";
  slotEl.dataset.svg = svgPath;

  content.append(slotEl);
  frame.append(content);
  section.append(frame);
  return section;
}

function createSpreadSpacer(): HTMLElement {
  const spacer = document.createElement("div");
  spacer.className = "spread__spacer";
  spacer.setAttribute("aria-hidden", "true");
  return spacer;
}

function populateBookPages(bookEl: HTMLElement, manifest: BookManifest): void {
  const pagePaths = getBookPagePaths(manifest);
  const totalPages = pagePaths.length;
  const spreads = buildSpreadPairs(totalPages);
  const fragment = document.createDocumentFragment();

  for (const [spreadIndex, pair] of spreads.entries()) {
    const spread = document.createElement("section");
    spread.className = "spread";
    spread.setAttribute("aria-label", `Spread ${spreadIndex + 1}`);

    const spreadFrame = document.createElement("div");
    spreadFrame.className = "spread__frame";

    const leftEl =
      pair.leftPageIndex !== null
        ? createPageSection(pair.leftPageIndex, pagePaths[pair.leftPageIndex], totalPages, "left")
        : createSpreadSpacer();
    const rightEl =
      pair.rightPageIndex !== null
        ? createPageSection(
            pair.rightPageIndex,
            pagePaths[pair.rightPageIndex],
            totalPages,
            "right",
          )
        : createSpreadSpacer();

    spreadFrame.append(leftEl, rightEl);
    spread.append(spreadFrame);
    fragment.append(spread);
  }

  bookEl.append(fragment);
}

function jumpToPageInstant(
  bookEl: HTMLElement,
  targetPage: number,
  renderer: BookRendererHandle,
): void {
  renderer.resetZoom();
  const pageEl = bookEl.querySelector<HTMLElement>(`.page[data-page="${targetPage}"]`);
  if (!pageEl) {
    return;
  }
  const isLandscape = window.matchMedia("(orientation: landscape)").matches;
  const scrollTarget = isLandscape ? (pageEl.closest<HTMLElement>(".spread") ?? pageEl) : pageEl;
  scrollTarget.scrollIntoView({ behavior: "instant", inline: "center", block: "center" });
  renderer.requestSync();
}

const requestedBookId = new URLSearchParams(window.location.search).get("book");
const manifest = resolveBook(requestedBookId);
const book = document.querySelector<HTMLElement>(".book");
setupReaderChrome(book);

if (!manifest) {
  showBookNotFound(requestedBookId);
} else {
  const activeBook = manifest;
  document.title = `${activeBook.title} — Dropp`;

  const canvas = document.getElementById("book-canvas");

  if (canvas instanceof HTMLCanvasElement && book) {
    book.style.setProperty("--page-aspect", activeBook.aspectRatio);
    book.setAttribute("aria-label", `${activeBook.title} — Dropp Reader`);
    populateBookPages(book, activeBook);

    const pages = Array.from(book.querySelectorAll<HTMLElement>(".page__content"));
    if (pages.length > 0) {
      const result = detectHtmlInCanvas(canvas);
      if (!result.supported) {
        showUnsupportedMessage(result.missing);
      } else {
        attachReaderViewTransitions(result.canvas);
        const savedProgress = readBookProgress(activeBook.id, activeBook.pageCount);
        const initialPage = resolveInitialPage({
          search: window.location.search,
          hash: window.location.hash,
          savedLastPage: savedProgress?.lastPage ?? null,
          pageCount: activeBook.pageCount,
        });

        let bookmarks: ReadonlyArray<number> = savedProgress?.bookmarks ?? [];
        let currentActivePages: number[] = [initialPage];
        let hasRestoredInitialPage = initialPage === 1;
        let hasSeenInitialActivePages = false;
        let popoverOpen = false;

        const indicatorEl = document.getElementById("page-indicator");
        const indicatorLabelEl = document.getElementById("page-indicator-label");
        const indicatorLiveEl = document.getElementById("page-indicator-live");
        const popoverEl = document.getElementById("reading-popover");
        const popoverCurrentEl = document.getElementById("popover-current-label");
        const bookmarkBtn = document.getElementById("popover-bookmark-btn");
        const bookmarkBtnText = document.getElementById("popover-bookmark-text");
        const scrubberEl = document.getElementById("popover-scrubber");
        const scrubberValueEl = document.getElementById("popover-scrubber-value");
        const bookmarksListEl = document.getElementById("popover-bookmarks-list");
        const bookmarksEmptyEl = document.getElementById("popover-bookmarks-empty");

        const pageIndicator = indicatorEl
          ? createPageIndicatorController({
              element: indicatorEl,
              labelElement: indicatorLabelEl,
              liveElement: indicatorLiveEl,
              totalPages: activeBook.pageCount,
            })
          : null;

        function syncBookmarkVisuals(): void {
          const anyBookmarked = currentActivePages.some((p) => bookmarks.includes(p));
          pageIndicator?.setBookmarked(anyBookmarked);

          const primaryPage = currentActivePages[0] ?? 1;
          const primaryBookmarked = bookmarks.includes(primaryPage);
          if (bookmarkBtn instanceof HTMLButtonElement) {
            bookmarkBtn.setAttribute("aria-pressed", String(primaryBookmarked));
          }
          if (bookmarkBtnText) {
            bookmarkBtnText.textContent = primaryBookmarked ? "Bookmarked" : "Bookmark";
          }
        }

        function renderPopoverContent(): void {
          const primaryPage = currentActivePages[0] ?? 1;
          if (popoverCurrentEl) {
            popoverCurrentEl.textContent =
              formatPageIndicator(currentActivePages, activeBook.pageCount) ||
              `Page ${primaryPage} / ${activeBook.pageCount}`;
          }
          if (scrubberEl instanceof HTMLInputElement) {
            scrubberEl.min = "1";
            scrubberEl.max = String(activeBook.pageCount);
            scrubberEl.value = String(primaryPage);
          }
          if (scrubberValueEl) {
            scrubberValueEl.textContent = `${primaryPage} / ${activeBook.pageCount}`;
          }

          if (bookmarksListEl && bookmarksEmptyEl) {
            bookmarksListEl.textContent = "";
            bookmarksEmptyEl.hidden = bookmarks.length > 0;
            for (const pageNum of bookmarks) {
              const li = document.createElement("li");
              li.className = "reading-popover__item";

              const jumpBtn = document.createElement("button");
              jumpBtn.type = "button";
              jumpBtn.className = "reading-popover__jump";
              jumpBtn.dataset.jumpPage = String(pageNum);
              jumpBtn.textContent = `Page ${pageNum}`;

              const removeBtn = document.createElement("button");
              removeBtn.type = "button";
              removeBtn.className = "reading-popover__remove";
              removeBtn.dataset.removePage = String(pageNum);
              removeBtn.setAttribute("aria-label", `Remove bookmark for page ${pageNum}`);
              removeBtn.textContent = "×";

              li.append(jumpBtn, removeBtn);
              bookmarksListEl.append(li);
            }
          }
          syncBookmarkVisuals();
        }

        function setPopoverOpen(open: boolean, returnFocus = false): void {
          if (!popoverEl || !(indicatorEl instanceof HTMLButtonElement)) {
            return;
          }
          popoverOpen = open;
          popoverEl.hidden = !open;
          indicatorEl.setAttribute("aria-expanded", String(open));
          pageIndicator?.setPaused(open);
          if (open) {
            renderPopoverContent();
          } else if (returnFocus) {
            indicatorEl.focus();
          }
        }

        pageIndicator?.updatePages([initialPage]);
        syncBookmarkVisuals();

        const renderer = initBookRenderer(result.canvas, result.gl, book, pages, {
          onActivePagesChange: (activePages) => {
            currentActivePages = [...activePages];
            pageIndicator?.updatePages(activePages);
            syncBookmarkVisuals();
            if (popoverOpen) {
              renderPopoverContent();
            }
            if (!hasRestoredInitialPage || activePages.length === 0) {
              return;
            }
            const isInitialMountReport = !hasSeenInitialActivePages;
            hasSeenInitialActivePages = true;
            if (isInitialMountReport && savedProgress === null && activePages[0] === 1) {
              return;
            }
            const nextSaved = saveLastPage(activeBook.id, activePages[0], activeBook.pageCount);
            if (nextSaved) {
              bookmarks = nextSaved.bookmarks;
            }
          },
        });

        if (initialPage > 1) {
          jumpToPageInstant(book, initialPage, renderer);
          requestAnimationFrame(() => {
            hasRestoredInitialPage = true;
            hasSeenInitialActivePages = true;
            const targetSave = currentActivePages[0] ?? initialPage;
            const nextSaved = saveLastPage(activeBook.id, targetSave, activeBook.pageCount);
            if (nextSaved) {
              bookmarks = nextSaved.bookmarks;
            }
          });
        }

        if (indicatorEl && popoverEl) {
          const stopPointer = (event: Event): void => {
            event.stopPropagation();
          };
          indicatorEl.addEventListener("pointerdown", stopPointer);
          popoverEl.addEventListener("pointerdown", stopPointer);
          popoverEl.addEventListener("wheel", stopPointer, { passive: true });

          const onIndicatorClick = (): void => {
            setPopoverOpen(!popoverOpen);
          };
          indicatorEl.addEventListener("click", onIndicatorClick);

          const onBookmarkToggle = (): void => {
            const targetPage = currentActivePages[0] ?? 1;
            const toggled = toggleBookmark(activeBook.id, targetPage, activeBook.pageCount);
            if (toggled) {
              bookmarks = toggled.progress.bookmarks;
              renderPopoverContent();
            }
          };
          bookmarkBtn?.addEventListener("click", onBookmarkToggle);

          const onScrubberInput = (): void => {
            if (!(scrubberEl instanceof HTMLInputElement) || !scrubberValueEl) {
              return;
            }
            scrubberValueEl.textContent = `${scrubberEl.value} / ${activeBook.pageCount}`;
          };
          const onScrubberChange = (): void => {
            if (!(scrubberEl instanceof HTMLInputElement)) {
              return;
            }
            const targetPage = Number.parseInt(scrubberEl.value, 10);
            if (Number.isInteger(targetPage)) {
              hasRestoredInitialPage = true;
              jumpToPageInstant(book, targetPage, renderer);
              setPopoverOpen(false);
            }
          };
          scrubberEl?.addEventListener("input", onScrubberInput);
          scrubberEl?.addEventListener("change", onScrubberChange);

          const onListClick = (event: Event): void => {
            const target = event.target;
            if (!(target instanceof HTMLElement)) {
              return;
            }
            const jumpAttr = target.dataset.jumpPage;
            if (jumpAttr) {
              const targetPage = Number.parseInt(jumpAttr, 10);
              if (Number.isInteger(targetPage)) {
                hasRestoredInitialPage = true;
                jumpToPageInstant(book, targetPage, renderer);
                setPopoverOpen(false);
              }
              return;
            }
            const removeAttr = target.dataset.removePage;
            if (removeAttr) {
              const targetPage = Number.parseInt(removeAttr, 10);
              if (Number.isInteger(targetPage)) {
                const updated = removeBookmark(activeBook.id, targetPage, activeBook.pageCount);
                if (updated) {
                  bookmarks = updated.bookmarks;
                  renderPopoverContent();
                }
              }
            }
          };
          bookmarksListEl?.addEventListener("click", onListClick);

          const onDocumentPointerDown = (event: PointerEvent): void => {
            if (!popoverOpen) {
              return;
            }
            const target = event.target;
            if (
              target instanceof Node &&
              (popoverEl.contains(target) || indicatorEl.contains(target))
            ) {
              return;
            }
            setPopoverOpen(false);
          };
          const onDocumentKeyDown = (event: KeyboardEvent): void => {
            if (popoverOpen && event.key === "Escape") {
              event.preventDefault();
              setPopoverOpen(false, true);
            }
          };
          window.addEventListener("pointerdown", onDocumentPointerDown, { passive: true });
          window.addEventListener("keydown", onDocumentKeyDown);

          window.addEventListener(
            "pagehide",
            () => {
              indicatorEl.removeEventListener("pointerdown", stopPointer);
              popoverEl.removeEventListener("pointerdown", stopPointer);
              popoverEl.removeEventListener("wheel", stopPointer);
              indicatorEl.removeEventListener("click", onIndicatorClick);
              bookmarkBtn?.removeEventListener("click", onBookmarkToggle);
              scrubberEl?.removeEventListener("input", onScrubberInput);
              scrubberEl?.removeEventListener("change", onScrubberChange);
              bookmarksListEl?.removeEventListener("click", onListClick);
              window.removeEventListener("pointerdown", onDocumentPointerDown);
              window.removeEventListener("keydown", onDocumentKeyDown);
            },
            { once: true },
          );
        }

        if (pageIndicator) {
          const onWake = (): void => {
            pageIndicator.reveal();
          };
          window.addEventListener("pointerdown", onWake, { passive: true });
          window.addEventListener("wheel", onWake, { passive: true });
          window.addEventListener("keydown", onWake, { passive: true });
          book.addEventListener("scroll", onWake, { passive: true });
          window.addEventListener(
            "pagehide",
            () => {
              window.removeEventListener("pointerdown", onWake);
              window.removeEventListener("wheel", onWake);
              window.removeEventListener("keydown", onWake);
              book.removeEventListener("scroll", onWake);
              pageIndicator.dispose();
            },
            { once: true },
          );
        }

        if (settings.motionLighting && effectiveMode === "curl") {
          const motionLighting = createMotionLightingController({
            baseLightPos: DEFAULT_LIGHT_POS,
            onLightPos: (pos) => renderer.setLightPos(pos),
          });
          if (motionLighting.isSupported) {
            void motionLighting.enable();
            window.addEventListener(
              "pagehide",
              () => {
                motionLighting.dispose();
              },
              { once: true },
            );
          }
        }

        const slots = Array.from(book.querySelectorAll<HTMLElement>(".page__svg-slot[data-svg]"));
        void mountInlineSvgs(slots, {
          onPageMounted: () => {
            result.canvas.requestPaint?.();
          },
        });
      }
    }
  }
}
