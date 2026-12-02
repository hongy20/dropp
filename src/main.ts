import "./style.css";
import { type BookManifest, getBookPagePaths, resolveBook } from "./books/catalog";
import { detectHtmlInCanvas, showUnsupportedMessage } from "./gl/featureDetect";
import { createMotionLightingController } from "./gl/motionLighting";
import { DEFAULT_LIGHT_POS, initBookRenderer } from "./gl/renderer";
import { buildSpreadPairs } from "./gl/spreadLayout";
import { createPageIndicatorController } from "./pageIndicator";
import { readSettings } from "./settingsStore";
import { mountInlineSvgs } from "./svgLoader";

function applyPersistedPreferences(): void {
  const settings = readSettings();
  const supportsViewTimeline =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("animation-timeline", "view()");
  const effectiveMode =
    settings.mode !== "slide" && !supportsViewTimeline ? "slide" : settings.mode;

  document.body.dataset.mode = effectiveMode;
  document.body.dataset.layout = settings.portraitLayout;

  const settingsLink = document.getElementById("controls-settings");
  if (settingsLink instanceof HTMLAnchorElement) {
    const returnPath = `./reader.html${window.location.search}`;
    settingsLink.href = `./settings.html?return=${encodeURIComponent(returnPath)}`;
  }
}

applyPersistedPreferences();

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

function disableMotionButton(): void {
  const motionButton = document.getElementById("controls-motion-light");
  if (motionButton instanceof HTMLButtonElement) {
    motionButton.disabled = true;
    motionButton.setAttribute("aria-pressed", "false");
  }
}

const requestedBookId = new URLSearchParams(window.location.search).get("book");
const manifest = resolveBook(requestedBookId);

if (!manifest) {
  disableMotionButton();
  showBookNotFound(requestedBookId);
} else {
  document.title = `${manifest.title} — Dropp`;

  const canvas = document.getElementById("book-canvas");
  const book = document.querySelector<HTMLElement>(".book");

  if (canvas instanceof HTMLCanvasElement && book) {
    book.style.setProperty("--page-aspect", manifest.aspectRatio);
    book.setAttribute("aria-label", `${manifest.title} — Dropp Reader`);
    populateBookPages(book, manifest);

    const pages = Array.from(book.querySelectorAll<HTMLElement>(".page__content"));
    if (pages.length > 0) {
      const result = detectHtmlInCanvas(canvas);
      if (!result.supported) {
        disableMotionButton();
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

        const motionButton = document.getElementById("controls-motion-light");
        if (motionButton instanceof HTMLButtonElement) {
          const motionLighting = createMotionLightingController({
            baseLightPos: DEFAULT_LIGHT_POS,
            onLightPos: (pos) => renderer.setLightPos(pos),
          });
          if (!motionLighting.isSupported) {
            motionButton.disabled = true;
            motionButton.title = "Motion sensors are unavailable in this browser";
          } else {
            motionButton.addEventListener("click", () => {
              void motionLighting.toggle().then((enabled) => {
                motionButton.setAttribute("aria-pressed", String(enabled));
              });
            });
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
    } else {
      disableMotionButton();
    }
  } else {
    disableMotionButton();
  }
}
