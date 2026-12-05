import { test, expect } from "vitest";
import { randomUUID } from "node:crypto";
import {
  islandGrid, libraryGrid, worldSchema,
  sameWorld,
  deviceSchema,
  visibleLength,
  plainText,
  type WorldSnapshot,
  type DeviceInstance,
} from "@island/contracts";
import {
  planBlockSelection, furniturePlacementError, groundHeight, walkSpecs, staticObstacles, createWorld, subScenes,
  applyWorldOps,
  diffWorld,
  canRebase,
  terrainScale,
} from "./src/index.js";
import {
  doorOperations, cellKey,
  chunkCell,
  hitCell,
  readCells,
  packCells,
  validateBuilding, blockParts, supportsFootprint,
  bodyBlocked,
  moveBody,
  cellMin,
  settleDevices,
  entityCollisionBoxes,
} from "./src/building.js";
import { houseFixture } from "./fixtures/building.js";
const stone = {
  definitionId: "island:stone",
  definitionVersion: 1,
  rotation: 0,
} as const;
const blank = (): WorldSnapshot => ({
  ...subScenes.library.create(20261017),
  entities: [],
});
test("legacy snapshots, empty extensions and palette ordering have semantic equality", () => {
  const old = blank();
  expect(worldSchema.parse(old)).toEqual(old);
  expect(sameWorld(old, { ...old, devices: [], entityPlacements: [] })).toBe(
    true,
  );
  const w = { ...old, construction: houseFixture() };
  const reversed = structuredClone(w);
  const p = reversed.construction.blockPalette;
  p.reverse();
  for (const c of reversed.construction.chunks)
    for (const v of c.cells) v.palette = p.length - 1 - v.palette;
  expect(sameWorld(w, reversed)).toBe(true);
  expect(diffWorld(w, reversed)).toEqual([]);
});
test("negative chunk math and face picking share exact grid boundaries", () => {
  expect(chunkCell({ x: -1, y: -1, z: -1 })).toEqual({
    cx: -1,
    cy: -1,
    cz: -1,
    index: 4095,
  });
  const cells = new Map([
    ["-17,15,16", stone],
    ["0,0,0", stone],
  ]);
  expect(readCells(packCells(cells))).toEqual(cells);
  for (const n of [
    { x: 1, y: 0, z: 0 },
    { x: -1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    { x: 0, y: -1, z: 0 },
    { x: 0, y: 0, z: 1 },
    { x: 0, y: 0, z: -1 },
  ]) {
    const p = { x: 12.5 + n.x * 0.5, y: 0.5 + n.y * 0.5, z: -21.5 + n.z * 0.5 };
    expect(hitCell(p, n, false)).toEqual({ x: 0, y: 0, z: 0 });
    expect(hitCell(p, n, true)).toEqual(n);
  }
});
test("independent cells merge, same cells conflict, nine targets require lease", () => {
  const a = {
      op: "block.set",
      cell: { x: 0, y: 0, z: 0 },
      expected: null,
      value: stone,
    } as const,
    b = { ...a, cell: { x: 1, y: 0, z: 0 } };
  expect(canRebase([a], [b])).toBe(true);
  expect(canRebase([a], [a])).toBe(false);
  expect(
    terrainScale(
      Array.from({ length: 9 }, (_, x) => ({ ...a, cell: { x, y: 0, z: 0 } })),
    ),
  ).toBe(true);
  const r = applyWorldOps(blank(), [a, b]);
  expect(r.ok).toBe(true);
  if (r.ok) {
    expect(validateBuilding(r.snapshot, blank())).toBe(null);
    expect(readCells(r.snapshot.construction).size).toBe(2);
  }
});
test("house permits doorway, stops sprint through wall/glass, catches floor and ceiling", () => {
  const cells = readCells(houseFixture()),
    inside = { x: 18, y: 1.001, z: -16 };
  expect(bodyBlocked(inside, cells)).toBe(false);
  const moved = moveBody(inside, { x: 20, y: 0, z: 0 }, cells);
  expect(moved.blocked.x).toBe(true);
  expect(moved.position.x).toBeLessThan(20.61);
  const jump = moveBody(inside, { x: 0, y: 10, z: 0 }, cells);
  expect(jump.blocked.y).toBe(true);
  expect(jump.position.y).toBeLessThan(2.21);
  const fall = moveBody({ ...inside, y: 2 }, { x: 0, y: -20, z: 0 }, cells);
  expect(fall.blocked.y).toBe(true);
  expect(fall.position.y).toBeGreaterThanOrEqual(1);
  const door = moveBody(
    { x: 17.5, y: 1.001, z: -20 },
    { x: 0, y: 0, z: 5 },
    cells,
  );
  expect(door.blocked.z).toBe(false);
});
test("support removal stores devices but rejects unsupported ordinary furniture", () => {
  const w = blank();
  w.construction = packCells(new Map([["0,0,0", stone]]));
  const d: DeviceInstance = {
    id: randomUUID(),
    definitionId: "island:nameplate",
    definitionVersion: 1,
    dataVersion: 1,
    placement: {
      state: "placed",
      x: 12.5,
      y: 1,
      z: -21.5,
      rotation: 0,
      support: { type: "blockTop", x: 0, y: 0, z: 0 },
    },
    payload: { kind: "nameplate", name: "我的小屋" },
  };
  w.devices = [d];
  expect(validateBuilding(w)).toBe(null);
  const next = settleDevices({ ...w, construction: packCells(new Map()) });
  expect(next.devices![0]!.placement.state).toBe("stored");
  expect(next.devices![0]!.payload).toEqual(d.payload);
  expect(
    deviceSchema.safeParse({
      ...d,
      payload: { kind: "sign", lines: ["", "", "", ""] },
    }).success,
  ).toBe(false);
});
test("full plot bounds, protection and grapheme limits", () => {
  expect(
    validateBuilding({
      ...blank(),
      construction: packCells(new Map([["18,0,0", stone]])),
    }),
  ).toMatch(/地块/);
  expect(
    validateBuilding({
      ...blank(),
      construction: packCells(new Map([["0,16,0", stone]])),
    }),
  ).toMatch(/高度/);
  expect(visibleLength("👨‍👩‍👧‍👦á")).toBe(2);
  expect(plainText(2).safeParse("👨‍👩‍👧‍👦á").success).toBe(true);
  expect(plainText(20, true).safeParse("第一行\n第二行").success).toBe(true);
  expect(plainText(20, true).safeParse("a\u0000").success).toBe(false);
});

test("new floating components cannot support each other; existing overhangs remain editable", () => {
  const w = blank(),
    floating = {
      ...w,
      construction: packCells(
        new Map([
          ["1,5,1", stone],
          ["2,5,1", stone],
        ]),
      ),
    };
  expect(validateBuilding(floating, w)).toMatch(/地面/);
  expect(validateBuilding(floating, floating)).toBe(null);
});

test("raised bench has a usable seat and solid back; a ceiling prevents sitting", () => {
  const bench = {
    id: randomUUID(),
    kind: "bench",
    x: 26,
    z: -8,
    seed: 1,
    growth: 1,
  } as const;
  const boxes = entityCollisionBoxes(bench, 1),
    cells = new Map();
  const start = { x: 26, y: 1, z: -6.5 };
  const lift = moveBody(start, { x: 0, y: 1.575, z: 0 }, cells, boxes);
  const seat = moveBody(lift.position, { x: 0, y: 0, z: -1.5 }, cells, boxes);
  expect(seat.position.y).toBeCloseTo(2.575);
  expect(seat.position.z).toBeCloseTo(-8);
  expect(bodyBlocked(seat.position, cells, boxes)).toBe(false);
  const back = moveBody(seat.position, { x: 0, y: 0, z: -3 }, cells, boxes);
  expect(back.blocked.z).toBe(true);
  expect(back.position.z).toBeGreaterThan(-8.126);
  const roof = { min: { x: 24, y: 4, z: -10 }, max: { x: 28, y: 5, z: -5 } };
  const blocked = moveBody(start, { x: 0, y: 1.575, z: 0 }, cells, [
    ...boxes,
    roof,
  ]);
  expect(blocked.blocked.y).toBe(true);
  expect(blocked.position.y).toBeLessThan(2.21);
});

test("device access clearance rotates and a raised bench retains its approach space", () => {
  const w = blank();
  w.devices = [
    {
      id: randomUUID(),
      definitionId: "island:nameplate",
      definitionVersion: 1,
      dataVersion: 1,
      placement: {
        state: "placed",
        x: 15.5,
        y: 0,
        z: -18.5,
        rotation: 0,
        support: { type: "ground" },
      },
      payload: { kind: "nameplate", name: "门牌" },
    },
  ];
  w.construction = packCells(new Map([["3,0,4", stone]]));
  expect(validateBuilding(w)).toMatch(/前方/);
  w.devices[0]!.placement = {
    ...w.devices[0]!.placement,
    rotation: 1,
  } as (typeof w.devices)[0]["placement"];
  expect(validateBuilding(w)).toBe(null);
  const bench = {
    id: randomUUID(),
    kind: "bench",
    x: 26,
    z: -8,
    seed: 1,
    growth: 1,
  } as const;
  const floor = new Map<string, typeof stone>();
  for (let x = 12; x < 16; x++)
    for (let z = 13; z < 16; z++) floor.set(`${x},0,${z}`, stone);
  const raised = {
    ...blank(),
    entities: [bench],
    construction: packCells(floor),
    entityPlacements: [
      {
        entityId: bench.id,
        y: 1,
        support: { type: "blockTop" as const, x: 13, y: 0, z: 14 },
      },
    ],
  };
  expect(validateBuilding(raised)).toBe(null);
  floor.set("13,1,15", stone);
  expect(
    validateBuilding({ ...raised, construction: packCells(floor) }),
  ).toMatch(/就坐/);
});

test("the island plot is level, clear of permanent structures and uses its own house coordinates", () => {
  const grid = islandGrid;
  for (let x = grid.origin.x; x <= grid.origin.x + grid.width; x++) {
    for (let z = grid.origin.z; z <= grid.origin.z + grid.depth; z++) {
      expect(groundHeight(x, z) - grid.origin.y).toBeGreaterThanOrEqual(0);
      expect(groundHeight(x, z) - grid.origin.y).toBeLessThan(0.12);
      expect(walkSpecs.island.walkable(x, z)).toBe(true);
      expect(walkSpecs.island.gates.every(g => Math.hypot(g.x-x,g.z-z) > g.radius + 1)).toBe(true);
      expect(staticObstacles("island").every(o => Math.abs(o.x-x) > (o.halfSize?.x ?? o.r)+0.5 || Math.abs(o.z-z) > (o.halfSize?.z ?? o.r)+0.5)).toBe(true);
    }
  }
  const home = createWorld();
  const cells = readCells(houseFixture());
  const house = packCells(cells, grid);
  expect(validateBuilding({...home, construction: house}, home)).toBeNull();
  expect(validateBuilding({...blank(), construction: house})).toMatch(/地块/);
  const inside = cellMin({x:6,y:1.001,z:6}, grid);
  expect(bodyBlocked(inside,cells,[],grid)).toBe(false);
  expect(moveBody(inside,{x:20,y:0,z:0},cells,[],grid).blocked.x).toBe(true);
  expect(moveBody(inside,{x:0,y:8,z:0},cells,[],grid).blocked.y).toBe(true);
  const entry = cellMin({x:5.5,y:1.001,z:2},grid);
  expect(moveBody(entry,{x:0,y:0,z:5},cells,[],grid).blocked.z).toBe(false);
  const tree = {...home.entities[0]!,kind:"tree" as const,x:inside.x,z:inside.z};
  expect(validateBuilding({...home, construction: house, entities:[tree]})).toMatch(/移开/);
  const chair = {id: randomUUID(), itemId: "oak-chair" as const, rotation: 0 as const, x:inside.x, z:inside.z};
  expect(furniturePlacementError({...home,construction:house},chair)).toMatch(/建筑方块/);
  expect(validateBuilding({...home,construction:house,furniture:[chair]}, home)).toMatch(/家具/);
});

test("unrelated edits preserve legacy empty library grids in main and other scenes", () => {
  for (const scene of ["island", "garden"] as const) {
    const world = { ...createWorld(), scene, construction: packCells(new Map()) };
    const result = applyWorldOps(world, [{op:"rename", name:"旧档新名字"}]);
    expect(result.ok).toBe(true);
    if (!result.ok) throw Error(result.code);
    expect(result.snapshot.construction).toEqual(world.construction);
    expect(validateBuilding(result.snapshot, world)).toBeNull();
  }
});

test("reverse corners, dominant-axis walls, raised floors and atomic selection limits", () => {
  const home = { ...createWorld(), entities: [] };
  const cell = (x: number, z: number, y = 0) => ({ x, y, z });
  for (const [world, grid] of [
    [home, islandGrid],
    [blank(), libraryGrid],
  ] as const) {
    const floor = planBlockSelection(
      world,
      grid,
      { start: cell(15, 15), end: cell(0, 0) },
      "floor",
      1,
      stone,
    );
    expect(floor.error).toBeNull();
    expect(readCells(floor.snapshot!.construction).size).toBe(256);
    const wall = planBlockSelection(
      floor.snapshot!,
      grid,
      { start: cell(5, 7, 1), end: cell(3, 2, 1) },
      "wall",
      3,
      stone,
    );
    expect(wall.min).toEqual(cell(5, 2, 1));
    expect(wall.count).toBe(18);
    expect(readCells(wall.snapshot!.construction).size).toBe(274);
    const occupied = planBlockSelection(
      wall.snapshot!,
      grid,
      { start: cell(2, 2, 1), end: cell(5, 7, 1) },
      "floor",
      1,
      stone,
    );
    expect(occupied.snapshot).toBeNull();
    expect(occupied.error).toMatch(/已有方块/);
    expect(
      planBlockSelection(
        world,
        grid,
        { start: cell(0, 0), end: cell(16, 15) },
        "floor",
        1,
        stone,
      ).error,
    ).toMatch(/256/);
    expect(
      planBlockSelection(
        world,
        grid,
        { start: cell(2, 2, 14), end: cell(2, 4, 14) },
        "wall",
        3,
        stone,
      ).error,
    ).toMatch(/高度/);
    expect(
      planBlockSelection(
        world,
        grid,
        { start: cell(1, 1, 2), end: cell(4, 4, 2) },
        "floor",
        1,
        stone,
      ).snapshot,
    ).toBeNull();
  }
});

test("the four stair directions share their mesh, walkable treads and head clearance", () => {
  const zero = libraryGrid.origin;
  const centre = { x: zero.x + 4.5, y: 0, z: zero.z + 4.5 };
  const slab = { ...stone, form: "slab" as const };
  for (const rotation of [0, 1, 2, 3] as const) {
    const stairs = { ...stone, form: "stairs" as const, rotation };
    const dx = [0, 1, 0, -1][rotation]!,
      dz = [1, 0, -1, 0][rotation]!;
    const cells = new Map([["4,0,4", stairs]]);
    const start = { x: centre.x - dx * 1.1, y: 0, z: centre.z - dz * 1.1 };
    const walk = (
      from: typeof start,
      d: number,
      obstacles: Parameters<typeof moveBody>[3] = [],
    ) =>
      moveBody(
        from,
        { x: dx * d, y: 0, z: dz * d },
        cells,
        obstacles,
        libraryGrid,
        true,
      );
    const lower = walk(start, 0.6).position;
    expect(lower.y).toBeCloseTo(0.5);
    const upper = walk(lower, 0.8).position;
    expect(upper.y).toBeCloseTo(1);
    const highApproach = {
      x: centre.x + dx * 1.1,
      y: 0,
      z: centre.z + dz * 1.1,
    };
    expect(walk(highApproach, -0.8).position.y).toBe(0);
    const ceiling = {
      min: { x: centre.x - 2, y: 2.15, z: centre.z - 2 },
      max: { x: centre.x + 2, y: 3, z: centre.z + 2 },
    };
    expect(walk(start, 0.8, [ceiling]).position.y).toBe(0);
    expect(blockParts(stairs)).toHaveLength(2);
  }
  const blocks = new Map([["4,0,4", slab]]);
  const bounds = {
    min: { x: centre.x - 0.3, y: 0.5, z: centre.z - 0.3 },
    max: { x: centre.x + 0.3, y: 1.2, z: centre.z + 0.3 },
  };
  expect(supportsFootprint(blocks, bounds, 0)).toBe(true);
  expect(
    supportsFootprint(
      new Map([["4,0,4", { ...stone, form: "stairs" }]]),
      bounds,
      0,
    ),
  ).toBe(false);
  expect(
    validateBuilding(
      {
        ...blank(),
        construction: packCells(
          new Map([
            ["4,0,4", slab],
            ["4,1,4", stone],
          ]),
        ),
      },
      blank(),
    ),
  ).toMatch(/连接/);
  expect(
    readCells(
      packCells(
        new Map([
          ["4,0,4", slab],
          ["5,0,4", stone],
        ]),
      ),
    ).get("4,0,4"),
  ).toEqual(slab);
  const flower = {
    id: randomUUID(),
    kind: "flower" as const,
    x: centre.x,
    z: centre.z,
    seed: 1,
    growth: 1,
  };
  const supported = {
    ...blank(),
    construction: packCells(blocks),
    entities: [flower],
    entityPlacements: [
      {
        entityId: flower.id,
        y: 0.5,
        support: { type: "blockTop" as const, x: 4, y: 0, z: 4 },
      },
    ],
  };
  expect(worldSchema.safeParse(supported).success).toBe(true);
  expect(validateBuilding(supported)).toBeNull();
});


test("paired wooden doors swing about their hinge, clear a narrow passage and need a full floor", () => {
  const cell = { x: 4, y: 0, z: 4 };
  const origin = cellMin(cell);
  for (const rotation of [0, 1, 2, 3] as const) {
    const placed = applyWorldOps(
      blank(),
      doorOperations(new Map(), cell, "place", rotation),
    );
    if (!placed.ok) throw Error(placed.code);
    expect(validateBuilding(placed.snapshot, blank())).toBeNull();
    const closed = readCells(placed.snapshot.construction);
    const upper = { ...cell, y: 1 };
    const open = applyWorldOps(
      placed.snapshot,
      doorOperations(closed, upper, "toggle"),
    );
    if (!open.ok) throw Error(open.code);
    const opened = readCells(open.snapshot.construction);
    const dx = [0, -1, 0, 1][rotation]!,
      dz = [1, 0, -1, 0][rotation]!;
    const start = { x: origin.x + 0.5 - dx, y: 0, z: origin.z + 0.5 - dz };
    const delta = { x: dx * 2, y: 0, z: dz * 2 };
    const passed = moveBody(start, delta, opened);
    expect(passed.position.x).toBeCloseTo(start.x + delta.x);
    expect(passed.position.z).toBeCloseTo(start.z + delta.z);
    const blocked = moveBody(start, delta, closed);
    expect(blocked.blocked.x || blocked.blocked.z).toBe(true);
    expect(
      validateBuilding({
        ...blank(),
        construction: packCells(new Map([["4,0,4", closed.get("4,0,4")!]])),
      }),
    ).toMatch(/上下/);
    const removed = applyWorldOps(
      open.snapshot,
      doorOperations(opened, upper, "remove"),
    );
    expect(removed.ok && readCells(removed.snapshot.construction).size).toBe(0);
    const elevated = new Map([
      ["4,0,4", { ...stone, form: "slab" as const }],
      ["4,1,4", closed.get("4,0,4")!],
      ["4,2,4", closed.get("4,1,4")!],
    ]);
    expect(
      validateBuilding({ ...blank(), construction: packCells(elevated) }),
    ).toMatch(/整块地板/);
  }
});
