import { describe, expect, it } from "vitest";
import { lessonStepKinds, type LessonStepKind } from "@island/contracts";
import { activityOf, activities, type LessonViewStep } from "./activities";

const base = { id: "look", title: "看一看", text: "读一读。" };
// One sound step of every kind, as a learner sees it.
const steps = {
  reading: { ...base, kind: "reading" },
  choice: { ...base, kind: "choice", options: ["甲", "乙"] },
  "cat-shapes": { ...base, kind: "cat-shapes" },
  "geometry-lab": {
    ...base,
    kind: "geometry-lab",
    geometry: { mode: "observe" },
  },
  "balance-lab":{...base,kind:"balance-lab",balance:{mass:3,arm:2}},
  "model-lab": { ...base, kind: "model-lab", model: { mode: "train" } },
} satisfies { [K in LessonStepKind]: Extract<LessonViewStep, { kind: K }> };

const context = { lessonId: "abc", before: undefined };
const started = (kind: LessonStepKind) =>
  activityOf(steps[kind]).start(steps[kind], context);

describe("the activities of the learning center", () => {
  it("cover every kind of step the lesson schema knows", () => {
    for (const kind of lessonStepKinds) {
      expect(activities, kind).toHaveProperty(kind);
      expect(activityOf(steps[kind]).finish.length, kind).toBeGreaterThan(0);
    }
  });
  it("start from an answer that the same activity reads back", () => {
    for (const kind of lessonStepKinds)
      expect(
        activityOf(steps[kind]).response.safeParse(started(kind)).success,
        kind,
      ).toBe(true);
  });
  it("pick up again what they start from", () => {
    for (const kind of lessonStepKinds) {
      const activity = activityOf(steps[kind]);
      expect(
        activity.restores
          ? activity.restores(steps[kind], started(kind))
          : activity.response.safeParse(started(kind)).success,
        kind,
      ).toBe(true);
    }
  });
  it("keep a chosen option only while that option is on offer", () => {
    const activity = activityOf(steps.choice);
    expect(activity.restores!(steps.choice, 1)).toBe(true);
    expect(activity.restores!(steps.choice, 2)).toBe(false);
    expect(activity.restores!(steps.choice, -1)).toBe(false);
    expect(activity.restores!(steps.choice, "1")).toBe(false);
  });
  it("go on training from the model an earlier step left", () => {
    const lab = steps["model-lab"];
    const adapting = { ...lab, model: { mode: "adapt" as const } };
    const earlier = { type: "model" as const, weight: 1.25, note: "" };
    const adapt = activityOf(adapting);
    const train = activityOf(lab);
    expect(
      adapt.start(adapting, { ...context, before: earlier }),
    ).toMatchObject({ weight: 1.25 });
    expect(adapt.start(adapting, context)).toMatchObject({ weight: 2 });
    expect(
      train.start(lab, { ...context, before: earlier }),
    ).toMatchObject({ weight: 1 });
  });
  it("finish under their own words", () => {
    expect(activityOf(steps["cat-shapes"]).finish).toBe("完成创作");
    expect(activityOf(steps.reading).finish).toBe("完成这项活动 →");
  });
});
