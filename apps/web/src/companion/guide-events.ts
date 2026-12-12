import type { IslandView } from "@island/contracts";

// A short-lived projection of one visible scene. No history, private input or
// gameplay actions are sent over the wire. Other consumers keep their own state.
export type GuideEvent =
  | { type: "journey.changed"; view: IslandView | null }
  | { type: "scene.observed"; view: IslandView | null }
  | {
      type: "reading.focused";
      title: string;
      page?: number;
      line?: string;
      question?: string;
      bookId?: string;
    }
  | { type: "reading.closed" }
  | { type: "partner.selected"; name: string | null }
  | { type: "activity.observed"; activity: string };

const prompts = new Map([
  ["tree.planted", "看看新种的树。过一段时间回来，哪些地方会先改变？"],
  ["flower.planted", "观察新花和附近的颜色。你想怎样搭配下一朵？"],
  ["plant.grown", "找一找植物长高的地方，叶子也有变化吗？"],
  ["collect.picked", "打开背包看一看，刚才捡到的东西有什么用？"],
  ["weather.changed", "留意光线和声音，天气变化后有什么不同？"],
  ["animal.petted", "停一会儿，观察伙伴的动作有什么变化。"],
]);

function clip(value: string, limit: number) {
  let result = "";
  for (const char of value.trim()) {
    if (result.length + char.length > limit) return result + "…";
    result += char;
  }
  return result;
}

function bookView(
  event: Extract<GuideEvent, { type: "reading.focused" }>,
): IslandView {
  const { title, page, line } = event;
  const suffix = page ? " · 第" + page + "页" : "";
  const excerpt = clip(line ?? "", 52);
  return {
    area: "room",
    room: "library",
    ...(event.bookId && page ? { reading: { book: event.bookId, page } } : {}),
    spot: clip(title, Math.min(10, 23 - suffix.length)) + suffix,
    hint: event.question?.trim()
      ? clip(event.question, 79)
      : excerpt
        ? "「" + excerpt + "」你会怎样用自己的话解释这句？"
        : page
          ? "读到这里，哪一句最值得再想一想？"
          : "选一本书，点一句想读懂的话，再问小墨。",
    facing: null,
    nearby: null,
  };
}

export class IslandGuideStream {
  private journey: IslandView | null = null;
  private scene: IslandView | null = null;
  private reading: IslandView | null = null;
  private partner: string | null = null;
  private activity: { hint: string; until: number } | null = null;
  private sampledAt = 0;

  emit(event: GuideEvent, now = Date.now()) {
    switch (event.type) {
      case "journey.changed":
        this.journey = event.view;
        break;
      case "scene.observed":
        this.scene = event.view;
        this.sampledAt = now;
        break;
      case "reading.focused":
        this.reading = bookView(event);
        this.activity = null;
        break;
      case "reading.closed":
        this.reading = null;
        break;
      case "partner.selected":
        this.partner = event.name;
        break;
      case "activity.observed": {
        const hint = prompts.get(event.activity);
        if (hint && !this.reading && !this.partner)
          this.activity = { hint, until: now + 6000 };
        break;
      }
    }
  }

  snapshot(now = Date.now()): IslandView | null {
    if (this.journey) return this.journey;
    if (this.reading) return this.reading;
    if (!this.scene || now - this.sampledAt > 3500) return null;
    if (this.partner)
      return {
        ...this.scene,
        facing: null,
        nearby: null,
        hint:
          "正在查看" +
          clip(this.partner, 24) +
          "的档案。看看它的特征，你最想了解什么？",
      };
    if (this.activity && now < this.activity.until)
      return { ...this.scene, hint: this.activity.hint };
    return this.scene;
  }
}
