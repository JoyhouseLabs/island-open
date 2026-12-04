import {
  buildingBudgets,
  buildGridForScene,
  type BlockValue,
  type BuildGrid,
  type Cell,
  type WorldSnapshot,
  type WorldOp,
} from "@island/contracts";
import { cellKey, inGrid, readCells, validateBuilding } from "./building.js";
import { applyWorldOps } from "./patch.js";

export type BatchShape = "wall" | "floor";
export type BlockSelection = { start: Cell; end: Cell };

/** A wall snaps to the dominant horizontal axis. Both shapes start on the picked layer. */
export function planBlockSelection(
  world: WorldSnapshot,
  grid: BuildGrid,
  selection: BlockSelection,
  shape: BatchShape,
  wallHeight: number,
  material: BlockValue,
) {
  const { start, end } = selection;
  const last = { x: end.x, y: start.y, z: end.z };
  if (shape === "wall") {
    if (Math.abs(last.x - start.x) >= Math.abs(last.z - start.z))
      last.z = start.z;
    else last.x = start.x;
    last.y += wallHeight - 1;
  }
  const min = {
    x: Math.min(start.x, last.x),
    y: start.y,
    z: Math.min(start.z, last.z),
  };
  const max = {
    x: Math.max(start.x, last.x),
    y: last.y,
    z: Math.max(start.z, last.z),
  };
  const count = (max.x - min.x + 1) * (max.y - min.y + 1) * (max.z - min.z + 1);
  const bounds = { min, max, count };
  const invalid = (error: string) => ({ ...bounds, error, snapshot: null });
  if (grid.id !== buildGridForScene(world.scene)?.id)
    return invalid("选区与当前地块不匹配。");
  if (![start.x, start.y, start.z, end.x, end.y, end.z].every(Number.isInteger))
    return invalid("请选择完整的格子。");
  if (shape === "wall" && (!Number.isInteger(wallHeight) || wallHeight < 1))
    return invalid("墙高至少为一格。");
  if (!inGrid(start, grid) || !inGrid(end, grid) || !inGrid(max, grid))
    return invalid("选区超出地块或高度上限，请缩小范围。");
  if (count > buildingBudgets.layoutTargets)
    return invalid(
      `一次最多放 ${buildingBudgets.layoutTargets} 格，请缩小选区。`,
    );
  const cells = readCells(world.construction);
  if (cells.size + count > buildingBudgets.blocks)
    return invalid(
      `放置后会超过 ${buildingBudgets.blocks} 个方块，请缩小选区。`,
    );
  const ops: WorldOp[] = [];
  for (let y = min.y; y <= max.y; y++) {
    for (let z = min.z; z <= max.z; z++) {
      for (let x = min.x; x <= max.x; x++) {
        const cell = { x, y, z };
        if (cells.has(cellKey(cell)))
          return invalid(
            `第 ${y + 1} 层的格子 (${x + 1}, ${z + 1}) 已有方块。`,
          );
        ops.push({ op: "block.set", cell, expected: null, value: material });
      }
    }
  }
  const applied = applyWorldOps(world, ops);
  if (!applied.ok) return invalid("选区已有变化，请重新选择。");
  const error = validateBuilding(applied.snapshot, world);
  return error
    ? invalid(error)
    : { ...bounds, error: null, snapshot: applied.snapshot };
}
