import { useGuideReading } from "../companion/IslandGuide";
import { useEffect, useRef, useState } from "react";
import type { ReadingPassage } from "@island/contracts";
import PdfExcerpt from "./PdfExcerpt";
import { loadPdf, PdfPage } from "./PdfPages";

type Props = {
  title: string;
  bookId: string;
  url: string;
  bookmark: string;
  jump?: { page: number };
  passages: ReadingPassage[];
  busy: boolean;
  activePassage: string;
  paired: boolean;
  share: (text: string) => Promise<boolean>;
  showGuide: boolean;
  sharedPage: number | null;
  startPage: number;
  syncPage: (page: number) => Promise<boolean>;
  study: (id: string) => void;
};

export default function HostedSource({ bookId, title, url, bookmark, jump, passages, busy, study, showGuide, sharedPage, startPage, syncPage, activePassage, paired, share }: Props) {
  const [book, setBook] = useState<Awaited<ReturnType<typeof loadPdf>>>();
  const [localPage, setLocalPage] = useState(() => {
    const initial = showGuide ? 1 : startPage;
    try {
      const saved = Number(localStorage.getItem(bookmark));
      return Number.isSafeInteger(saved) && saved > 0 ? saved : initial;
    } catch { return initial; }
  });
  const [attempt, retry] = useState(0);
  const [failed, fail] = useState(false);
  const [width, setWidth] = useState(320);
  const preview = useRef<HTMLDivElement>(null);
  const total = book?.doc.numPages;
  const page = showGuide ? localPage : sharedPage ?? localPage;
  const restoring = useRef(false);
  const [failedPage, setFailedPage] = useState<number>();
  const syncing = !showGuide && busy;
  async function turn(next: number) {
    if (showGuide) setLocalPage(next);
    else setFailedPage(await syncPage(next) ? undefined : next);
  }
  // Upgrade an existing phone bookmark once. Later polling follows the shared position.
  useEffect(() => {
    if (showGuide || !total || sharedPage !== null || busy || restoring.current) return;
    restoring.current = true;
    void turn(Math.min(localPage, total));
  }, [showGuide, total, sharedPage, busy, localPage, syncPage]);
  const stop = passages.find(p => page >= p.page && page <= (p.endPage ?? p.page));
  useGuideReading(total && !failed ? title : undefined, page, undefined, stop?.question, bookId);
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
      setLocalPage(current => Math.min(current, result.doc.numPages));
      setBook(result);
    })().catch(() => { if (!controller.signal.aborted) fail(true); });
    return () => { controller.abort(); void loaded?.close(); };
  }, [url, attempt]);
  useEffect(() => { if (showGuide && jump) setLocalPage(jump.page); }, [jump, showGuide]);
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
      <button disabled={!total || syncing} onClick={() => void turn(1)}>从头开始</button>
    </div>
    {failed ? <p role="alert">原书暂时没有打开。<button onClick={() => retry(n => n + 1)}>重新加载</button></p>
      : !book && <p role="status">正在打开原书…</p>}
    <div ref={preview}>{book && <PdfPage book={book} pageNumber={page} width={width} />}</div>
    {failedPage !== undefined && <p role="alert">第 {failedPage} 页同步失败。<button disabled={syncing} onClick={() => void turn(failedPage)}>重试</button></p>}
    {total && <>
      <nav className="source-pages" aria-label="原书翻页">
        <button disabled={page <= 1 || syncing} onClick={() => void turn(page - 1)}>上一页</button>
        <label>第 <input key={page} aria-label="跳到原书页码" type="number" inputMode="numeric" disabled={syncing}
          min={1} max={total} defaultValue={page} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
          onBlur={e => { const n = e.currentTarget.valueAsNumber;
            e.currentTarget.value = String(page);
            if (Number.isInteger(n) && n >= 1 && n <= total && n !== page) void turn(n);
          }} /> / {total} 页</label>
        <button disabled={page >= total || syncing} onClick={() => void turn(page + 1)}>下一页</button>
      </nav>
      {stop && showGuide && (
        <button className="source-study" disabled={busy} onClick={() => study(stop.id)}>
          精读这一页 · {stop.title}
        </button>
      )}
      {showGuide && book && paired && stop?.id === activePassage && (
        <details key={activePassage + "/" + page}>
          <summary>摘选本页文字给眼镜</summary>
          <PdfExcerpt book={book} page={page} busy={busy} paired={paired} share={share} />
        </details>
      )}
    </>}
  </section>;
}
