import type { SubSceneId } from "@island/contracts";
import type { Point } from "./index.js";
import { dinosaurPark, dinosaurWalkable } from "./dinosaur.js";
import {
  beachLagoon,
  buildings,
  groundHeight,
  homeFeatures,
  island,
  labFeatures,
  landmarks,
  libraryFeatures,
  meadowFeatures,
  mountainFeatures,
  mountainHeight,
  nurseryFeatures,
  pondFeatures,
  radial,
  shoreline,
  starlightFeatures,
  subScenes,
  beachShore,
} from "./index.js";

export type Gate = {
  x: number;
  z: number;
  radius: number;
  dest: SubSceneId | "island";
};
export type WalkSpec = {
  spawn: Point;
  walkable(x: number, z: number): boolean;
  height(x: number, z: number): number;
  gates: Gate[];
};

const rect = (x: number, z: number, hw: number, hd: number) =>
  Math.abs(x) < hw && Math.abs(z) < hd;
const disc = (x: number, z: number, cx: number, cz: number, r: number) =>
  Math.hypot(x - cx, z - cz) < r;
const roomGate = (z: number): Gate[] => [
  { x: 0, z, radius: 3.2, dest: "island" },
];

/** Island gates are computed lazily: index.js is still loading when this
 *  module first runs, so touching `landmarks` at import time would break. */
let cachedIslandGates: Gate[] | null = null;
function islandGateList(): Gate[] {
  if (cachedIslandGates) return cachedIslandGates;
  const gates: Gate[] = [];
  for (const def of Object.values(subScenes) as {
    id: SubSceneId;
    landmark: string;
  }[]) {
    const spot = landmarks.find((l) => l.id === def.landmark);
    if (spot) gates.push({ x: spot.x, z: spot.z, radius: 7.5, dest: def.id });
  }
  cachedIslandGates = gates;
  return gates;
}

export const walkSpecs: Record<"island" | SubSceneId, WalkSpec> = {
  dinosaur: {
    spawn: { x: 0, z: 56 },
    walkable: dinosaurWalkable,
    height: () => 0,
    gates: roomGate(dinosaurPark.gate.z),
  },
  island: {
    spawn: { x: 0, z: 82 },
    // Walkable to the shoreline's wet-sand edge so the whole beach ring is
    // reachable; the lapping sea (radial past `shoreline`) stays off limits.
    walkable: (x, z) =>
      radial(x, z) <
        shoreline(Math.atan2(z / island.radiusZ, x / island.radiusX)) - 0.015 &&
      Math.hypot((x - 52) / 26, (z + 28) / 21) >= 1 &&
      // Building hulls are unwalkable disks around each island building.
      !buildings.some((b) => disc(x, z, b.x, b.z, 9)),
    height: groundHeight,
    get gates() {
      return islandGateList();
    },
  },
  garden: {
    spawn: { x: 0, z: 30 },
    walkable: (x, z) =>
      Math.abs(x) <= 38 &&
      Math.abs(z) <= 33 &&
      Math.hypot((x - 23) / 13, (z + 10) / 11) >= 1,
    height: () => 0,
    gates: roomGate(35),
  },
  home: {
    spawn: { x: 0, z: 22 },
    walkable: (x, z) =>
      Math.abs(x) <= 34 &&
      Math.abs(z) <= 28 &&
      !homeFeatures.cabins.some((c) =>
        rect(x - c.x, z - c.z, c.w / 2 + 1, c.d / 2 + 1),
      ) &&
      !disc(x, z, homeFeatures.well.x, homeFeatures.well.z, 2.6),
    height: () => 0,
    gates: roomGate(homeFeatures.gate),
  },
  meadow: {
    spawn: { x: 0, z: 25 },
    walkable: (x, z) => Math.abs(x) <= 40 && Math.abs(z) <= 34,
    height: () => 0,
    gates: roomGate(meadowFeatures.gate),
  },
  forest: {
    spawn: { x: 0, z: 27 },
    walkable: (x, z) => Math.abs(x) <= 44 && Math.abs(z) <= 38,
    height: () => 0,
    gates: roomGate(34),
  },
  library: {
    // Inside the clear boardwalk, away from the entrance tree canopy.
    spawn: { x: 0, z: 8 },
    walkable: (x, z) => Math.abs(x) <= 36 && Math.abs(z) <= 30,
    height: () => 0,
    gates: roomGate(libraryFeatures.gate),
  },
  pond: {
    spawn: { x: 0, z: 27 },
    walkable: (x, z) =>
      Math.abs(x) <= 42 &&
      Math.abs(z) <= 36 &&
      (Math.hypot(x / 22.5, (z + 6) / 17.5) >= 1 ||
        (Math.abs(z + 6) < 1.7 && x > 7 && x < 21)),
    height: (x, z) => {
      if (Math.abs(z + 6) < 1.7 && x > 7 && x < 21)
        return Math.sin(((x - 7) / 14) * Math.PI) * 1.1;
      return 0;
    },
    gates: roomGate(pondFeatures.gate),
  },
  lab: {
    spawn: { x: 0, z: 24 },
    walkable: (x, z) =>
      Math.abs(x) <= 38 &&
      Math.abs(z) <= 32 &&
      !disc(x, z, labFeatures.armillary.x, labFeatures.armillary.z, 4.5) &&
      !disc(x, z, labFeatures.dome.x, labFeatures.dome.z, 5.6),
    height: () => 0,
    gates: roomGate(labFeatures.gate),
  },
  nursery: {
    spawn: { x: 0, z: 24 },
    walkable: (x, z) =>
      Math.abs(x) <= 40 &&
      Math.abs(z) <= 32 &&
      !rect(
        x,
        z,
        nurseryFeatures.greenhouse.w / 2 + 1,
        nurseryFeatures.greenhouse.d / 2 + 1,
      ),
    height: () => 0,
    gates: roomGate(nurseryFeatures.gate),
  },
  mountain: {
    spawn: { x: 0, z: 27 },
    walkable: (x, z) =>
      Math.hypot(x / 41, z / 35) <= 1 &&
      Math.hypot(x / 6.2, (z - mountainFeatures.platform.z) / 5.2) >= 1,
    height: mountainHeight,
    gates: roomGate(mountainFeatures.gate),
  },
  starlight: {
    // South of the altar, clear of the cave mouth's dark backdrop.
    spawn: { x: 0, z: 10 },
    walkable: (x, z) =>
      Math.hypot(x / 33, z / 29) <= 0.96 &&
      !disc(x, z, 0, 0, 4.2) &&
      !starlightFeatures.stones.some((s) => disc(x, z, s.x, s.z, 2.2)),
    height: () => 0,
    gates: [{ x: 0, z: 27, radius: 3.4, dest: "island" }],
  },
  beach: {
    spawn: { x: 0, z: 28 },
    walkable: (x, z) =>
      Math.hypot(x, z) <= beachShore.r &&
      Math.hypot(x - beachLagoon.x, z - beachLagoon.z) >= beachLagoon.r + 1,
    height: () => 0,
    gates: roomGate(34),
  },
};

/** Radius of the unwalkable hull around each island building. */
const HULL = 9;
/** How far outside a hull an animal passes on a long trip. */
const HULL_CLEAR = 2.2;

/**
 * Where an animal should head for on a long walk across the island. The
 * wander's slide-along-a-wall is enough near home, but a straight line from
 * one side of the settlement to the other stops dead at a house. When the
 * line to `to` runs through a building hull, this names a point beside that
 * hull — on the side the line already passes — to walk to first. Without a
 * hull in the way it returns `to` itself.
 */
export function aroundHulls(from: Point, to: Point): Point {
  const dx = to.x - from.x,
    dz = to.z - from.z,
    dist = Math.hypot(dx, dz);
  if (dist < 0.001) return to;
  const ux = dx / dist,
    uz = dz / dist,
    // Sideways to the line of travel.
    nx = -uz,
    nz = ux,
    open = (p: Point) => walkSpecs.island.walkable(p.x, p.z);
  // The first hull the line runs into.
  let hull: null | { along: number; x: number; z: number; side: number } =
    null;
  for (const b of buildings) {
    const bx = b.x - from.x,
      bz = b.z - from.z,
      along = bx * ux + bz * uz;
    // Behind us, or too far past the goal to be in the way.
    if (along <= 0 || Math.hypot(bx, bz) > dist + HULL) continue;
    const side = bx * uz - bz * ux;
    if (Math.abs(side) > HULL + HULL_CLEAR) continue;
    if (!hull || along < hull.along) hull = { along, x: b.x, z: b.z, side };
  }
  if (!hull) return to;
  // A point beside that hull on the side the line passes; the other side
  // when something stands there.
  const offset = (HULL + HULL_CLEAR) * Math.sign(hull.side || 1),
    first = { x: hull.x + nx * offset, z: hull.z + nz * offset },
    second = { x: hull.x - nx * offset, z: hull.z - nz * offset };
  return open(first) ? first : open(second) ? second : to;
}
