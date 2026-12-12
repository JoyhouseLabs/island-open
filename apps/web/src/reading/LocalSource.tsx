import { useEffect, useRef, useState } from "react";
import type { ReadingPassage } from "@island/contracts";
import { loadPdf, PdfPage } from "./PdfPages";

export default function LocalSource({
  passage,
  busy,
  share,
  paired,
}: {
  passage: ReadingPassage;
  busy: boolean;
  share: (s: string) => Promise<boolean>;
  paired: boolean;
}) {
  const [book, setBook] = useState<Awaited<ReturnType<typeof loadPdf>>>();
  const [page, turn] = useState(passage.page);
  const [lines, setLines] = useState<string[]>([]);
  const [excerpt, select] = useState("");
  const [error, fail] = useState("");
  const loadId = useRef(0);
  const [loading, setLoading] = useState(false),
    [sent, setSent] = useState(false);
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
    select("");
  }, [passage.id, passage.page]);
  useEffect(() => {
    let live = true;
    setLines([]);
    select("");
    setSent(false);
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
            <button disabled={page <= 1} onClick={() => turn(page - 1)}>
              上一页
            </button>
            <button
              disabled={
                page === passage.page || passage.page > book.doc.numPages
              }
              onClick={() => turn(passage.page)}
            >
              回到导读页
            </button>
            <button
              disabled={page >= book.doc.numPages}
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
            disabled={busy || !paired || !excerpt.trim()}
            onClick={async () => {
              if (await share(excerpt)) {
                setSent(true);
                select("");
              }
            }}
          >
            发送到我的眼镜
          </button>
          {!paired && <p>要发送摘选，请先连接本次登录的眼镜。</p>}
          {sent && <p role="status">摘选已发送。</p>}
          <small>PDF 留在本机。仅将确认的摘选发给本次登录配对的眼镜。</small>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
