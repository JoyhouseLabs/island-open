import { expect, it } from "vitest";
import { readWishDraft, wishPrompt, learnerView } from "@island/contracts";
import { assemble } from "../../apps/web/src/pack-space/wish-map";
import {
  itinerary,
  worldExamples,
  revise,
  rewrite,
  startWish,
} from "../../apps/web/src/pack-space/wish-world";
import { buildArchive, inspectBytes } from "./archive.mjs";
const target = { id: "test/route", title: "观察世界", spatial: true };
for (const spatial of [true, false]) {
  it.each(worldExamples)(
    "compiles and roundtrips " + (spatial ? "3D" : "flat") + " route %s",
    async (wish) => {
      const stations = itinerary(wish),
        pack = assemble(stations, { ...target, spatial });
      expect(pack.scenes).toHaveLength(3);
      expect(pack.lessons.map((l) => l.prerequisite)).toEqual([
        null,
        pack.lessons[0]!.id,
        pack.lessons[1]!.id,
      ]);
      expect(pack.manifest.map!.entry).toBe(pack.scenes[0]!.id);
      for (const [i, s] of pack.scenes.entries()) {
        const node = pack.manifest.map!.scenes[i]!;
        expect(node.exits).toContain("island");
        if (i > 0) expect(node.exits).toContain(pack.scenes[i - 1]!.id);
        if (i < 2) expect(node.exits).toContain(pack.scenes[i + 1]!.id);
        expect(node.lessons).toEqual([pack.lessons[i]!.id]);
        expect(Boolean(s.space)).toBe(spatial);
        expect(learnerView(pack.lessons[i]!).steps.at(-1)).not.toHaveProperty(
          "correctIndex",
        );
      }
      const { pack: copy } = await inspectBytes(buildArchive(pack));
      expect(copy).toEqual(pack);
    },
  );
}
it("widens the bridge and both stairs, using the prior draft each time", () => {
  const stages = itinerary("学习分数"),
    original = stages[1]!;
  const after = [
    "把桥加宽",
    "让这里变成夕阳",
    "增加一个数学实验",
    "改名为彩虹桥",
  ].reduce((item, text) => revise(item, text, true), original);
  expect(after.draft.name).toBe("彩虹桥");
  expect(after.draft.theme).toBe("sunset");
  expect(after.quiz).toEqual(original.quiz);
  expect(original.span).toBe(3);
  stages[1] = after;
  const pack = assemble(stages, target);
  expect(
    pack.scenes[1]!.space!.structures.map((s) =>
      s.kind === "platform" ? s.depth : s.kind === "stairs" ? s.width : 0,
    ),
  ).toEqual([5, 5, 0, 0, 5]);
  expect(pack.lessons[1]!.steps.map((s) => s.kind)).toEqual([
    "reading",
    "reading",
    "geometry-lab",
    "choice",
  ]);
  expect(pack.lessons[0]!.steps).toHaveLength(3);
  stages[1] = revise(after, "再次加宽，加一个杠杆实验", true);
  expect(assemble(stages, target).manifest.requires).toContain("balance-lab@1");
  expect(() => revise(stages[1]!, "加宽", true)).toThrow(/宽度/);
  expect(() => revise(after, "加宽", false)).toThrow(/平地/);
  expect(() => revise(after, "上传全校的成绩", true)).toThrow();
});
it("limits rewrite context and never accepts new scoring keys, shape or IDs from AI", async () => {
  const seed = itinerary("分数海盗岛")[0]!;
  const next = await rewrite(
    {
      label: "stub",
      generate: async (req) => {
        expect(Object.keys(req).sort()).toEqual(["draft", "spatial", "wish"]);
        const sent = wishPrompt(req).messages[1]!.content;
        expect(sent).toContain(seed.draft.invitation);
        expect(sent).not.toContain(seed.mission);
        expect(sent).not.toContain("correctIndex");
        return {
          ...seed.draft,
          name: "其他地点",
          layout: "bridge",
          invitation: "来码头看一看。",
        };
      },
    },
    "加一句邀请",
    true,
    seed,
  );
  expect(next.draft).toEqual({ ...seed.draft, invitation: "来码头看一看。" });
  expect(next.quiz).toEqual(seed.quiz);
  expect(() =>
    wishPrompt({
      wish: "改成夕阳",
      spatial: true,
      draft: { ...seed.draft, ...{ quiz: seed.quiz } },
    }),
  ).toThrow();
  await expect(
    rewrite(
      {
        label: "stub",
        generate: async () => ({ ...seed.draft, correctIndex: 1 }),
      },
      "改成夕阳",
      true,
      seed,
    ),
  ).rejects.toThrow();
});
it("appends one station to a world, prevents overflow and leaves originals untouched", async () => {
  const base = assemble(itinerary("几何"), target),
    old = buildArchive(base);
  const added = await startWish("在夕阳下建一座桥，增加数学实验", true);
  const next = assemble([added], { base, index: 1 });
  expect(next.manifest.map!.scenes[1]!.exits).toContain(next.scenes[3]!.id);
  expect(next.lessons[3]!.prerequisite).toBeNull();
  expect(() => assemble([added], { base: next, index: 0 })).toThrow(/已满/);
  expect(buildArchive(base)).toEqual(old);
});

it("keeps hands-on tasks even when a rewrite changes the story", () => {
  const path = itinerary("分数");
  const middle = path[1]!;
  const prose = {
    角色开场白: "来玩一个游戏吧。",
    问孩子的问题: "你发现什么了？",
  };
  middle.draft = readWishDraft(JSON.stringify(prose), middle.draft);
  expect(() =>
    readWishDraft(JSON.stringify({ ...prose, name: "其他地点" }), middle.draft),
  ).toThrow();
  const course = assemble(path, target).lessons[1]!;
  expect(course.steps[1]!.text).toContain("平均分成四份");
  expect(course.steps[2]).toMatchObject({
    correctIndex: 0,
    options: ["1/4", "1/3"],
  });
});
