import {balanceActivity} from "./activity-sdk.js";
import {
  geometryTaskSchema,
  geometryWorkSchema,
  modelTaskSchema,
  modelWorkSchema,
} from "./geometryLearning.js";
export * from "./geometryLearning.js";
import { z } from "zod";
import { sceneIds } from "./scenes.js";
const contentId = z.string().regex(/^[a-z0-9-]{2,40}$/);
const base = {
  id: contentId,
  title: z.string().trim().min(1).max(100),
  text: z.string().trim().min(1).max(4000),
};
/** The interactive pictures a reading step can show. Each is drawn by the
 *  client from the demo's id: a lesson says which one it wants, and nothing
 *  about how it looks. */
export const readingDemos = ["cat-parts"] as const;
export type ReadingDemo = (typeof readingDemos)[number];

// The one place an activity's kind is declared: a step schema per kind. The
// server's judges, the player's activities and the console's editors each
// keep a table keyed by LessonStepKind, so a kind added here and not there
// does not compile.
export const lessonStepSchema = z.discriminatedUnion("kind", [
  z
    .object({
      ...base,
      kind: z.literal("reading"),
      demo: z.enum(readingDemos).optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal("choice"),
      options: z.array(z.string().trim().min(1).max(200)).min(2).max(6),
      correctIndex: z.number().int().min(0).max(5),
    })
    .strict(),
  z.strictObject({...base,kind:z.literal(balanceActivity.kind),balance:balanceActivity.task}),
  z.object({ ...base, kind: z.literal("cat-shapes") }).strict(),
  z
    .object({
      ...base,
      kind: z.literal("geometry-lab"),
      geometry: geometryTaskSchema,
    })
    .strict(),
  z
    .object({ ...base, kind: z.literal("model-lab"), model: modelTaskSchema })
    .strict(),
]);
export const lessonSchema = z
  .object({
    id: contentId,
    title: z.string().trim().min(1).max(100),
    description: z.string().trim().min(1).max(1000),
    series: z
      .object({
        id: contentId,
        title: z.string().trim().min(1).max(100),
        order: z.number().int().min(1).max(99),
        /** What the series is about, shown above its lessons. */
        description: z.string().trim().min(1).max(300).optional(),
      })
      .strict()
      .optional(),
    goals: z.array(z.string().trim().min(1).max(200)).max(8).optional(),
    minutes: z.number().int().min(1).max(120),
    trigger: z.enum(["library", "anywhere"]),
    prerequisite: contentId.nullable().default(null),
    steps: z.array(lessonStepSchema).min(1).max(20),
  })
  .strict()
  .superRefine((lesson, ctx) => {
    if (new Set(lesson.steps.map((s) => s.id)).size !== lesson.steps.length)
      ctx.addIssue({
        code: "custom",
        message: "活动编号不能重复",
        path: ["steps"],
      });
    if (lesson.prerequisite === lesson.id)
      ctx.addIssue({
        code: "custom",
        message: "不能以前置任务引用自己",
        path: ["prerequisite"],
      });
    lesson.steps.forEach((s, i) => {
      if (
        s.kind === "geometry-lab" &&
        s.geometry.mode === "parameters" &&
        !s.geometry.target
      )
        ctx.addIssue({
          code: "custom",
          message: "参数挑战需要设定目标模型",
          path: ["steps", i, "geometry", "target"],
        });
      if (s.kind === "choice" && s.correctIndex >= s.options.length)
        ctx.addIssue({
          code: "custom",
          message: "正确选项不在选项列表中",
          path: ["steps", i, "correctIndex"],
        });
    });
  });
export type Lesson = z.infer<typeof lessonSchema>;
export type LessonStep = Lesson["steps"][number];
export type LessonStepKind = LessonStep["kind"];
/** Every kind of activity, in the order the console lists them. A lesson of
 *  these kinds needs no code; a kind that is not here is not a kind yet. */
export const lessonStepKinds = [
  "reading",
  "choice",
  "cat-shapes",
  "geometry-lab",
  "model-lab",
  balanceActivity.kind,
] as const satisfies readonly LessonStepKind[];
/** The steps of one kind. */
export type LessonStepOf<K extends LessonStepKind> = Extract<
  LessonStep,
  { kind: K }
>;
export type LearnerStep =
  | Exclude<LessonStep, { kind: "choice" }>
  | Omit<Extract<LessonStep, { kind: "choice" }>, "correctIndex">;
export type LessonView = Omit<Lesson, "steps"> & { steps: LearnerStep[] };
/** Used by the site and the offline author preview. */
export function learnerView(lesson: Lesson): LessonView {
  return {
    ...lesson,
    steps: lesson.steps.map((s) =>
      s.kind === "choice"
        ? {
            id: s.id,
            kind: s.kind,
            title: s.title,
            text: s.text,
            options: s.options,
          }
        : s,
    ),
  };
}

export const learningReturnSchema = z
  .object({
    worldId: z.string().uuid().nullable().default(null),
    scene: z.enum(sceneIds).default("island"),
    position: z
      .object({
        x: z.number().finite().min(-160).max(160),
        z: z.number().finite().min(-135).max(135),
        yaw: z.number().finite().min(-100).max(100),
      })
      .strict()
      .nullable()
      .default(null),
  })
  .strict();
export type LearningReturn = z.infer<typeof learningReturnSchema>;
export const startLearningSchema = z
  .object({
    returnContext: learningReturnSchema,
    packOrigin: z
      .strictObject({
        releaseId: z.string().uuid(),
        placeId: contentId,
        anchorId: contentId.optional(),
      })
      .optional(),
  })
  .strict();
export const catWorkSchema = z
  .object({
    headWidth: z.number().min(0.7).max(1.4),
    color: z.enum(["#e7a35b", "#97b7a3", "#91b7d5", "#c4a3cc"]),
    note: z.string().trim().max(500),
  })
  .strict();
export type CatWork = z.infer<typeof catWorkSchema>;
export const learningResponseSchema = z.union([
  z.boolean(),
  z.number().int().min(0).max(5),
  catWorkSchema,
  balanceActivity.work,
  geometryWorkSchema,
  modelWorkSchema,
]);
export type LearningResponse = z.infer<typeof learningResponseSchema>;
/** The answer to a reading step: the learner says they have read it. */
export const readingAnswerSchema = z.literal(true);
/** The answer to a choice step: the number of the option chosen, from 0. */
export const optionAnswerSchema = z.number().int().min(0);
export const learningCheckpointSchema = z
  .object({
    revision: z.number().int().min(1),
    response: learningResponseSchema,
    complete: z.boolean(),
  })
  .strict();
export type LearningSession = {
  id: string;
  lessonId: string;
  version: number;
  lesson: LessonView;
  status: "active" | "completed";
  revision: number;
  completedSteps: string[];
  responses: Record<string, LearningResponse>;
  returnContext: LearningReturn;
  updatedAt: string;
  completedAt: string | null;
  badge: string | null;
  guideHint?: string;
  packReturn?: {
    releaseId: string;
    placeId: string;
    name: string;
    anchorId?: string;
  };
  fromPack?: boolean;
};
export type LearningCatalog = {
  lessons: Array<{
    lesson: LessonView;
    version: number;
    locked: boolean;
    fromPack?: boolean;
  }>;
  sessions: LearningSession[];
};
