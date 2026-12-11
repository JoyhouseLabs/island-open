import type { MenuPanel, SceneActivity } from "./store";

/** The shared entries of every dock, after what the scene can do. */
export const dockOrder = ["map", "bag", "build", "partners", "more"] as const;
export type DockPanel = (typeof dockOrder)[number];

/** What each shared panel is called, on the dock and on its dialog. */
export const panelNames: Record<Exclude<MenuPanel, null>, string> = {
  map: "地图",
  bag: "背包",
  build: "建造",
  partners: "伙伴",
  more: "更多",
  library: "书屋活动",
  growth: "成长与小目标",
};

/** The shared entries of the dock in a scene. 建造 and 伙伴 are top level on
 *  the island, where most of what they hold is used; in every other scene
 *  更多 holds them, so the dock stays to what can be done there. */
export const dockPanelsOf = (scene: string): DockPanel[] =>
  dockOrder.filter(
    (id) => scene === "island" || (id !== "build" && id !== "partners"),
  );

/** What the dock shows in a scene: what can be done there, then its shared entries. */
export function dockEntries(
  scene: string,
  activities: readonly SceneActivity[] = [],
) {
  return [
    ...activities.map(({ id, label }) => ({ id, label })),
    ...dockPanelsOf(scene).map((id) => ({ id, label: panelNames[id] })),
  ];
}
