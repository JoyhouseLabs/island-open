import { describe, expect, it } from "vitest";
import { Footprints } from "lucide-react";
import { dockEntries, dockOrder, panelNames } from "./dock";
import type { SceneActivity } from "./store";

const activity = (id: string, label: string): SceneActivity => ({
  id,
  label,
  icon: Footprints,
  run: () => {},
});
const labels = (scene: string, ...activities: SceneActivity[]) =>
  dockEntries(scene, activities).map((entry) => entry.label);

describe("the dock of a scene", () => {
  it("is the same five entries all over the island", () => {
    expect(labels("island")).toEqual([
      "地图",
      "背包",
      "建造",
      "伙伴",
      "更多",
    ]);
  });

  it("shows what the scene can do ahead of the shared entries", () => {
    expect(
      labels(
        "nursery",
        activity("plant", "种植"),
        activity("walk", "逛一逛"),
      ),
    ).toEqual(["种植", "逛一逛", "地图", "背包", "更多"]);
  });

  it("keeps 建造 and 伙伴 to the island, leaving 更多 last elsewhere", () => {
    for (const scene of [
      "nursery",
      "library",
      "starlight",
      "dinosaur",
      "wilderness",
      "place",
    ])
      expect(labels(scene)).toEqual(["地图", "背包", "更多"]);
  });

  it("names every entry it can show and every panel that can open", () => {
    expect(dockOrder.map((id) => panelNames[id])).toEqual([
      "地图",
      "背包",
      "建造",
      "伙伴",
      "更多",
    ]);
    expect(panelNames.library).toBe("书屋活动");
    expect(panelNames.growth).toBe("成长与小目标");
  });
});
