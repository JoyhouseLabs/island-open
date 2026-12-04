// Local design fixture. No production learning records or account data are used.
export const chapters = [
  ["会变高的圆锥", "变高后，还是原来的形状吗？"],
  ["转过来，再看看", "正面一样，侧面也一样吗？"],
  ["小猫藏在哪里", "把一个朋友，拆成几种形状。"],
  ["只换一个旋钮", "找到变化，也找到不变。"],
  ["从纸上站起来", "一张平面，怎样成为立体？"],
  ["藏起来的部分", "看不见，不代表不存在。"],
  ["给小屋一个屋顶", "用形状解决一个小问题。"],
  ["我的造型展览", "让作品讲讲你的发现。"],
] as const;

export const spreads = [
  {
    label: "遇见",
    title: "它长高了，\n还是它吗？",
    text: "这是一个圆锥。转一转，找找它的尖顶和底面。今天，我们只让它长高一点。",
    prompt: "先用眼睛看，再用手试。",
    figure: "一个有尖顶的朋友",
  },
  {
    label: "猜一猜",
    title: "先留一个\n小小猜想。",
    text: "底面保持不动，只让这个圆锥长高。你猜，它会变成另一种形体吗？",
    prompt: "猜想可以改变，也可以暂时不确定。",
    figure: "实验开始前",
  },
  {
    label: "试一试",
    title: "只改变高，\n看看会怎样。",
    text: "拖动右边的旋钮。底面一直留在原处，尖顶慢慢升高或降低。",
    prompt: "这次，我们只改变一个条件。",
    figure: "一个旋钮，一次变化",
  },
  {
    label: "比一比",
    title: "找出变化，\n也找出不变。",
    text: "左边是原来，右边是你留下的结果。两件模型用一样的尺度放在同一条基线上。",
    prompt: "哪里变了？哪里还是一样的？",
    figure: "把前后放在一起",
  },
  {
    label: "换一个",
    title: "换个朋友，\n再试一次。",
    text: "这次来到书里的是圆柱。只改变它的高，哪件事会发生？先操作，再选一个发现。",
    prompt: "新对象，能不能用上刚才的发现？",
    figure: "圆柱也有自己的旋钮",
  },
  {
    label: "我的发现",
    title: "把发现，\n留在这一页。",
    text: "说给家长听，或者写一句话：什么变了？什么没变？你的模型就是一份证据。",
    prompt: "去捏两个高矮不同的圆锥，再回来讲讲。",
    figure: "你的第一张发现卡",
  },
] as const;

export const predictions = [
  "还是圆锥",
  "变成另一种形体",
  "我还不确定",
] as const;
export type Prediction = (typeof predictions)[number];
export type Draft = {
  schemaVersion: 1;
  page: number;
  prediction: Prediction | null;
  started: boolean;
  height: number;
  result: number | null;
  transferHeight: number;
  transferChoice: "height" | "base" | null;
  transferChecked: boolean;
  note: string;
  author: "parent-scribed" | "self";
};
export const storageKey = "island-interactive-book-preview:v1";
export const initialHeight = 1.4;
export const initialDraft = (): Draft => ({
  schemaVersion: 1,
  page: 0,
  prediction: null,
  started: false,
  height: initialHeight,
  result: null,
  transferHeight: initialHeight,
  transferChoice: null,
  transferChecked: false,
  note: "",
  author: "parent-scribed",
});
const heightValid = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0.8 &&
  value <= 3.2 &&
  Math.abs(value * 10 - Math.round(value * 10)) < 1e-6;
export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Draft;
    if (
      !d ||
      d.schemaVersion !== 1 ||
      !Number.isInteger(d.page) ||
      d.page < 0 ||
      d.page >= spreads.length ||
      !(d.prediction === null || predictions.includes(d.prediction)) ||
      typeof d.started !== "boolean" ||
      (d.started && d.prediction === null) ||
      !heightValid(d.height) ||
      !(
        d.result === null ||
        (heightValid(d.result) &&
          d.started &&
          Math.abs(d.result - initialHeight) >= 0.05)
      ) ||
      !heightValid(d.transferHeight) ||
      ![null, "height", "base"].includes(d.transferChoice) ||
      typeof d.transferChecked !== "boolean" ||
      (d.transferChecked &&
        (!d.transferChoice ||
          Math.abs(d.transferHeight - initialHeight) < 0.05)) ||
      typeof d.note !== "string" ||
      d.note.length > 500 ||
      !["parent-scribed", "self"].includes(d.author)
    )
      return null;
    return {
      schemaVersion: 1,
      page: d.page,
      prediction: d.prediction,
      started: d.started,
      height: d.height,
      result: d.result,
      transferHeight: d.transferHeight,
      transferChoice: d.transferChoice,
      transferChecked: d.transferChecked,
      note: d.note,
      author: d.author,
    };
  } catch {
    return null;
  }
}
