import { expect, it } from "vitest";
import { playerBody, type CoursePack } from "@island/contracts";
import {
  bodyBlocked,
  compilePackSpace,
  moveBody,
  pushOut,
} from "@island/world-core";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { buildArchive, inspectArchive, readDirectory } from "./archive.mjs";

const sample = fileURLToPath(
  new URL("../../examples/bridge-lab/", import.meta.url),
);
const read = (): Promise<CoursePack> => readDirectory(sample);

it.each([
  [
    "first-cat",
    "5be2c328f274f2ae4c1a2b31a80ee9c81dfd6a831ab78d131c906d647b0b8901",
  ],
  [
    "forest-study",
    "575951faa63956a3be7e3a8d736b47c652c50b12ede0bc7d98faad3497191bec",
  ],
])(
  "reads the original %s archive and reproduces every byte",
  async (name, hash) => {
    const path = fileURLToPath(
      new URL("./fixtures/" + name + ".zip", import.meta.url),
    );
    const result = await inspectArchive(path);
    expect(result.hash).toBe(hash);
    expect(buildArchive(result.pack).equals(await readFile(path))).toBe(true);
  },
);

it("visits vertically stacked stops only by walking the steps and returns on the original support", async () => {
  const scene = (await read()).scenes[0]!;
  const map = compilePackSpace(scene.space!, scene.ground.size);
  for (const [a, b] of [
    ["below", "above"],
    ["room", "terrace"],
  ] as const) {
    const low = map.restore(a),
      high = map.restore(b);
    expect(low.spot).toMatchObject({ x: high.spot.x, z: high.spot.z, y: 0 });
    expect(high.spot.y).toBe(3);
    expect(map.stopAt(low.spot)?.lesson).not.toBe(
      map.stopAt(high.spot)?.lesson,
    );
    const up = map.route(low.spot, high.spot)!;
    expect(new Set(up.map((p) => p.y))).toEqual(
      new Set([0, 0.5, 1, 1.5, 2, 2.5, 3]),
    );
    expect(up.some((p) => p.x < -7)).toBe(true);
    expect(map.route(high.spot, low.spot)!.at(-1)).toMatchObject({ y: 0 });
    expect(map.restore(high.id)).toBe(high);
    expect(map.stopAt({ ...high.spot })).toBeUndefined();
  }
  expect(map.restore("gone")).toBe(map.entry);
  expect(map.at(5, 2, "ground")).toBeUndefined();
  expect(map.route(map.entry.spot, map.at(5, 0, "ridge")!)).toBeUndefined();
});

it.each([
  [0, 0, 1],
  [1, 1, 0],
  [2, 0, -1],
  [3, -1, 0],
] as const)(
  "walks rotated stairs %i in both directions",
  (rotation, dx, dz) => {
    const world = compilePackSpace(
      {
        entry: "start",
        structures: [
          {
            kind: "stairs",
            id: "steps",
            x: 0,
            z: 0,
            width: 1,
            rise: 3,
            rotation,
          },
          {
            kind: "platform",
            id: "top",
            x: dx * 3,
            z: dz * 3,
            width: 1,
            depth: 1,
            top: 3,
          },
        ],
        anchors: [
          { id: "start", label: "下", x: -dx, z: -dz, surface: "ground" },
          { id: "end", label: "上", x: dx * 3, z: dz * 3, surface: "top" },
        ],
      },
      30,
    );
    const end = world.restore("end").spot;
    expect(world.route(world.entry.spot, end)!.at(-1)).toMatchObject({ y: 3 });
    expect(world.route(end, world.entry.spot)!.at(-1)).toMatchObject({ y: 0 });
  },
);

it("rejects missing capabilities, silent downgrades, overlaps, unreachable stops and blocked heads", async () => {
  const pack = await read();
  function fails(change: (copy: CoursePack) => void, reason: RegExp) {
    const copy = structuredClone(pack);
    change(copy);
    expect(() => buildArchive(copy)).toThrow(reason);
  }
  fails((p) => p.manifest.requires.pop(), /surfaces@1/);
  fails((p) => {
    p.manifest.schemaVersion = 1;
    p.manifest.requires.pop();
  }, /格式 1/);
  fails((p) => p.scenes[0]!.space!.structures.shift(), /grove.json.*无法步行/);
  fails(
    (p) =>
      p.scenes[0]!.space!.structures.push({
        id: "wall",
        kind: "pillar",
        x: 0,
        z: 0,
        top: 2,
      }),
    /below.*净空/,
  );
  fails(
    (p) =>
      p.scenes[0]!.space!.structures.push({
        id: "wall",
        kind: "pillar",
        x: 0,
        z: 0,
        top: 3,
      }),
    /结构重叠/,
  );
  fails(
    (p) =>
      p.scenes[0]!.space!.structures.push({
        id: "wall",
        kind: "pillar",
        x: 17,
        z: 0,
        top: 2,
      }),
    /超出场景/,
  );
  fails((p) => p.scenes[0]!.space!.anchors.pop(), /只绑定/);
  fails((p) => {
    p.scenes[0]!.space!.anchors[1]!.surface = "deck";
  }, /位置重复/);
  fails((p) => {
    p.scenes[0]!.space!.anchors[1]!.surface = "gone";
  }, /支撑/);
});

it("keeps an underside and uses a stepping grid, not a standY obstacle or loose boxes", async () => {
  const scene = (await read()).scenes[0]!;
  const world = compilePackSpace(scene.space!, scene.ground.size);
  const low = world.restore("below").spot;
  const flat = pushOut(
    low.x,
    low.z,
    0,
    [{ x: low.x, z: low.z, r: 1, standY: 3, halfSize: { x: 4, z: 1 } }],
    playerBody.radius,
  );
  expect(flat).not.toEqual({ x: low.x, z: low.z });
  expect(bodyBlocked(low, new Map(), world.solids)).toBe(false);
  expect(bodyBlocked({ ...low, y: 0.3 }, new Map(), world.solids)).toBe(true);
  const start = world.at(-9, 0, "ground")!;
  const loose = moveBody(
    start,
    { x: 9, y: 0, z: 0 },
    new Map(),
    world.solids,
    undefined,
    true,
  );
  expect(loose.blocked.x).toBe(true);
  expect(loose.position.y).toBe(0);
  expect(world.route(start, world.restore("above").spot)!.at(-1)!.y).toBe(3);
});

it("rejects a head strike on the only stair route and oversized templates", async () => {
  const pack = await read();
  const parts = pack.scenes[0]!.space!.structures;
  parts.push({
    id: "lintel",
    kind: "platform",
    x: -7,
    z: -1,
    width: 1,
    depth: 3,
    top: 4,
  });
  expect(() => buildArchive(pack)).toThrow(/无法步行/);
  parts.pop();
  parts.push(
    {
      id: "big",
      kind: "platform",
      x: -10,
      z: -10,
      width: 20,
      depth: 20,
      top: 8,
    },
    {
      id: "extra",
      kind: "platform",
      x: -10,
      z: -10,
      width: 20,
      depth: 20,
      top: 1,
    },
  );
  expect(() => buildArchive(pack)).toThrow(/512 格/);
});

it("keeps a team on the right support at stacked stops", async () => {
  const scene = (await read()).scenes[0]!;
  const world = compilePackSpace(scene.space!, scene.ground.size);
  const lower = world.formation(world.restore("below").spot, 5);
  const upper = world.formation(world.restore("above").spot, 5);
  expect(new Set(upper).size).toBe(5);
  expect(new Set(lower).size).toBe(5);
  for (const [i, p] of lower.entries()) {
    expect(p.surface).toBe("ground");
    expect(upper[i]!.surface).toBe("deck");
    expect(world.route(p, upper[i]!)!.length).toBeGreaterThan(20);
  }
});
