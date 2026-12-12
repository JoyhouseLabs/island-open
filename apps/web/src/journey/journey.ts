import { books, type IslandView, saveCreationSchema } from "@island/contracts";
import { creationTemplate } from "../creations/templates";

export const book = books.find((b) => b.id === "lunyu-xueer")!;
export const verses = book.chapters[0]!.lines.join("").match(/[^？]+？/gu)!;
export const swatches = [
  { name: "蜜糖黄", color: "#ffbe57" },
  { name: "薄荷青", color: "#87f5cc" },
  { name: "桃花粉", color: "#fda689" },
] as const;
export const steps = [
  "收到来信",
  "书屋寻句",
  "动手做灯",
  "试走夜路",
  "朋友到家",
];
export const stages = [
  "intro",
  "book",
  "work",
  "place",
  "guest",
  "finish",
] as const;
type Spot = 0 | 1;
export type Journey = {
  at: number;
  color: number;
  night: boolean;
  previewed: boolean;
  verse: number | null;
  spot: Spot | null;
  first: Spot | null;
  compared: boolean;
};
export const initial: Journey = {
  at: 0,
  color: 0,
  night: false,
  previewed: false,
  verse: null,
  spot: null,
  first: null,
  compared: false,
};
export const chapter = (s: Journey) => [0, 1, 2, 3, 3, 4][s.at]!;
export const found = (s: Journey) =>
  s.verse !== null && !!verses[s.verse]?.includes("有朋自远方来");
export type Action =
  | "restart"
  | "go"
  | "make"
  | "back"
  | "night"
  | "home"
  | "see"
  | "compare"
  | { verse: number }
  | { color: number }
  | { spot: Spot }
  | { confirm: Spot };
export function advance(s: Journey, a: Action): Journey {
  if (a === "restart") return initial;
  if (a === "back" && s.at > 0 && s.at < 5)
    return { ...s, at: s.at - 1, first: null, compared: false };
  if (typeof a === "object") {
    if (s.at === 1 && "verse" in a && verses[a.verse])
      return { ...s, verse: a.verse };
    if (s.at === 2 && "color" in a && swatches[a.color])
      return {
        ...s,
        color: a.color,
        previewed: s.night || (s.color === a.color && s.previewed),
      };
    if (s.at === 3 && "spot" in a) return { ...s, spot: a.spot };
    if (s.at === 4 && s.compared && "confirm" in a)
      return { ...s, spot: a.confirm, at: a.confirm === 1 ? 5 : 4 };
    return s;
  }
  if (s.at === 0 && a === "go") return { ...s, at: 1 };
  if (s.at === 1 && a === "make" && found(s)) return { ...s, at: 2 };
  if (s.at === 2 && a === "night")
    return { ...s, night: !s.night, previewed: true };
  if (s.at === 2 && s.previewed && a === "home")
    return { ...s, at: 3, spot: null };
  if (s.at === 3 && s.spot !== null && a === "see")
    return { ...s, at: 4, first: s.spot };
  if (s.at === 4 && !s.compared && a === "compare")
    return { ...s, spot: s.spot === 1 ? 0 : 1, compared: true };
  return s;
}
export function restore(raw: string | null): Journey {
  try {
    const s: Journey = JSON.parse(raw ?? "null");
    if (
      !s ||
      !Number.isInteger(s.at) ||
      !stages[s.at] ||
      !Number.isInteger(s.color) ||
      !swatches[s.color] ||
      ![s.night, s.previewed, s.compared].every(
        (b) => typeof b === "boolean",
      ) ||
      ![s.spot, s.first].every((p) => p === null || p === 0 || p === 1) ||
      (s.verse !== null && (!Number.isInteger(s.verse) || !verses[s.verse])) ||
      (s.at >= 2 && !found(s)) ||
      (s.at >= 3 && !s.previewed) ||
      (s.at >= 4 && (s.spot === null || s.first === null)) ||
      (s.at === 5 && (!s.compared || s.spot !== 1))
    )
      return initial;
    return s;
  } catch {
    return initial;
  }
}
export function lampRequest(color: number) {
  const c = swatches[color]!,
    draft = creationTemplate("lamp");
  draft.blueprint.name = c.name + "迎客灯";
  for (const part of draft.blueprint.parts)
    if (part.light) {
      part.color = c.color;
      part.light.color = c.color;
    }
  return saveCreationSchema.parse({
    id: draft.id,
    expectedVersion: 0,
    idempotencyKey: crypto.randomUUID(),
    capabilities: ["creationInteractionsV1"],
    blueprint: draft.blueprint,
  });
}

// Journey hints are a projection of the current interaction only. Never include user drafts.
export function guideView(s: Journey): IslandView {
  const color = swatches[s.color]!.name;
  const base = { facing: null, nearby: null };
  switch (s.at) {
    case 0:
      return {
        ...base,
        area: "village",
        spot: "小狐狸的来信",
        hint: "小狐狸天黑来访，怕走错路。去书屋找一句迎客的话。",
      };
    case 1:
      return {
        ...base,
        area: "room",
        room: "library",
        spot: "论语 · 学而 第1页",
        reading: { book: book.id, page: 1 },
        hint: found(s)
          ? "有朋自远方来，不亦乐乎？做一盏灯，迎接小狐狸吧。"
          : s.verse === null
            ? "哪一句说到了远道而来的朋友？"
            : "「" + verses[s.verse] + "」再找找，哪句说到朋友来访？",
      };
    case 2:
      return {
        ...base,
        area: "room",
        room: "library",
        spot: "工坊 · " + color,
        hint: s.night
          ? "这是夜晚的迎客灯。带回主岛，选个地方给小狐狸指路。"
          : "同一盏灯，天黑后看起来会怎样？试试夜晚预览。",
      };
    case 3:
      return {
        ...base,
        area: "wild",
        spot:
          "岔路口 · " +
          (s.spot === null ? "选灯位" : s.spot === 0 ? "家门口" : "右边路口"),
        hint:
          s.spot === null
            ? "小狐狸要往右走。灯放哪里，他转弯前就能看见？"
            : "你能俯瞰这条路。换到小狐狸的视角，试试你的选择。",
      };
    case 4:
      return {
        ...base,
        area: "wild",
        spot: "小狐狸视角 · " + (s.spot ? "右边路口" : "家门口"),
        hint:
          (s.spot ? "右边能看到" + color + "的灯。" : "树挡住了家门口的灯。") +
          (s.compared
            ? "两处都试过了。哪儿能帮它在转弯前选对路？"
            : "换一个灯位，比较一下。"),
      };
    default:
      return {
        ...base,
        area: "village",
        spot: "小狐狸到家了",
        hint:
          "路口的" +
          color +
          "迎客灯帮朋友找到了家。如果他从另一头来，灯还放这里吗？",
      };
  }
}
