import { describe, expect, it } from "vitest";
import {
  lessonSchema,
  lessonStepKinds,
  lessonStepSchema,
  type LessonStepKind,
  type LessonStepOf,
} from "./learning.js";

const base = { id: "look", title: "看一看", text: "读一读。" };
// One sound step of every kind. The type makes sure a new kind gets a sample
// here, and the test makes sure the list of kinds names it.
const samples = {
  reading: { ...base, kind: "reading" },
  choice: {
    ...base,
    kind: "choice",
    options: ["甲", "乙"],
    correctIndex: 1,
  },
  "cat-shapes": { ...base, kind: "cat-shapes" },
  "geometry-lab": { ...base, kind: "geometry-lab", geometry: { mode: "observe" } },
  "balance-lab": { ...base, kind:"balance-lab",balance:{mass:2,arm:3} },
  "model-lab": { ...base, kind: "model-lab", model: { mode: "train" } },
} satisfies { [K in LessonStepKind]: LessonStepOf<K> };

describe("the kinds of activity", () => {
  it("are declared once, and the list names exactly them", () => {
    expect([...lessonStepKinds].sort()).toEqual(Object.keys(samples).sort());
    for (const kind of lessonStepKinds)
      expect(lessonStepSchema.safeParse(samples[kind]).success).toBe(true);
    // Anything else is not a kind.
    expect(
      lessonStepSchema.safeParse({ ...base, kind: "quiz" }).success,
    ).toBe(false);
  });
});

describe("a reading step", () => {
  it("may ask for one of the built-in demos, and nothing else", () => {
    expect(
      lessonStepSchema.safeParse({ ...base, kind: "reading", demo: "cat-parts" })
        .success,
    ).toBe(true);
    expect(
      lessonStepSchema.safeParse({ ...base, kind: "reading", demo: "rocket" })
        .success,
    ).toBe(false);
  });
  it("is complete without the demo field, as every published lesson is", () => {
    const parsed = lessonStepSchema.parse(samples.reading);
    expect(parsed).not.toHaveProperty("demo");
  });
});

describe("the series of a lesson", () => {
  const lesson = (series: unknown) => ({
    id: "abc",
    title: "课",
    description: "一门课。",
    minutes: 5,
    trigger: "anywhere",
    prerequisite: null,
    series,
    steps: [samples.reading],
  });
  it("may say what it is about", () => {
    expect(
      lessonSchema.safeParse(
        lesson({ id: "set", title: "系列", order: 1, description: "从观察到训练。" }),
      ).success,
    ).toBe(true);
  });
  it("keeps the description short", () => {
    expect(
      lessonSchema.safeParse(
        lesson({ id: "set", title: "系列", order: 1, description: "字".repeat(301) }),
      ).success,
    ).toBe(false);
  });
  it("takes no field it does not know", () => {
    expect(
      lessonSchema.safeParse(
        lesson({ id: "set", title: "系列", order: 1, colour: "red" }),
      ).success,
    ).toBe(false);
  });
});
