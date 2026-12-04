import { describe, expect, it } from "vitest";
import type { LearningCatalog } from "@island/contracts";
import { seriesOf } from "./series";

type Entry = LearningCatalog["lessons"][number];
const lesson = (id: string, series?: Entry["lesson"]["series"]): Entry => ({
  lesson: {
    id,
    title: id,
    description: "一门课。",
    minutes: 5,
    trigger: "anywhere",
    prerequisite: null,
    ...(series ? { series } : {}),
    steps: [{ id: "look", kind: "reading", title: "看一看", text: "读一读。" }],
  },
  version: 1,
  locked: false,
});
const names = (lessons: Entry[]) => lessons.map((x) => x.lesson.id);

describe("the series of a catalogue", () => {
  it("groups a series' lessons and puts them in the series' order", () => {
    const series = { id: "set", title: "系列", order: 1 };
    const [got] = seriesOf([
      lesson("third", { ...series, order: 3 }),
      lesson("alone"),
      lesson("first", series),
      lesson("second", { ...series, order: 2 }),
    ]);
    expect(got!.id).toBe("set");
    expect(got!.title).toBe("系列");
    expect(names(got!.lessons)).toEqual(["first", "second", "third"]);
  });
  it("leaves out lessons without a series", () => {
    expect(seriesOf([lesson("alone"), lesson("another")])).toEqual([]);
  });
  it("says what a series is about when its lessons do", () => {
    const [got] = seriesOf([
      lesson("first", {
        id: "set",
        title: "系列",
        order: 1,
        description: "从观察到训练。",
      }),
    ]);
    expect(got!.description).toBe("从观察到训练。");
  });
  it("reads a series the old way when its published version predates the field", () => {
    const known = seriesOf([
      lesson("first", { id: "geometry-ai", title: "几何", order: 1 }),
    ])[0]!.description;
    expect(known).toMatch(/先观察与描述/);
    const unknown = seriesOf([
      lesson("first", { id: "another-set", title: "别的", order: 1 }),
    ])[0]!.description;
    expect(unknown).toBeUndefined();
  });
  it("keeps two series apart", () => {
    const got = seriesOf([
      lesson("a1", { id: "a", title: "甲", order: 1 }),
      lesson("b1", { id: "b", title: "乙", order: 1 }),
    ]);
    expect(got.map((s) => s.id)).toEqual(["a", "b"]);
  });
});
