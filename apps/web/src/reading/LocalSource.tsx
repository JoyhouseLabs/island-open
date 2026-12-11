import { useEffect, useRef, useState } from "react";
import type { ReadingPassage } from "@island/contracts";
import { loadPdf, PdfPage } from "./PdfPages";

export default function LocalSource({
  passage,
  busy,
  share,
}: {
  passage: ReadingPassage;
  busy: boolean;
  share: (s: string) => Promise<void>;
}) {
  const [book, setBook] = useState<Awaited<ReturnType<typeof loadPdf>>>();
  const [page, turn] = useState(passage.page);
  const [lines, setLines] = useState<string[]>([]);
  const [excerpt, select] = useState("");
  const [error, fail] = useState("");
  const loadId = useRef(0);
  useEffect(
    () => () => {
      loadId.current++;
    },
    [],
  );
  useEffect(
    () => () => {
      void book?.close();
    },
    [book],
  );
  useEffect(() => {
    turn(passage.page);
    select("");
  }, [passage.id, passage.page]);
  useEffect(() => {
    let live = true;
    setLines([]);
    select("");
    if (book && page <= book.doc.numPages)
      void book.doc
        .getPage(page)
        .then((p) => p.getTextContent())
        .then((text) => {
          if (live)
            setLines(
              text.items.flatMap((item) =>
                "str" in item && item.str.trim() ? [item.str.trim()] : [],
              ),
            );
        })
        .catch(() => {
          if (live) fail("本页文字无法提取，可以手动输入摘选。");
        });
    return () => {
      live = false;
    };
  }, [book, page]);
  return (
    <details>
      <summary>对照原书 · 本机 PDF</summary>
      <label>
        选择此书的 PDF
        <input
          type="file"
          accept="application/pdf"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const id = ++loadId.current;
            fail("");
            try {
              const result = await loadPdf(await file.arrayBuffer());
              if (id === loadId.current) {
                setBook(result);
                turn(passage.page);
              } else void result.close();
            } catch {
              if (id === loadId.current) fail("PDF 打开失败，请重新选择。");
            }
          }}
        />
      </label>
      {book && (
        <>
          <label>
            文件页码
            <input
              type="number"
              min="1"
              max={book.doc.numPages}
              value={page}
              onChange={(e) =>
                turn(
                  Math.max(
                    1,
                    Math.min(book.doc.numPages, Number(e.target.value) || 1),
                  ),
                )
              }
            />
          </label>
          {page <= book.doc.numPages ? (
            <PdfPage
              book={book}
              pageNumber={page}
              width={Math.min(580, window.innerWidth - 80)}
            />
          ) : (
            <p>此文件没有导读对应的页码。</p>
          )}
          <label>
            逐行加入摘选
            <select
              value=""
              onChange={(e) => select((excerpt + e.target.value).slice(0, 600))}
            >
              <option value="">选择文字加入摘选</option>
              {lines.map((s, i) => (
                <option key={i} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label>
            发送前确认摘选
            <textarea
              value={excerpt}
              maxLength={600}
              onChange={(e) => select(e.target.value)}
            />
          </label>
          <button
            disabled={busy || !excerpt.trim()}
            onClick={() => void share(excerpt)}
          >
            发送到我的眼镜
          </button>
          <small>PDF 留在本机。仅将确认的摘选发给本次登录配对的眼镜。</small>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
