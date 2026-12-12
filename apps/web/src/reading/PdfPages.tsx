import { useEffect, useRef, useState } from "react";

let pdfjsPromise: Promise<
  typeof import("pdfjs-dist/legacy/build/pdf.mjs")
> | null = null;
function pdfjs() {
  return (pdfjsPromise ??= (async () => {
    const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const workerUrl = new URL(
      "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
      import.meta.url,
    ).href;
    lib.GlobalWorkerOptions.workerSrc = workerUrl;
    return lib;
  })());
}

type LoadedBook = {
  close: () => Promise<void>;
  lib: Awaited<ReturnType<typeof pdfjs>>;
  doc: Awaited<
    ReturnType<Awaited<ReturnType<typeof pdfjs>>["getDocument"]>["promise"]
  >;
};

/**
 * Renders one PDF page onto a canvas, fitted to the given width. Swapping
 * `pageNumber` re-renders; unmount cleans up tasks.
 */
export function PdfPage({
  book,
  pageNumber,
  width,
}: {
  book: LoadedBook;
  pageNumber: number;
  width: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    fail(false);
    let task:
      | ReturnType<Awaited<ReturnType<typeof book.doc.getPage>>["render"]>
      | undefined;
    let cancelled = false;
    const canvasEl = canvas.current;
    if (!canvasEl) return;
    void (async () => {
      try {
        const page = await book.doc.getPage(pageNumber);
        if (cancelled) return;
        const scale = width / page.getViewport({ scale: 1 }).width;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvasEl.width = viewport.width * dpr;
        canvasEl.height = viewport.height * dpr;
        canvasEl.style.width = `${viewport.width}px`;
        canvasEl.style.height = `${viewport.height}px`;
        task = page.render({
          canvas: canvasEl,
          canvasContext: canvasEl.getContext("2d")!,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        await task.promise;
      } catch {
        if (!cancelled) fail(true);
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [book, pageNumber, width]);
  return (
    <>
      {failed && <p role="alert">本页图像无法显示，可以换页或重新选择 PDF。</p>}
      <canvas
        ref={canvas}
        aria-label={`PDF 第 ${pageNumber} 页`}
        className="pdf-page"
      />
    </>
  );
}

/** Loads a PDF document from raw bytes (fetched by the caller). */
export async function loadPdf(bytes: ArrayBuffer): Promise<LoadedBook> {
  const lib = await pdfjs();
  const task = lib.getDocument({ data: bytes });
  const doc = await task.promise;
  return { lib, doc, close: () => task.destroy() };
}
