import { ChevronLeft, House } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { useGuideReading, IslandGuideControls } from "../companion/IslandGuide";
import LibraryShelf, { useLibraryBooks } from "../reading/LibraryShelf";

export default function BooksPage() {
  useGuideReading("书架");
  const navigate = useNavigate();
  const books = useLibraryBooks();
  return (
    <main className="app books-page">
      <header className="books-head">
        <Link
          to="/library"
          className="circle-button"
          aria-label="回书屋"
          title="回书屋"
        >
          <ChevronLeft size={20} />
        </Link>
        <h1>林间书屋</h1>
        <IslandGuideControls />
        <Link
          to="/island"
          className="circle-button"
          aria-label="回我的岛"
          title="回我的岛"
        >
          <House size={18} />
        </Link>
      </header>
      <LibraryShelf
        books={books}
        open={(book) => navigate("/books/" + encodeURIComponent(book.id))}
      />
    </main>
  );
}
