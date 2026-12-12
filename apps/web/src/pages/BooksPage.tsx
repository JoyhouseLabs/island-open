import { useGuideReading } from "../companion/IslandGuide";
import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { BookOpen, FileText } from "lucide-react";
import { useShelfBooks } from "../contentStore";
import { useHomeSession } from "../HomeSession";

/**
 * This island's bookshelf: built-in classics plus the books installed for
 * its owner. Picking one opens the real-book reader.
 */
export default function BooksPage() {
  useGuideReading("共读书架");
  const navigate = useNavigate();
  const { world } = useHomeSession();
  const shelf = useShelfBooks();
  useEffect(() => {
    document.title = "共读书架 · 心灵家园";
  }, []);
  return (
    <main className="app books-page">
      <header className="books-head">
        <Link to="/library" className="small-button">
          回书屋
        </Link>
        <div>
          <h1>共读书架</h1>
          <p>
            选一本书开始阅读。共读笔记会与同书读者分享。
          </p>
        </div>
        <Link to="/read-along" className="small-button">眼镜精读</Link>
        <Link to={world.user ? "/island" : "/library"} className="small-button">
          回我的岛
        </Link>
      </header>
      {shelf === null && <p role="status">正在打开书架…</p>}
      {shelf?.length === 0 && <p>书架上暂时没有书。</p>}
      <div className="books-grid">
        {shelf?.map((book) => (
          <button
            key={book.id}
            className="book-card"
            onClick={() => navigate(`/books/${book.id}`)}
          >
            <div className={`book-spine-preview${book.pdf ? " pdf" : ""}`}>
              {book.pdf ? <FileText size={22} /> : <BookOpen size={22} />}
              <span>
                {book.hasGuidedPdf ? "原书 PDF" : book.chapters.length > 0 ? `${book.chapters.length} 页` : "PDF"}
              </span>
            </div>
            <strong>{book.title}</strong>
            <small>{book.author}</small>
            <p>{book.note}</p>
          </button>
        ))}
      </div>
    </main>
  );
}
