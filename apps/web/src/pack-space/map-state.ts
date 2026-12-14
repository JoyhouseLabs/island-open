import {
  activityRequirements,
  packSchema,
  type CoursePack,
  type PackSpace,
} from "@island/contracts";
import { compilePackSpace, flatPackSpec } from "@island/world-core";
export type Scene = CoursePack["scenes"][number];
export type Structure = PackSpace["structures"][number];
export type Anchor = PackSpace["anchors"][number];
export type Prop = Scene["props"][number];
export type Picked = {
  group: "anchors" | "structures" | "props";
  index: number;
};
export function picked(s: Scene, p: Picked | null) {
  if (!p) return;
  return p.group === "props" ? s.props[p.index] : s.space?.[p.group][p.index];
}
export function tidy(d: CoursePack) {
  const m = d.manifest;
  if (m.schemaVersion === 2)
    for (const [i, s] of d.scenes.entries()) {
      m.map.scenes[i]!.lessons = s.space!.anchors.flatMap((a) =>
        a.lesson ? [a.lesson] : [],
      );
    }
  m.requires = [
    "lessons@1",
    ...(m.map ? ["places@1" as const] : []),
    ...(m.schemaVersion === 2 ? ["surfaces@1" as const] : []),
    ...activityRequirements(d.lessons),
  ];
  return d;
}
export function validateDraft(d: CoursePack) {
  const r = packSchema.safeParse(d);
  if (!r.success)
    return r.error.issues
      .slice(0, 3)
      .map((i) => i.path.join(".") + " · " + i.message)
      .join("；");
  for (const [i, s] of r.data.scenes.entries()) {
    try {
      if (s.space) compilePackSpace(s.space, s.ground.size);
      else
        flatPackSpec(
          s,
          r.data.manifest.map!.scenes[i]!.exits.includes("island"),
        );
    } catch (e) {
      return s.name + " · " + (e as Error).message;
    }
  }
  return "";
}
export function unique(prefix: string, items: { id: string }[]) {
  let i = 1;
  while (items.some((s) => s.id === prefix + "-" + i)) i++;
  return prefix + "-" + i;
}
export function duplicateScene(d: CoursePack, i: number) {
  const graph = d.manifest.map!;
  const scene = structuredClone(d.scenes[i]!);
  scene.id = unique("room", d.scenes);
  scene.name = ("新" + scene.name).slice(0, 12);
  d.scenes.push(scene);
  graph.scenes[i]!.exits.push(scene.id);
  graph.scenes.push({
    id: scene.id,
    exits: [d.scenes[i]!.id],
    lessons: [...graph.scenes[i]!.lessons],
  });
}
export function deleteScene(d: CoursePack, i: number) {
  const graph = d.manifest.map!;
  if (d.scenes.length < 2) return;
  const [removed] = d.scenes.splice(i, 1);
  graph.scenes.splice(i, 1);
  graph.scenes.forEach((node) => {
    node.exits = node.exits.filter((x) => x !== removed!.id);
  });
  if (graph.entry === removed!.id) graph.entry = d.scenes[0]!.id;
}
export function historyLimit(pack: CoursePack) {
  return Math.max(
    1,
    Math.min(40, Math.floor(8000000 / JSON.stringify(pack).length)),
  );
}
