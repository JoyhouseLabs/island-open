import { sceneRegistry, subSceneIds } from "./scenes.js";
import type { CompanionSubject } from "./companion.js";
import { z } from "zod";

export const islandAreas = {
  flowerbed: "花圃旁",
  garden: "花园",
  nursery: "苗圃",
  village: "家园聚落",
  meadow: "草地",
  pond: "池塘",
  mountain: "山间",
  forest: "树林",
  shore: "海岸",
  wild: "岛上小径",
} as const;
type Area = keyof typeof islandAreas;
const subject = z
  .object({ id: z.string().min(1).max(96), name: z.string().min(1).max(48) })
  .strict();
const common = {
  spot: z.string().trim().min(1).max(24).optional(),
  hint: z.string().trim().min(1).max(80).optional(),
  facing: subject.nullable(),
  nearby: subject.nullable(),
};
export const islandViewSchema = z.discriminatedUnion("area", [
  z
    .object({
      ...common,
      area: z.enum(Object.keys(islandAreas) as [Area, ...Area[]]),
    })
    .strict(),
  z
    .object({
      ...common,
      area: z.literal("room"),
      room: z.enum(subSceneIds),
      reading: z
        .object({
          book: z.string().regex(/^[a-z0-9-]{2,40}$/),
          page: z.number().int().positive().max(100000),
        })
        .strict()
        .optional(),
    })
    .strict(),
  z
    .object({
      area: z.literal("learning"),
      lessonId: z.string().regex(/^[a-z0-9-]{2,40}$/),
      spot: z.string().trim().min(1).max(24),
      hint: z.string().trim().min(1).max(80),
      facing: z.null(),
      nearby: z.null(),
    })
    .strict(),
  z.object({ ...common, area: z.literal("wilderness") }).strict(),
  z
    .object({
      ...common,
      area: z.literal("place"),
      surface: z
        .string()
        .regex(/^[a-z0-9-]{2,40}$/)
        .optional(),
      anchorId: z
        .string()
        .regex(/^[a-z0-9-]{2,40}$/)
        .optional(),
      placeId: z.string().regex(/^[a-z0-9-]{2,40}$/),
      name: z.string().trim().min(1).max(12),
    })
    .strict(),
]);
export function islandLocation(view: IslandView) {
  const name =
    view.area === "learning"
      ? "学习中心"
      : view.area === "room"
        ? sceneRegistry.find((s) => s.id === view.room)!.name
        : view.area === "place"
          ? view.name
          : view.area === "wilderness"
            ? "外围探索"
            : islandAreas[view.area];
  return view.spot && view.spot !== name ? name + " · " + view.spot : name;
}
export type IslandView = z.infer<typeof islandViewSchema>;
export interface IslandObservation extends CompanionSubject<"island"> {
  view: IslandView;
}
export type IslandViewEvent =
  "areaChanged" | "facingChanged" | "nearbyChanged" | "hintChanged";
export function islandViewEvents(
  previous: IslandView | null,
  view: IslandView,
): IslandViewEvent[] {
  const events: IslandViewEvent[] = [];
  if (
    !previous ||
    previous.area !== view.area ||
    (previous.area === "learning" &&
      view.area === "learning" &&
      previous.lessonId !== view.lessonId) ||
    islandLocation(previous) !== islandLocation(view) ||
    (previous.area === "place" &&
      view.area === "place" &&
      (previous.placeId !== view.placeId ||
        previous.surface !== view.surface ||
        previous.anchorId !== view.anchorId))
  )
    events.push("areaChanged");
  if (
    previous &&
    (previous.hint !== view.hint ||
      (view.area === "room" &&
        previous.area === "room" &&
        (view.reading?.book !== previous.reading?.book ||
          view.reading?.page !== previous.reading?.page)))
  )
    events.push("hintChanged");
  for (const field of ["facing", "nearby"] as const) {
    if (
      previous?.[field]?.id !== view[field]?.id ||
      previous?.[field]?.name !== view[field]?.name
    )
      events.push(field === "facing" ? "facingChanged" : "nearbyChanged");
  }
  return events;
}
