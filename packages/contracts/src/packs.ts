import {
  balanceActivity,
  activityRequirements,
  reviewedActivities,
} from "./activity-sdk.js";
import { z } from "zod";
import { placeSchema } from "./content.js";
import { lessonSchema, type Lesson, type LessonView } from "./learning.js";

const id = z
  .string()
  .regex(/^[a-z0-9-]{2,40}$/, "编号需为 2–40 位小写字母、数字或连字符");
const uniqueIds = (max: number) =>
  z
    .array(id)
    .max(max)
    .refine((ids) => new Set(ids).size === ids.length, "编号不能重复");
const localScene = id.refine(
  (value) => value !== "island",
  "island 保留给返回主岛",
);

// A map describes navigation only. Geometry is a separate place definition.
const mapSchema = z.strictObject({
  entry: localScene,
  scenes: z
    .array(
      z.strictObject({
        id: localScene,
        exits: uniqueIds(16),
        lessons: uniqueIds(32),
      }),
    )
    .min(1)
    .max(16),
});
const manifestV1 = z.strictObject({
  schemaVersion: z.literal(1),
  id: z
    .string()
    .regex(/^[a-z0-9-]{2,40}\/[a-z0-9-]{2,40}$/, "请填写 发布者/包名"),
  version: z
    .string()
    .regex(/^(0|[1-9]\d{0,5})(\.(0|[1-9]\d{0,5})){2}$/, "版本示例 1.0.0"),
  title: z.string().trim().min(1).max(100),
  author: z.string().trim().min(1).max(80),
  license: z.string().trim().min(1).max(240),
  requires: z
    .array(z.enum(["lessons@1", "places@1", balanceActivity.capability]))
    .min(1)
    .max(3),
  lessons: uniqueIds(32).refine((ids) => ids.length > 0, "请至少添加一门课"),
  map: mapSchema.optional(),
  hints: z
    .array(
      z.strictObject({
        lesson: id,
        fallback: z.string().trim().min(1, "需要无模型时的固定提示").max(80),
        optionalAI: z.literal("guide@1").optional(),
      }),
    )
    .max(32)
    .optional(),
});
const manifestV2 = manifestV1.extend({
  schemaVersion: z.literal(2),
  requires: z
    .array(
      z.enum([
        "lessons@1",
        "places@1",
        "surfaces@1",
        balanceActivity.capability,
      ]),
    )
    .min(3, "立体场景需要 lessons@1、places@1、surfaces@1")
    .max(4),
  map: mapSchema,
});
export const packManifestSchema = z.discriminatedUnion("schemaVersion", [
  manifestV1,
  manifestV2,
]);
export type PackManifest = z.infer<typeof packManifestSchema>;

const coord = z.number().int().min(-20).max(19);
const span = z.number().int().min(1).max(20);
const height = span.max(8);
const base = {
  id: id.refine((v) => v !== "ground", "ground 留给地面"),
  x: coord,
  z: coord,
};
const structure = z.discriminatedUnion("kind", [
  z.strictObject({
    ...base,
    kind: z.literal("platform"),
    width: span,
    depth: span,
    top: height,
  }),
  z.strictObject({ ...base, kind: z.literal("pillar"), top: height }),
  z.strictObject({
    ...base,
    kind: z.literal("stairs"),
    width: span,
    rise: height,
    rotation: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  }),
]);
// Anchors name a unit tile. The runtime derives its centre and standing height.
const spaceSchema = z.strictObject({
  entry: id,
  structures: z.array(structure).min(1).max(32),
  anchors: z
    .array(
      z.strictObject({
        id,
        label: z.string().trim().min(1).max(18),
        surface: id,
        x: coord,
        z: coord,
        lesson: id.optional(),
      }),
    )
    .min(2)
    .max(40),
});
export type PackSpace = z.infer<typeof spaceSchema>;
export const packSceneSchema = placeSchema
  .safeExtend({ space: spaceSchema.optional() })
  .refine(
    (scene) => !scene.ambience.assetId,
    "暂不支持引用站点私有素材，请移除 ambience.assetId",
  );

export const packSchema = z
  .strictObject({
    manifest: packManifestSchema,
    lessons: z.array(lessonSchema).max(32),
    scenes: z.array(packSceneSchema).max(16),
  })
  .superRefine(({ manifest: m, lessons, scenes }, ctx) => {
    function issue(path: (number | string)[], message: string) {
      ctx.addIssue({ code: "custom", path, message });
    }
    if (
      !m.requires.includes("lessons@1") ||
      !!m.map !== m.requires.includes("places@1") ||
      new Set(m.requires).size !== m.requires.length
    )
      issue(
        ["manifest", "requires"],
        "课程需要 lessons@1，带地图时还需 places@1，各写一次",
      );
    if (m.schemaVersion === 2 && !m.requires.includes("surfaces@1"))
      issue(["manifest", "requires"], "缺少 surfaces@1");
    const needed = activityRequirements(lessons);
    for (const plugin of reviewedActivities) {
      if (
        needed.includes(plugin.capability) !==
        m.requires.includes(plugin.capability)
      )
        issue(
          ["manifest", "requires"],
          "请按实验实际使用情况声明 " + plugin.capability,
        );
    }
    for (const [kind, ids, entries] of [
      ["lessons", m.lessons, lessons],
      ["scenes", m.map?.scenes.map((s) => s.id) ?? [], scenes],
    ] as const) {
      if (ids.length !== entries.length) issue([kind], "文件数量与清单不同");
      ids.forEach((key, i) => {
        if (key !== entries[i]?.id)
          issue([kind, i, "id"], "文件编号应为 " + key);
      });
    }
    for (const problem of lessonReferenceProblems(lessons)) {
      issue(["lessons", problem.index, problem.field], problem.message);
    }
    const guided = new Set<string>();
    m.hints?.forEach((hint, i) => {
      if (!m.lessons.includes(hint.lesson) || guided.has(hint.lesson))
        issue(
          ["manifest", "hints", i, "lesson"],
          "提示必须对应包内的一门课，每课限一条",
        );
      guided.add(hint.lesson);
    });
    const spatial = m.schemaVersion === 2;
    if (spatial && m.map && m.map.scenes.length > 4)
      issue(["manifest", "map"], "立体地图最多四个场景");
    scenes.forEach((scene, i) => {
      if (!!scene.space !== spatial)
        issue(
          ["scenes", i, "space"],
          spatial ? "需要立体场景定义" : "格式 1 不支持立体场景",
        );
      if (!spatial || !scene.space) return;
      const { shape, size } = scene.ground;
      if (
        shape !== "square" ||
        size > 40 ||
        size % 2 !== 0 ||
        scene.props.length
      )
        issue(
          ["scenes", i],
          "立体试玩仅支持边长 30–40 的偶数正方形空地，暂不支持 props",
        );
      const assigned = scene.space.anchors.flatMap((a) =>
        a.lesson ? [a.lesson] : [],
      );
      const list = m.map?.scenes[i]?.lessons ?? [];
      if (
        assigned.length !== list.length ||
        list.some((key) => !assigned.includes(key))
      )
        issue(
          ["scenes", i, "space", "anchors"],
          "每门场景课程需绑定且只绑定一个锚点",
        );
    });
    if (!m.map) return;
    const { entry, scenes: nodes } = m.map;
    const graph = new Map(nodes.map((n) => [n.id, n.exits]));
    if (!graph.has(entry))
      issue(["manifest", "map", "entry"], "入口场景不存在");
    const reach = (start: string) => {
      const visited = new Set([start]);
      for (const key of visited)
        for (const next of graph.get(key) ?? []) visited.add(next);
      return visited;
    };
    const fromEntry = reach(entry);
    nodes.forEach((n, i) => {
      const path = ["manifest", "map", "scenes", i];
      if (nodes.findIndex((other) => other.id === n.id) !== i)
        issue([...path, "id"], "场景编号重复");
      if (!fromEntry.has(n.id))
        issue([...path, "id"], "从入口无法到达 " + n.id);
      if (!reach(n.id).has("island"))
        issue([...path, "exits"], "需要一条返回主岛 island 的路径");
      for (const next of n.exits)
        if (next !== "island" && !graph.has(next))
          issue([...path, "exits"], "找不到目标场景 " + next);
      for (const key of n.lessons)
        if (!m.lessons.includes(key))
          issue([...path, "lessons"], "找不到课程 " + key);
    });
    for (const key of m.lessons)
      if (!nodes.some((n) => n.lessons.includes(key)))
        issue(["manifest", "map", "scenes"], "地图中没有课程入口 " + key);
  });
export type CoursePack = z.infer<typeof packSchema>;
export type PackPreview = Pick<CoursePack, "manifest" | "scenes"> & {
  lessons: LessonView[];
};

/** Cross-file rules for both contributors' directories and portable packs. */
export function lessonReferenceProblems(lessons: Lesson[], folder = "包内") {
  const issues: { index: number; field: string; message: string }[] = [];
  const byId = new Map(lessons.map((l) => [l.id, l]));
  const visited = new Set<string>();
  const series = new Map<
    string,
    { first: Lesson; orders: Map<number, string> }
  >();
  lessons.forEach((lesson, index) => {
    const file = lesson.id + ".json";
    const add = (field: string, message: string) =>
      issues.push({ index, field, message });
    if (lesson.prerequisite && !byId.has(lesson.prerequisite))
      add(
        "prerequisite",
        file +
          "：前置课程 " +
          lesson.prerequisite +
          " 不在 " +
          folder +
          " 里。",
      );
    const path = new Set<string>();
    let cur: Lesson | undefined = lesson;
    while (cur && !visited.has(cur.id)) {
      if (path.has(cur.id)) {
        add(
          "prerequisite",
          file + "：前置课程形成循环 " + [...path, cur.id].join(" → "),
        );
        break;
      }
      path.add(cur.id);
      cur = cur.prerequisite ? byId.get(cur.prerequisite) : undefined;
    }
    for (const key of path) visited.add(key);
    const s = lesson.series;
    if (!s) return;
    const seen = series.get(s.id) ?? {
      first: lesson,
      orders: new Map<number, string>(),
    };
    series.set(s.id, seen);
    for (const field of ["title", "description"] as const)
      if (seen.first.series?.[field] !== s[field])
        add(
          "series",
          file +
            " 与 " +
            seen.first.id +
            ".json 对系列 " +
            s.id +
            " 的" +
            (field === "title" ? "名称" : "介绍") +
            "写得不一样。",
        );
    const other = seen.orders.get(s.order);
    if (other)
      add(
        "series",
        file +
          " 与 " +
          other +
          " 在系列 " +
          s.id +
          " 里都是第 " +
          s.order +
          " 课。",
      );
    seen.orders.set(s.order, file);
  });
  return issues;
}

export const packComposeSchema = z.strictObject({
  manifest: manifestV1,
  sources: z
    .array(z.strictObject({ id, revision: z.string().min(1).max(80) }))
    .min(1)
    .max(48),
  prerequisites: z
    .array(z.strictObject({ lesson: id, requires: id.nullable() }))
    .max(32),
  rightsConfirmed: z.literal(true),
});
export type PackComparison = {
  base: string;
  version: string;
  added: string[];
  changed: string[];
  removed: string[];
};
export const releaseChangeSchema = z.strictObject({
  action: z.enum(["publish", "retire", "disable", "restore", "discard"]),
  revision: z.number().int().nonnegative(),
  operation: z.string().uuid(),
});
export const bindingChangeSchema = z.strictObject({
  action: z.enum(["add", "remove"]),
  revision: z.number().int().nonnegative(),
  operation: z.string().uuid(),
});
export const lessonExportSchema = z.strictObject({
  publisher: id,
  author: z.string().trim().min(1).max(80),
  license: z.string().trim().min(1).max(240),
  version: z.number().int().min(1).max(999999),
});
export type ReleaseChange = z.infer<typeof releaseChangeSchema>;
export type BindingChange = z.infer<typeof bindingChangeSchema>;
export type PackRelease = {
  publishBlocked?: string;
  references: number;
  active: number;
  bytes: number;
  id: string;
  revision: number;
  source: "local-file" | `hub:${string}`;
  sha256: string;
  state: "pending" | "published" | "retired" | "disabled";
  manifest: PackManifest;
};
export type PackOffer = {
  source: PackRelease["source"];
  id: string;
  version: string;
  title: string;
  author: string;
  name: string;
  added: boolean;
  revision: number;
  disabled: boolean;
  lessonId: string | null;
  mapEntry: string | null;
  lessonIds: string[];
  completion: "pending" | "granted" | null;
  hint: string | null;
};

export type PackPlace = {
  releaseId: string;
  title: string;
  config: z.infer<typeof packSceneSchema>;
  homeGate: boolean;
  exits: { id: string; name: string }[];
  lessons: {
    id: string;
    title: string;
    locked: boolean;
    completed: boolean;
    hint: string | null;
    prerequisite: string | null;
  }[];
};
