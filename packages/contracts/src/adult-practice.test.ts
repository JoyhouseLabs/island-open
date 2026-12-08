import { expect, it } from "vitest";
import {
  adultPracticeDraftSchema,
  adultPracticeSchema,
  practiceSheetRows,
  renderPracticeStory,
  type AdultPractice,
} from "./adult-practice.js";
import { sampleStory } from "./stories.js";

function sample(): AdultPractice {
  return {
    id: "practice-new",
    topic: "创作",
    goals: ["换位思考"],
    sortOrder: 10,
    story: sampleStory(),
    sheets: {
      mountain_end: {
        title: "这次的练习账单",
        rows: [],
        bill: { income: 15, materials: 7, hours: 2, rate: 3 },
      },
    },
  };
}
it("uses the editor's amounts in dialogue, labels and the result sheet without mutating the draft", () => {
  const exercise = sample();
  exercise.story.nodes[0]!.text = "材料要 {{mountain_end.materials}} 枚。";
  exercise.story.nodes[0]!.choices[0]!.label =
    "接受 {{mountain_end.income}} 枚";
  const result = renderPracticeStory(adultPracticeSchema.parse(exercise));
  expect(result.nodes[0]!.text).toBe("材料要 7 枚。");
  expect(result.nodes[0]!.choices[0]!.label).toBe("接受 15 枚");
  expect(practiceSheetRows(exercise.sheets!.mountain_end!).at(-1)).toEqual([
    "扣除材料和工时后",
    "2 枚",
  ]);
  expect(exercise.story.nodes[0]!.text).toContain("{{");
});
it("preserves unfinished branches as drafts and refuses broken graphs, dangling effects and bill references at publication", () => {
  const exercise = sample();
  exercise.story.nodes[0]!.choices[0]!.next = "missing";
  exercise.story.nodes[0]!.text = "{{unknown.income}}";
  exercise.flowerMoveAt = "absent";
  exercise.sheets!.start = exercise.sheets!.mountain_end!;
  expect(adultPracticeDraftSchema.safeParse(exercise).success).toBe(true);
  const parsed = adultPracticeSchema.safeParse(exercise);
  expect(parsed.success).toBe(false);
  const messages = parsed
    .error!.issues.map((issue) => issue.message)
    .join("\n");
  for (const text of [
    "不存在的故事卡",
    "清单必须挂在结局",
    "挪花动作",
    "账单引用不存在",
  ])
    expect(messages).toContain(text);
});
