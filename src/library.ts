import "./library.css";
import { BOOKS, type BookManifest } from "./books/catalog";
import { computeProgressRatio, readBookProgress } from "./readingStore";
import { resolveSvgUrl } from "./svgLoader";
import { attachTouchSpotlight } from "./shelfSpotlight";
import { attachLibraryViewTransitions } from "./viewTransition";

function createBookCard(book: BookManifest): HTMLLIElement {
  const item = document.createElement("li");
  item.className = "shelf__item";

  const link = document.createElement("a");
  link.className = "book-card";
  link.dataset.bookId = book.id;
  link.href = `./reader.html?book=${encodeURIComponent(book.id)}`;

  const cover = document.createElement("div");
  cover.className = "book-card__cover";
  cover.style.setProperty("--book-aspect", book.aspectRatio);

  const img = document.createElement("img");
  img.className = "book-card__img";
  img.src = resolveSvgUrl(book.coverPath);
  img.alt = `${book.title} cover`;
  img.decoding = "async";

  const meta = document.createElement("div");
  meta.className = "book-card__meta";

  const title = document.createElement("h2");
  title.className = "book-card__title";
  title.textContent = book.title;
  meta.append(title);

  if (book.subtitle) {
    const subtitle = document.createElement("p");
    subtitle.className = "book-card__subtitle";
    subtitle.textContent = book.subtitle;
    meta.append(subtitle);
  }

  const progress = readBookProgress(book.id, book.pageCount);
  const pages = document.createElement("p");
  pages.className = "book-card__pages";
  if (progress) {
    pages.textContent =
      progress.lastPage >= book.pageCount
        ? "Finished"
        : `Page ${progress.lastPage} / ${book.pageCount}`;
  } else {
    pages.textContent = `${book.pageCount} ${book.pageCount === 1 ? "page" : "pages"}`;
  }
  meta.append(pages);

  cover.append(img, meta);

  if (progress) {
    const ratio = computeProgressRatio(progress.lastPage, book.pageCount);
    const bar = document.createElement("div");
    bar.className = "book-card__progress";
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", `${book.title} reading progress`);
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", String(book.pageCount));
    bar.setAttribute("aria-valuenow", String(progress.lastPage));

    const fill = document.createElement("span");
    fill.className = "book-card__progress-fill";
    fill.style.width = `${Math.round(ratio * 100)}%`;

    bar.append(fill);
    cover.append(bar);
  }

  link.append(cover);

  const board = document.createElement("div");
  board.className = "shelf__board";
  board.setAttribute("aria-hidden", "true");

  const boardFront = document.createElement("div");
  boardFront.className = "shelf__board-front";
  const boardTop = document.createElement("div");
  boardTop.className = "shelf__board-top";
  const boardBottom = document.createElement("div");
  boardBottom.className = "shelf__board-bottom";
  board.append(boardFront, boardTop, boardBottom);

  item.append(link, board);
  return item;
}

const shelf = document.getElementById("book-shelf");
if (shelf) {
  const fragment = document.createDocumentFragment();
  for (const book of BOOKS) {
    fragment.append(createBookCard(book));
  }
  shelf.append(fragment);
  attachTouchSpotlight(shelf);
  if (BOOKS.length > 0) {
    attachLibraryViewTransitions(shelf, BOOKS[0].id);
  }
}
