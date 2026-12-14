import { playerBody, type PlaceConfig } from "@island/contracts";
import type { WalkSpec } from "./walk.js";
import { walkObstacles } from "./statics.js";

const pondClearance = (scale: number) => 3 + scale * 2.5;
// Plants and lamps use the renderer's fixed-size meshes in format 1.
export function flatPackConfig(config: PlaceConfig): PlaceConfig {
  return {
    ...config,
    props: config.props.map((p) =>
      p.kind === "rock" || p.kind === "pond" ? p : { ...p, scale: 1 },
    ),
  };
}

/** Flat walk spec for one place: its ground shape minus the pond, and a
 *  single doorway home. Registered when the content feed arrives. */
export function placeWalkSpec(config: PlaceConfig, homeGate = true): WalkSpec {
  const { size, shape } = config.ground,
    half = size / 2 - 1.5;
  const pond = config.props.find((p) => p.kind === "pond");
  return {
    spawn: { x: 0, z: Math.round(size * 0.25) },
    walkable: (x, z) => {
      const inside =
        shape === "disc"
          ? Math.hypot(x, z) < half
          : Math.abs(x) < half && Math.abs(z) < half;
      if (!inside) return false;
      return pond
        ? Math.hypot(x - pond.x, z - pond.z) >= pondClearance(pond.scale)
        : true;
    },
    height: () => 0,
    gates: homeGate
      ? [{ x: 0, z: half - 0.5, radius: 3.2, dest: "island" }]
      : [],
  };
}

// A v1 pack uses the place doorway only where its manifest lists island.
// Menu exits and lessons are available everywhere on the walkable floor.
export function flatPackSpec(config: PlaceConfig, homeGate: boolean): WalkSpec {
  const spec = placeWalkSpec(config, homeGate);
  const obstacles = walkObstacles(
    "place-" + config.id,
    [],
    flatPackConfig(config),
  );
  // Nearest approach along an axis-aligned segment. A segment's endpoints
  // suffice for the convex outer boundary, but not for ponds or trunks.
  const pond = config.props.find((p) => p.kind === "pond");
  function clear(x: number, z: number, toX = x, toZ = z) {
    if (!spec.walkable(toX, toZ)) return false;
    const dx = (cx: number) =>
      Math.max(0, Math.min(x, toX) - cx, cx - Math.max(x, toX));
    const dz = (cz: number) =>
      Math.max(0, Math.min(z, toZ) - cz, cz - Math.max(z, toZ));
    if (pond && Math.hypot(dx(pond.x), dz(pond.z)) < pondClearance(pond.scale))
      return false;
    return !obstacles.some((o) => {
      const w = o.halfSize?.x ?? 0,
        d = o.halfSize?.z ?? 0;
      return (
        Math.hypot(Math.max(0, dx(o.x) - w), Math.max(0, dz(o.z) - d)) <
        playerBody.radius + (o.halfSize ? 0 : o.r)
      );
    });
  }
  const { x, z } = spec.spawn;
  if (!clear(x, z)) throw Error("出生点被池塘或道具挡住");
  if (
    config.props.some(
      (p) =>
        Math.abs(p.x) > config.ground.size / 2 ||
        Math.abs(p.z) > config.ground.size / 2 ||
        (config.ground.shape === "disc" &&
          Math.hypot(p.x, p.z) > config.ground.size / 2),
    )
  )
    throw Error("道具中心超出场景边界");
  if (homeGate) {
    const gate = spec.gates[0]!;
    if (!clear(gate.x, gate.z)) throw Error("返回主岛的门被池塘或道具挡住");
    if (clear(x, z, gate.x, gate.z)) return spec;
    const seen = new Set([x + "," + z]);
    const queue = [{ x, z }];
    let reachable = false;
    for (const from of queue) {
      if (Math.hypot(from.x - gate.x, from.z - gate.z) < gate.radius) {
        reachable = true;
        break;
      }
      for (const [sx, sz] of [
        [0, 0.5],
        [0, -0.5],
        [0.5, 0],
        [-0.5, 0],
      ] as const) {
        const nx = from.x + sx,
          nz = from.z + sz,
          key = nx + "," + nz;
        if (seen.has(key) || !clear(from.x, from.z, nx, nz)) continue;
        if (seen.size >= 60000) throw Error("返回路线超过预检预算");
        seen.add(key);
        queue.push({ x: nx, z: nz });
      }
    }
    if (!reachable) throw Error("无法从出生点走到返回主岛的门");
  }
  return spec;
}
