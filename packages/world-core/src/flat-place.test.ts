import { companionBeside } from "./companions.js";
import { expect, test } from "vitest";
import { placeSchema, type PlaceProp } from "@island/contracts";
import { flatPackConfig, flatPackSpec, placeWalkSpec } from "./flat-place.js";

function place(...props: PlaceProp[]) {
  return placeSchema.parse({
    id: "trail",
    name: "小径",
    tagline: "",
    accent: "#111111",
    ground: { size: 48, shape: "disc", color: "#00ff00" },
    sky: { stars: 100, day: "#66ccff", night: "#445566" },
    props,
  });
}
const pond: PlaceProp = { kind: "pond", x: 6, z: -4, scale: 1 };
test("flat maps share the published floor and opt in to the home doorway", () => {
  const config = place(pond);
  const spec = flatPackSpec(config, false);
  expect(spec.gates).toEqual([]);
  expect(flatPackSpec(config, true).gates).toEqual(placeWalkSpec(config).gates);
  expect(spec.walkable(6, -4)).toBe(false);
  expect(spec.walkable(20, 20)).toBe(false);
  expect(spec.walkable(spec.spawn.x, spec.spawn.z)).toBe(true);
});
test("entry and exit checks include fixed-size props, ponds and the round boundary", () => {
  const tree: PlaceProp = { kind: "tree", x: 0, z: 12, scale: 0.5 };
  expect(flatPackConfig(place(tree)).props[0]!.scale).toBe(1);
  expect(() => flatPackSpec(place(tree), false)).toThrow(/出生点/);
  expect(() => flatPackSpec(place({ ...pond, x: 0, z: 22 }), true)).toThrow(
    /门/,
  );
  expect(() => flatPackSpec(place({ ...tree, x: 20, z: 20 }), false)).toThrow(
    /边界/,
  );
});
test("an empty doorway still requires a walkable route from spawn", () => {
  const rocks = Array.from({ length: 17 }, (_, i) => ({
    kind: "rock" as const,
    x: (i - 8) * 2,
    z: 16,
    scale: 1,
  }));
  expect(() => flatPackSpec(place(...rocks), true)).toThrow(/无法从出生点/);
  expect(
    flatPackSpec(place(...rocks.slice(1, 8), ...rocks.slice(10)), true).gates,
  ).toHaveLength(1);
});

test("a carried companion uses the destination pond shore when landing", () => {
  const ground = flatPackSpec(place(pond), false);
  const player = { x: 6, z: 2 };
  const intended = companionBeside(player, 0, 3);
  expect(ground.walkable(intended.x, intended.z)).toBe(false);
  const actual = companionBeside(player, 0, 3, 0, [], (p) =>
    ground.walkable(p.x, p.z),
  );
  expect(ground.walkable(actual.x, actual.z)).toBe(true);
  expect(actual).not.toEqual(player);
});
