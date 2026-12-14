import type { BlockValue, Cell, PackSpace } from "@island/contracts";
import { bodyBlocked, cellKey, moveBody, solidParts } from "./building.js";
import { packStructureCells } from "./statics.js";
import { packSurfaces } from "./surfaces.js";

const grid = { origin: { x: 0, y: 0, z: 0 } };
type Anchor = PackSpace["anchors"][number];
type Structure = PackSpace["structures"][number];
export type PackSpot = Readonly<Cell & { surface: string }>;
export type PackStop = Readonly<Anchor & { spot: PackSpot }>;
export type PackSolid = {
  kind: Structure["kind"];
  surface: string;
  min: Cell;
  max: Cell;
};
type Edge = { to: PackSpot; samples: Cell[] };

// A legal move between tile centres must work with the player's real body.
// Walk uphill in eighths, preserving vertical lift before horizontal travel.
// Reversing that exact sweep permits descent, never an arbitrary drop.
function sweep(low: PackSpot, high: PackSpot, cells: Map<string, BlockValue>) {
  let p: Cell = low;
  const samples = [p];
  const delta = { x: (high.x - low.x) / 8, z: (high.z - low.z) / 8, y: 0 };
  for (let i = 0; i < 8; i++) {
    const { position, blocked } = moveBody(p, delta, cells, [], grid, true);
    if (blocked.x || blocked.z || position.y > high.y) return;
    if (p.y !== position.y) samples.push({ ...p, y: position.y });
    samples.push(position);
    p = position;
  }
  return p.y === high.y ? samples : undefined;
}

/** Input has already passed packSchema. No save, site or construction grid access. */
export function compilePackSpace(space: PackSpace, size: number) {
  const cells = new Map<string, BlockValue>();
  const solids: PackSolid[] = [];
  const surfaces = new Map<string, Structure>();
  const columns = new Map<string, PackSpot[]>();
  const edges = new Map<PackSpot, Edge[]>();
  const half = size / 2;
  const tile = (x: number, z: number) => Math.floor(x) + "," + Math.floor(z);
  function add(x: number, y: number, z: number, surface: string) {
    const spot = { x: x + 0.5, y, z: z + 0.5, surface };
    if (bodyBlocked(spot, cells, [], grid)) return;
    const key = tile(x, z);
    const column = columns.get(key) ?? [];
    column.push(spot);
    columns.set(key, column);
    edges.set(spot, []);
  }
  for (const s of space.structures) {
    if (surfaces.has(s.id)) throw Error("结构编号重复 " + s.id);
    surfaces.set(s.id, s);
    const block: BlockValue = {
      definitionId: packSurfaces[s.kind].material,
      definitionVersion: 1,
      rotation: 0,
      ...(s.kind === "stairs"
        ? ({ form: "stairs", rotation: s.rotation } as const)
        : {}),
    };
    for (const c of packStructureCells(s)) {
      if (cells.size >= 512) throw Error(s.id + " 超过场景 512 格结构上限");
      if (c.x < -half || c.z < -half || c.x >= half || c.z >= half)
        throw Error(s.id + " 超出场景边界");
      if (cells.has(cellKey(c))) throw Error(s.id + " 结构重叠 " + cellKey(c));
      cells.set(cellKey(c), block);
      for (const box of solidParts(c, block, grid))
        solids.push({ kind: s.kind, surface: s.id, ...box });
    }
  }
  for (let x = -half; x < half; x++)
    for (let z = -half; z < half; z++) add(x, 0, z, "ground");
  for (const s of surfaces.values())
    if (packSurfaces[s.kind].walkable)
      for (const c of packStructureCells(s)) add(c.x, c.y + 1, c.z, s.id);

  for (const a of edges.keys()) {
    for (const key of [tile(a.x + 1, a.z), tile(a.x, a.z + 1)]) {
      for (const b of columns.get(key) ?? []) {
        const [low, high] = a.y <= b.y ? [a, b] : [b, a];
        if (high.y - low.y > 1) continue;
        const samples = sweep(low, high, cells);
        if (!samples) continue;
        edges.get(low)!.push({ to: high, samples });
        edges.get(high)!.push({ to: low, samples: samples.slice().reverse() });
      }
    }
  }
  const stops = new Map<string, PackStop>();
  const bySpot = new Map<PackSpot, PackStop>();
  const at = (x: number, z: number, surface: string) =>
    columns.get(tile(x, z))?.find((p) => p.surface === surface);
  for (const a of space.anchors) {
    if (stops.has(a.id)) throw Error("锚点编号重复 " + a.id);
    const spot = at(a.x, a.z, a.surface);
    const s = surfaces.get(a.surface);
    if (!spot || (s && !packSurfaces[s.kind].anchor))
      throw Error(a.id + " 缺少平坦支撑或净空不足，请检查 " + a.surface);
    if (bySpot.has(spot)) throw Error(a.id + " 锚点位置重复");
    const stop = { ...a, spot };
    stops.set(a.id, stop);
    bySpot.set(spot, stop);
  }
  const entry = stops.get(space.entry);
  if (!entry || entry.lesson)
    throw Error("需要独立的出发和返回锚点 " + space.entry);
  function paths(start: PackSpot, end?: PackSpot) {
    const seen = new Map<PackSpot, Edge | null>([[start, null]]);
    for (const from of seen.keys()) {
      if (from === end) break;
      for (const edge of edges.get(from) ?? [])
        if (!seen.has(edge.to))
          seen.set(edge.to, { to: from, samples: edge.samples });
    }
    return seen;
  }
  // Every edge is reversible, so this also proves the route home.
  const reachable = paths(entry.spot);
  for (const stop of stops.values())
    if (!reachable.has(stop.spot)) throw Error("从入口无法步行到达 " + stop.id);
  function route(start: PackSpot, end: PackSpot) {
    if (!reachable.has(start) || !reachable.has(end)) return;
    const prev = paths(start, end);
    const run: Cell[][] = [];
    for (let edge = prev.get(end); edge; edge = prev.get(edge.to))
      run.push(edge.samples.slice(1));
    return [start, ...run.reverse().flat()];
  }
  return {
    solids,
    // Prefer a nearby free spot on the same support. Narrow stairs can
    // use connected adjacent treads, never a disconnected floor below.
    formation(player:PackSpot,count:number){
      if(!count||!reachable.has(player))return [];
      const same:PackSpot[]=[],near:PackSpot[]=[];
      const seen=new Set([player]);
      for(const point of seen){
        for(const edge of edges.get(point)??[]){
          const p=edge.to;
          if(seen.has(p)||Math.hypot(p.x-player.x,p.y-player.y,p.z-player.z)>4)continue;
          seen.add(p);
          if(bySpot.has(p))continue;
          if(p.surface===player.surface)same.push(p);
          else if(Math.abs(p.y-player.y)<=1)near.push(p);
          if(same.length===count)return same;
        }
      }
      return same.concat(near).slice(0,count);
    },
    entry,
    stops: [...stops.values()],
    route,
    at,
    step: (p: PackSpot, dx: number, dz: number) =>
      edges.get(p)?.find(({ to }) => to.x === p.x + dx && to.z === p.z + dz)
        ?.to,
    // Only settled, canonical nodes can activate a lesson. Animation samples cannot.
    stopAt: (spot: PackSpot) => bySpot.get(spot),
    restore: (id: string) => stops.get(id) ?? entry,
  };
}
export type CompiledPackSpace = ReturnType<typeof compilePackSpace>;
