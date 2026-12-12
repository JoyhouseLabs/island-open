import { useEffect, useState } from "react";
import type { loadPdf } from "./PdfPages";

type Props = {
  book: Awaited<ReturnType<typeof loadPdf>>;
  page: number;
  busy: boolean;
  paired: boolean;
  share: (text: string) => Promise<boolean>;
};

export default function PdfExcerpt({ book, page, busy, paired, share }: Props) {
  const [lines, setLines] = useState<string[]>([]);
  const [excerpt, select] = useState("");
  const [error, fail] = useState("");
  const [sent, setSent] = useState(false);
  useEffect(() => {
    let live = true;
    setLines([]);
    select("");
    setSent(false);
    fail("");
    if (page <= book.doc.numPages)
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
    <>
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
      {error && <p role="alert">{error}</p>}
    </>
  );
}
