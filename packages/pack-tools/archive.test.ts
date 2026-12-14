import { afterEach, beforeEach, expect, it } from "vitest";
import { learnerView, type CoursePack } from "@island/contracts";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync, zipSync } from "fflate";
import { buildArchive, createDirectory, inspectArchive, readDirectory } from "./archive.mjs";

const sample = fileURLToPath(new URL("../../examples/forest-study/", import.meta.url));
let dir: string, target: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "pack-test-"));
  target = join(dir, "example.islandpack");
});
afterEach(() => rm(dir, { recursive: true, force: true }));

it("passes a standalone course through the CLI format, without unrelated files or leaked answers in the preview", async () => {
  const folder = join(dir, "lesson");
  const pack = await createDirectory(folder, []);
  await writeFile(join(folder, ".env"), "unrelated");
  const bytes = buildArchive(await readDirectory(folder));
  expect(bytes.equals(buildArchive(pack))).toBe(true);
  expect(Object.keys(unzipSync(bytes))).toEqual([
    "lessons/cat-shapes.json",
    "manifest.json",
    "checksums.json",
  ]);
  await writeFile(target, bytes);
  const restored = await inspectArchive(target);
  expect(restored.pack).toEqual(pack);
  expect(JSON.stringify(learnerView(restored.pack.lessons[0]))).not.toContain("correctIndex");
  await expect(createDirectory(folder, [])).rejects.toThrow(/EEXIST/);
});
it("can read existing course JSON outside the repository and reports missing references", async () => {
  const paths = ["observe", "mirror"].map((id) => join(sample, "lessons", id + ".json"));
  const pack = await createDirectory(join(dir, "local"), paths);
  expect(pack.lessons).toHaveLength(2);
  await expect(createDirectory(join(dir, "missing"), paths.slice(1))).rejects.toThrow(
    /前置课程 observe/,
  );
});
it("accepts a two-scene round trip and preserves the guide fallback", async () => {
  const pack = await readDirectory(sample);
  await writeFile(target, buildArchive(pack));
  expect((await inspectArchive(target)).pack).toEqual(pack);
});
it("refuses missing files, links and invalid step data with the offending path", async () => {
  const folder = join(dir, "lesson");
  const pack = await createDirectory(folder, []);
  const path = join(folder, "lessons/cat-shapes.json");
  await writeFile(path, JSON.stringify({ ...pack.lessons[0], steps: [{}] }));
  await expect(readDirectory(folder)).rejects.toThrow(/cat-shapes.json steps.0/);
  await rm(path);
  await expect(readDirectory(folder)).rejects.toThrow(/cat-shapes.json/);
  await symlink(join(sample, "lessons/observe.json"), path);
  await expect(readDirectory(folder)).rejects.toThrow(/普通文件/);
});
it("rejects unsafe members, a closed map, missing guidance and cyclic prerequisites", async () => {
  const pack: CoursePack = await readDirectory(sample);
  function invalid(change: (data: CoursePack) => void, reason: RegExp) {
    const copy = structuredClone(pack);
    change(copy);
    expect(() => buildArchive(copy)).toThrow(reason);
  }
  invalid((p) => {
    p.manifest.lessons[0] = "../other";
  }, /manifest.json/);
  invalid((p) => {
    p.manifest.map!.scenes[0]!.exits = ["pond"];
  }, /返回主岛/);
  invalid((p) => {
    p.manifest.map!.scenes[0]!.exits = ["island"];
  }, /无法到达/);
  invalid((p) => {
    p.manifest.map!.scenes[1]!.exits = ["missing"];
  }, /目标场景/);
  invalid((p) => {
    p.manifest.hints![0]!.fallback = "";
  }, /固定提示/);
  invalid((p) => {
    p.lessons[0]!.prerequisite = "mirror";
  }, /循环/);
  invalid((p) => {
    p.scenes[0]!.id = "wrong";
  }, /编号应为/);
  invalid((p) => {
    p.manifest.lessons[1] = "observe";
  }, /编号不能重复/);
});
it("rejects modified bodies, unlisted members, compression, and truncated archives", async () => {
  const original = buildArchive(await readDirectory(sample));
  const entries = unzipSync(original);
  for (const bytes of [
    original.subarray(0, 18),
    zipSync(entries),
    zipSync({ ...entries, "../escape": Buffer.from("test") }, { level: 0 }),
    zipSync({ ...entries, "lessons/extra.json": Buffer.from("{}") }, { level: 0 }),
    Buffer.from(original.toString("latin1").replace("island/forest-study", "island/forest-studx"), "latin1"),
  ]) {
    await writeFile(target, bytes);
    await expect(inspectArchive(target)).rejects.toThrow();
  }
});
