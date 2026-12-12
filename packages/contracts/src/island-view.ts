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
export const islandViewSchema = z
  .object({
    area: z.enum(Object.keys(islandAreas) as [Area, ...Area[]]),
    facing: subject.nullable(),
    nearby: subject.nullable(),
  })
  .strict();
export type IslandView = z.infer<typeof islandViewSchema>;
export interface IslandObservation extends CompanionSubject<"island"> {
  view: IslandView;
}
export type IslandViewEvent = "areaChanged" | "facingChanged" | "nearbyChanged";
export function islandViewEvents(
  previous: IslandView | null,
  view: IslandView,
): IslandViewEvent[] {
  const events: IslandViewEvent[] = [];
  if (previous?.area !== view.area) events.push("areaChanged");
  for (const field of ["facing", "nearby"] as const) {
    if (
      previous?.[field]?.id !== view[field]?.id ||
      previous?.[field]?.name !== view[field]?.name
    )
      events.push(field === "facing" ? "facingChanged" : "nearbyChanged");
  }
  return events;
}
