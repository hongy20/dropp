import "./style.css";
import { type BookManifest, getBookPagePaths, resolveBook } from "./books/catalog";
import { createChromeIdleController } from "./chromeIdle";
import { createFullscreenController } from "./fullscreen";
import { detectHtmlInCanvas, showUnsupportedMessage } from "./gl/featureDetect";
import { createMotionLightingController } from "./gl/motionLighting";
import { DEFAULT_LIGHT_POS, initBookRenderer } from "./gl/renderer";
import { buildSpreadPairs } from "./gl/spreadLayout";
import { createPageIndicatorController } from "./pageIndicator";
import { type ReaderSettings, readSettings } from "./settingsStore";
import { mountInlineSvgs } from "./svgLoader";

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

const requestedBookId = new URLSearchParams(window.location.search).get("book");
const manifest = resolveBook(requestedBookId);
const book = document.querySelector<HTMLElement>(".book");
setupReaderChrome(book);

if (!manifest) {
  showBookNotFound(requestedBookId);
} else {
  document.title = `${manifest.title} — Dropp`;

  const canvas = document.getElementById("book-canvas");

  if (canvas instanceof HTMLCanvasElement && book) {
    book.style.setProperty("--page-aspect", manifest.aspectRatio);
    book.setAttribute("aria-label", `${manifest.title} — Dropp Reader`);
    populateBookPages(book, manifest);

    const pages = Array.from(book.querySelectorAll<HTMLElement>(".page__content"));
    if (pages.length > 0) {
      const result = detectHtmlInCanvas(canvas);
      if (!result.supported) {
        showUnsupportedMessage(result.missing);
      } else {
        const indicatorEl = document.getElementById("page-indicator");
        const pageIndicator = indicatorEl
          ? createPageIndicatorController({
              element: indicatorEl,
              totalPages: manifest.pageCount,
            })
          : null;
        pageIndicator?.updatePages([1]);

        const renderer = initBookRenderer(result.canvas, result.gl, book, pages, {
          onActivePagesChange: (activePages) => {
            pageIndicator?.updatePages(activePages);
          },
        });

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
