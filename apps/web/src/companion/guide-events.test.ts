import { describe, expect, it } from "vitest";
import {
  islandLocation,
  islandViewEvents,
  islandViewSchema,
  subSceneIds,
} from "@island/contracts";
import { libraryFeatures } from "@island/world-core";
import { IslandGuideStream } from "./guide-events";
import { roomSite } from "./guide-sites";

describe("island guide event stream", () => {
  const view = {
    ...roomSite("library", libraryFeatures.table),
    facing: null,
    nearby: null,
  };
  it("validates all built-in rooms and detects landmarks in the same room", () => {
    for (const room of subSceneIds)
      expect(
        islandViewSchema.safeParse({ ...view, ...roomSite(room, null) })
          .success,
      ).toBe(true);
    expect(islandLocation(view)).toBe("林间书屋 · 阅读角");
    const wall = { ...view, ...roomSite("library", libraryFeatures.pavilion) };
    expect(islandViewEvents(view, wall)).toContain("areaChanged");
    expect(islandViewEvents(wall, wall)).toEqual([]);
  });
  it("projects reading above selection and live surroundings without replaying old activity", () => {
    const feed = new IslandGuideStream();
    feed.emit({ type: "scene.observed", view }, 0);
    feed.emit({ type: "activity.observed", activity: "note.written" }, 0);
    expect(feed.snapshot(100)).toEqual(view);
    feed.emit({ type: "activity.observed", activity: "collect.picked" }, 200);
    expect(feed.snapshot(300)?.hint).toContain("背包");
    feed.emit({ type: "partner.selected", name: "团团" });
    expect(feed.snapshot(400)?.hint).toContain("团团");
    feed.emit({
      type: "reading.focused",
      title: "论语",
      page: 1,
      line: "学而时习之",
    });
    feed.emit({ type: "scene.observed", view }, 500);
    expect(feed.snapshot(600)?.hint).toContain("学而时习之");
    feed.emit({ type: "reading.closed" });
    feed.emit({ type: "partner.selected", name: null });
    expect(feed.snapshot(700)).toEqual(view);
    expect(feed.snapshot(5000)).toBeNull();
  });
  it("drops transient hints after six seconds and bounds public excerpts", () => {
    const feed = new IslandGuideStream();
    feed.emit({ type: "activity.observed", activity: "tree.planted" }, 0);
    feed.emit({ type: "scene.observed", view }, 6500);
    expect(feed.snapshot(6500)).toEqual(view);
    feed.emit({
      type: "reading.focused",
      title: "🌈".repeat(30),
      line: "🌱".repeat(100),
      page: 240,
    });
    expect(islandViewSchema.safeParse(feed.snapshot()).success).toBe(true);
  });
});
