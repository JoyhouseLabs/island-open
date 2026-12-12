import { useEffect, useRef, useState } from "react";
import type { ReadingPassage } from "@island/contracts";
import PdfExcerpt, { type ReportFocus } from "./PdfExcerpt";
import { loadPdf, PdfPage } from "./PdfPages";

export default function LocalSource({
  passage,
  busy,
  share,
  report,
  paired,
}: {
  passage: ReadingPassage;
  busy: boolean;
  report: ReportFocus;
  share: (s: string) => Promise<boolean>;
  paired: boolean;
}) {
  const [book, setBook] = useState<Awaited<ReturnType<typeof loadPdf>>>();
  const [page, turn] = useState(passage.page);
  const [opened, setOpened] = useState(false);
  const [error, fail] = useState("");
  const loadId = useRef(0);
  const [loading, setLoading] = useState(false);
  const preview = useRef<HTMLDivElement>(null);
  const [width, fit] = useState(360);
  useEffect(() => {
    if (!book || !preview.current) return;
    const resize = new ResizeObserver(([r]) => {
      if (r && r.contentRect.width > 0)
        fit(Math.max(1, Math.floor(r.contentRect.width)));
    });
    resize.observe(preview.current);
    return () => resize.disconnect();
  }, [book]);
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
  }, [passage.id, passage.page]);
  return (
    <details onToggle={event => setOpened(event.currentTarget.open)}>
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
            setLoading(true);
            e.target.value = "";
            try {
              const result = await loadPdf(await file.arrayBuffer());
              if (id === loadId.current) {
                setBook(result);
                turn(passage.page);
              } else void result.close();
            } catch {
              if (id === loadId.current) {
                setBook(undefined);
                fail("PDF 打开失败，请选择可以在本机打开的 PDF 文件。");
              }
            } finally {
              if (id === loadId.current) setLoading(false);
            }
          }}
        />
      </label>
      {loading && <p role="status">正在本机打开 PDF…</p>}
      {book && (
        <>
          <label>
            文件页码
            <input
              disabled={busy}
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
          <div className="reading-actions">
            <button disabled={busy || page <= 1} onClick={() => turn(page - 1)}>
              上一页
            </button>
            <button
              disabled={
                busy || page === passage.page || passage.page > book.doc.numPages
              }
              onClick={() => turn(passage.page)}
            >
              回到导读页
            </button>
            <button
              disabled={busy || page >= book.doc.numPages}
              onClick={() => turn(page + 1)}
            >
              下一页
            </button>
          </div>
          <small>
            当前第 {page} 页，共 {book.doc.numPages} 页。PDF 只在本机打开。
          </small>
          <div ref={preview}>
            {page <= book.doc.numPages ? (
              <PdfPage book={book} pageNumber={page} width={width} />
            ) : (
              <p>此文件没有导读对应的页码，请核对版本或手动选页。</p>
            )}
          </div>
          {opened && page <= book.doc.numPages && <PdfExcerpt key={loadId.current + "/" + passage.id + "/" + page} report={report} book={book} page={page} paired={paired && page >= passage.page && page <= (passage.endPage ?? passage.page)} busy={busy} share={share} />}
          <small>PDF 留在本机。可选一句或勾选本页文字供小墨伴读。</small>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
