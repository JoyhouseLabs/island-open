import type { ReadingPassage } from "./content.js";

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
