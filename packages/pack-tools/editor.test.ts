import { it, expect } from "vitest";
import { readDirectory, buildArchive, inspectBytes } from "./archive.mjs";
import { fileURLToPath } from "node:url";
import {
  duplicateScene,
  deleteScene,
  validateDraft,
  tidy,
} from "../../apps/web/src/pack-space/map-state";
import { balanceActivity, registerActivities } from "@island/contracts";
const sample = (name: string) =>
  readDirectory(
    fileURLToPath(new URL("../../examples/" + name + "/", import.meta.url)),
  );
it("uses the same path checks when copying and reconnecting scenes", async () => {
  const draft = await sample("geometry-kingdom");
  duplicateScene(draft, 0);
  expect(validateDraft(draft)).toBe("");
  draft.manifest.map!.scenes[2]!.exits = [];
  expect(validateDraft(draft)).not.toBe("");
  deleteScene(draft, 2);
  expect(validateDraft(draft)).toBe("");
  draft.scenes[0]!.space!.structures.shift();
  expect(validateDraft(draft)).not.toBe("");
});
it("derives exact reviewed plugin capabilities in maps and refuses duplicate registrations", async () => {
  const draft = await sample("forest-study"),
    lab = await sample("balance-lab");
  draft.lessons[0]!.steps.push(lab.lessons[0]!.steps[0]!);
  expect(() => buildArchive(draft)).toThrow(/balance-lab/);
  const result = await inspectBytes(buildArchive(tidy(draft)));
  expect(result.pack.manifest.requires).toContain("balance-lab@1");
  expect(() => registerActivities(balanceActivity, balanceActivity)).toThrow(
    /重复/,
  );
});

import {
  applyWish,
  templateWish,
  practice,
} from "../../apps/web/src/pack-space/wish-map";
import { wishPrompt, readWishDraft } from "@island/contracts";
it.each([
  ["geometry-kingdom", "去木桥下看看影子"],
  ["geometry-kingdom", "在平台寻找对称"],
  ["forest-study", "发现池塘里的倒影"],
])("stages %s wishes on a validated copy", async (name, wish) => {
  const base = await sample(name!),
    previous = buildArchive(base);
  const req = { spatial: name === "geometry-kingdom", wish: wish! };
  const idea = templateWish(req);
  const staged = applyWish(base, 0, idea, wish!);
  expect(buildArchive(base)).toEqual(previous);
  expect(staged.scenes).toHaveLength(base.scenes.length + 1);
  expect(validateDraft(staged)).toBe("");
  const quiz = practice(wish!);
  expect(staged.lessons.at(-1)!.steps.at(-1)).toMatchObject({
    correctIndex: quiz.correctIndex,
    options: quiz.options,
  });
  expect((await inspectBytes(buildArchive(staged))).pack.manifest.id).toBe(
    base.manifest.id,
  );
});
it("keeps model text away from answers, site state and executable actions", () => {
  const req = { spatial: true, wish: "想要一座彩色的桥" };
  const plan = templateWish(req);
  expect(wishPrompt(req).messages[1]!.content).toBe(
    JSON.stringify({ wish: req.wish, scene: "多层平台和楼梯" }),
  );
  for (const extra of [
    { name: "1" },
    { correctIndex: 1 },
    { url: "https://example.org" },
    { invitation: "<script>run()" },
  ])
    expect(() =>
      readWishDraft(JSON.stringify({ ...plan, ...extra })),
    ).toThrow();
});
