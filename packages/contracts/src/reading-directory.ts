import type { ReadingFocus, ReadingPassage } from "./content.js";

export function readingPageRange(p: ReadingPassage) {
  return p.endPage && p.endPage !== p.page
    ? `${p.page}–${p.endPage}`
    : String(p.page);
}

/** Keep the editor's order, including a chapter that appears again later. */
export function readingDirectory(passages: ReadingPassage[]) {
  const groups: {
    name: string;
    entries: { passage: ReadingPassage; number: number }[];
  }[] = [];
  passages.forEach((passage, index) => {
    const name = passage.source.split(" · ")[0]?.trim() || "未分章";
    let group = groups.at(-1);
    if (!group || group.name !== name) {
      group = { name, entries: [] };
      groups.push(group);
    }
    group.entries.push({ passage, number: index + 1 });
  });
  return groups;
}

export function discussionOnPage(passage: ReadingPassage, page: number) {
  return passage.discussion?.filter(point => point.page <= page && page <= (point.endPage ?? point.page)) ?? [];
}

/** The same opening is shown on the phone and spoken when the call starts. */
export function readingOpening(focus: ReadingFocus, points: ReturnType<typeof discussionOnPage>) {
  const selected = focus.selection.trim();
  const line = focus.pageText.split(/[。！？\n]+/u).map(part => part.trim()).find(part => part.length >= 8);
  const text = selected || line || "";
  const words = Array.from(text);
  const quote = words.slice(0, 40).join("") + (words.length > 40 ? "…" : "");
  if (selected) return "你选的「" + quote + "」在这段话里起什么作用？";
  if (points[0]) return points[0].question;
  if (quote) return "读到「" + quote + "」这里，前后文怎样帮助你理解这句话？";
  return "我们来读第" + focus.page + "页。你想念哪一句一起看看？";
}
