import { z } from "zod";
import { storyDraftSchema, storyIssues } from "./stories.js";

export const practiceSettings = [
  "sunroom",
  "workshop",
  "kitchen",
  "evening",
  "rehearsal",
  "model",
] as const;
const key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/);
const amount = z.number().int().min(0).max(100000);
const billSchema = z
  .object({ income: amount, materials: amount, hours: amount, rate: amount })
  .strict();
const sheetSchema = z
  .object({
    title: z.string().trim().min(1).max(60),
    rows: z
      .array(
        z.tuple([
          z.string().trim().min(1).max(60),
          z.string().trim().min(1).max(180),
        ]),
      )
      .max(16),
    bill: billSchema.optional(),
  })
  .strict();

export const adultPracticeDraftSchema = z
  .object({
    id: z
      .string()
      .regex(
        /^practice-[a-z0-9][a-z0-9-]{0,30}$/,
        "编号应以 practice- 开头，后接小写字母或数字",
      ),
    topic: z.string().trim().min(1).max(60),
    goals: z.array(z.string().trim().min(1).max(40)).min(1).max(12),
    sortOrder: z.number().int().min(0).max(99999),
    setting: z.enum(practiceSettings).optional(),
    flowerMoveAt: key.optional(),
    sheets: z.record(key, sheetSchema).optional(),
    story: storyDraftSchema,
  })
  .strict();
export type AdultPractice = z.infer<typeof adultPracticeDraftSchema>;
export type PracticeSheet = z.infer<typeof sheetSchema>;
export type PracticeSetting = (typeof practiceSettings)[number];

function fillBillValues(
  text: string,
  exercise: AdultPractice,
  missing: Set<string>,
) {
  return text.replace(/\{\{([^{}]+)\}\}/g, (token, ref: string) => {
    const [ending, field, extra] = ref.split(".");
    const bill = exercise.sheets?.[ending ?? ""]?.bill;
    if (extra === undefined && bill && field && Object.hasOwn(bill, field))
      return String(bill[field as keyof typeof bill]);
    missing.add(token);
    return token;
  });
}

export function renderPracticeStory(
  exercise: AdultPractice,
  missing = new Set<string>(),
) {
  const render = (text: string) => fillBillValues(text, exercise, missing);
  return {
    ...exercise.story,
    synopsis: render(exercise.story.synopsis),
    nodes: exercise.story.nodes.map((node) => ({
      ...node,
      text: render(node.text),
      choices: node.choices.map((choice) => ({
        ...choice,
        label: render(choice.label),
      })),
    })),
  };
}

export function adultPracticeIssues(exercise: AdultPractice): string[] {
  const missing = new Set<string>();
  const story = renderPracticeStory(exercise, missing);
  const issues = storyIssues(story);
  if (new Set(exercise.goals).size !== exercise.goals.length)
    issues.push("练习意图有重复");
  const endings = story.nodes.filter((node) => node.kind === "ending");
  if (endings.length < 2) issues.push("至少需要两个不同的结局");
  if (
    exercise.flowerMoveAt &&
    !story.nodes.some((node) => node.id === exercise.flowerMoveAt)
  )
    issues.push("挪花动作指向不存在的情节");
  for (const [id, sheet] of Object.entries(exercise.sheets ?? {})) {
    if (!endings.some((node) => node.id === id))
      issues.push(`清单必须挂在结局上：${id}`);
    if (!sheet.bill && !sheet.rows.length)
      issues.push(`结局清单需要至少一行或一份模拟账单：${id}`);
  }
  for (const token of missing) issues.push(`账单引用不存在：${token}`);
  if (!storyDraftSchema.safeParse(story).success)
    issues.push("替换账单数字后，情节或选项文字过长");
  return issues;
}

export const adultPracticeSchema = adultPracticeDraftSchema.superRefine(
  (exercise, ctx) => {
    for (const message of adultPracticeIssues(exercise))
      ctx.addIssue({ code: "custom", message });
  },
);

export function practiceSheetRows(sheet: PracticeSheet): [string, string][] {
  const b = sheet.bill;
  if (!b) return sheet.rows;
  return [
    ["收到", `${b.income} 枚`],
    ["材料", `${b.materials} 枚`],
    ["付出的时间", `${b.hours} 小时 × ${b.rate} 枚`],
    ["扣除材料和工时后", `${b.income - b.materials - b.hours * b.rate} 枚`],
    ...sheet.rows,
  ];
}
