import { useEffect, useLayoutEffect, useState } from "react";
import type { ReadingFocus } from "@island/contracts";
import type { loadPdf } from "./PdfPages";

export type PageFocus = ReadingFocus & { ready: boolean };
export type ReportFocus = (focus: PageFocus | undefined) => void;

type Props = {
  book: Awaited<ReturnType<typeof loadPdf>>;
  page: number;
  busy: boolean;
  paired: boolean;
  hosted?: boolean;
  share: (text: string) => Promise<boolean>;
  report: ReportFocus;
};

// The parent keys this component by document and page. A page turn discards its selection.
export default function PdfExcerpt({ book, page, busy, paired, hosted, share, report }: Props) {
  const [lines, setLines] = useState<string[]>();
  const [excerpt, select] = useState("");
  const [includeLocalPage, include] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => {
    let live = true;
    void book.doc.getPage(page).then(p => p.getTextContent()).then(content => {
      if (live) setLines(content.items.flatMap(item => "str" in item && item.str.trim() ? [item.str.trim()] : []));
    }).catch(() => { if (live) setLines([]); });
    return () => { live = false; };
  }, [book, page]);
  useLayoutEffect(() => {
    report({ page, pageText: hosted || includeLocalPage ? (lines ?? []).join("\n").slice(0, 4000) : "",
      selection: excerpt.trim(), ready: lines !== undefined || !!excerpt.trim() });
    return () => report(undefined);
  }, [page, lines, excerpt, hosted, includeLocalPage, report]);
  function choose(text: string) {
    setSent(false);
    select(text.slice(0, 600));
  }
  return <details>
    <summary>选一句和小墨讨论</summary>
    {!lines?.length && lines !== undefined && <p>本页没有可提取的文字，可以输入想聊的那一句。</p>}
    {!hosted && <label><input type="checkbox" checked={includeLocalPage} onChange={e => include(e.target.checked)} />伴读时让小墨读这页文字</label>}
    <label>逐行加入摘选
      <select value="" disabled={busy} onChange={e => choose(excerpt + e.target.value)}>
        <option value="">选择文字加入摘选</option>
        {lines?.map((line, i) => <option key={i} value={line}>{line}</option>)}
      </select>
    </label>
    <label>想和小墨讨论的文字
      <textarea value={excerpt} maxLength={600} disabled={busy} onChange={e => choose(e.target.value)} />
    </label>
    {paired && <button disabled={busy || !excerpt.trim()} onClick={async () => setSent(await share(excerpt))}>
      发送到我的眼镜
    </button>}
    {sent && <p role="status">摘选已发送。</p>}
  </details>;
}
