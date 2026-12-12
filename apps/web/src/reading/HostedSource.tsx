import { useEffect, useRef, useState } from "react";
import type { ReadingPassage } from "@island/contracts";
import PdfExcerpt from "./PdfExcerpt";
import { loadPdf, PdfPage } from "./PdfPages";

type Props = {
  url: string;
  bookmark: string;
  jump?: { page: number };
  passages: ReadingPassage[];
  busy: boolean;
  activePassage: string;
  paired: boolean;
  share: (text: string) => Promise<boolean>;
  showGuide: boolean;
  study: (id: string) => void;
};

export default function HostedSource({ url, bookmark, jump, passages, busy, study, showGuide, activePassage, paired, share }: Props) {
  const [book, setBook] = useState<Awaited<ReturnType<typeof loadPdf>>>();
  const [page, setPage] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(bookmark));
      return Number.isSafeInteger(saved) && saved > 0 ? saved : 1;
    } catch { return 1; }
  });
  const [attempt, retry] = useState(0);
  const [failed, fail] = useState(false);
  const [width, setWidth] = useState(320);
  const preview = useRef<HTMLDivElement>(null);
  const total = book?.doc.numPages;
  const stop = passages.find(p => page >= p.page && page <= (p.endPage ?? p.page));
  useEffect(() => {
    const controller = new AbortController();
    let loaded: Awaited<ReturnType<typeof loadPdf>> | undefined;
    fail(false);
    void (async () => {
      const r = await fetch(url, { credentials: "same-origin", signal: controller.signal });
      if (!r.ok) throw Error();
      const result = await loadPdf(await r.arrayBuffer());
      if (controller.signal.aborted) { void result.close(); return; }
      loaded = result;
      setPage(current => Math.min(current, result.doc.numPages));
      setBook(result);
    })().catch(() => { if (!controller.signal.aborted) fail(true); });
    return () => { controller.abort(); void loaded?.close(); };
  }, [url, attempt]);
  useEffect(() => { if (jump) setPage(jump.page); }, [jump]);
  useEffect(() => {
    if (!total) return;
    try { localStorage.setItem(bookmark, String(page)); } catch { /* Can read without storage. */ }
  }, [page, total, bookmark]);
  useEffect(() => {
    if (!preview.current) return;
    const resize = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setWidth(Math.floor(entry.contentRect.width));
    });
    resize.observe(preview.current);
    return () => resize.disconnect();
  }, []);
  return <section className="hosted-source" aria-label="原书全文">
    <div className="source-heading"><h2>原书全文</h2>
      <button onClick={() => setPage(1)}>从头开始</button>
    </div>
    {failed ? <p role="alert">原书暂时没有打开。<button onClick={() => retry(n => n + 1)}>重新加载</button></p>
      : !book && <p role="status">正在打开原书…</p>}
    <div ref={preview}>{book && <PdfPage book={book} pageNumber={page} width={width} />}</div>
    {total && <>
      <nav className="source-pages" aria-label="原书翻页">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
        <label>第 <input key={page} aria-label="跳到原书页码" type="number" inputMode="numeric"
          min={1} max={total} defaultValue={page} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
          onBlur={e => { const n = e.currentTarget.valueAsNumber;
            if (Number.isInteger(n) && n >= 1 && n <= total) setPage(n);
            else e.currentTarget.value = String(page);
          }} /> / {total} 页</label>
        <button disabled={page >= total} onClick={() => setPage(page + 1)}>下一页</button>
      </nav>
      {stop && (showGuide || stop.id !== activePassage) && (
        <button className="source-study" disabled={busy} onClick={() => study(stop.id)}>
          {showGuide ? "精读这一页" : "将本页设为当前段落"} · {stop.title}
        </button>
      )}
      {book && paired && stop?.id === activePassage && (
        <details key={activePassage + "/" + page}>
          <summary>摘选本页文字给眼镜</summary>
          <PdfExcerpt book={book} page={page} busy={busy} paired={paired} share={share} />
        </details>
      )}
    </>}
  </section>;
}
