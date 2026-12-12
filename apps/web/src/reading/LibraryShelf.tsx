import { BookOpen, ChevronRight, FileText } from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import type { Book } from "@island/contracts";
import { api } from "../api";
import { useIslandConfig, useShelfBooks } from "../contentStore";
import "./library-shelf.css";

export type LibraryBook = Book & { guided?: boolean };

export function usesGuide(book: LibraryBook) {
  return !!(book.hasGuidedPdf || book.guided);
}

// The island shelf determines visibility and order. Match the owner's guide
// metadata by id, including books with passages but no hosted PDF.
export function useLibraryBooks(account?: string) {
  const books = useShelfBooks();
  const scope = useIslandConfig();
  const owner = scope.worldId ? null : (account ?? scope.userId);
  const [catalog, setCatalog] = useState<{ owner: string; ids: Set<string> }>();
  useEffect(() => {
    if (!owner) return;
    let active = true;
    void api<{ books: { id: string }[] }>("/guided/books")
      .then(({ books }) => new Set(books.map((book) => book.id)))
      .catch(() => new Set<string>())
      .then((ids) => {
        if (active) setCatalog({ owner, ids });
      });
    return () => {
      active = false;
    };
  }, [owner]);
  return useMemo<LibraryBook[] | null>(() => {
    if (!books || (owner && catalog?.owner !== owner)) return null;
    return owner
      ? books.map((book) =>
          catalog?.ids.has(book.id) ? { ...book, guided: true } : book,
        )
      : books;
  }, [books, owner, catalog]);
}

export default function LibraryShelf({
  books,
  open,
}: {
  books: LibraryBook[] | null;
  open: (book: LibraryBook, index: number) => void;
}) {
  if (!books) return <p role="status">正在打开书架…</p>;
  if (!books.length) return <p>书架上暂时没有书。</p>;
  return (
    <div className="library-shelf">
      {books.map((book, index) => {
        const pdf = book.hasGuidedPdf || !!book.pdf;
        const Icon = pdf ? FileText : BookOpen;
        return (
          <button
            key={book.id}
            className="shelf-book"
            onClick={() => open(book, index)}
          >
            <span className="library-cover" aria-hidden="true">
              <Icon size={22} strokeWidth={1.6} />
            </span>
            <span className="shelf-book-info">
              <strong>{book.title}</strong>
              <small>
                {book.author} ·{" "}
                {pdf ? "原书 PDF" : book.chapters.length + " 页"}
              </small>
              {book.note && <span className="library-note">{book.note}</span>}
            </span>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
