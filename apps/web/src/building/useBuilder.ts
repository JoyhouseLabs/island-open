import { playerAgent } from "../animals/registry";
import { useCallback, useState, useEffect, useMemo } from "react";
import {
  buildGridForScene,
  deviceDefinitions,
  type DeviceInstance,
  type WorldOp,
  type BlockValue,
  type Cell,
  type Placement,
} from "@island/contracts";
import {
  applyWorldOps,
  doorOperations,
  doorIsOpen,
  sameValue,
  bodyBlocked,
  planBlockSelection,
  type BatchShape,
  type BlockSelection,
  readCells,
  cellKey,
  cellMin,
  validateBuilding,
  removalError,
  inGrid,
} from "@island/world-core";
import type { useWorld } from "../useWorld";
import type { BuildTarget, BuildMode, BuildingEditor } from "./types";
import { glyphForBlock, glyphForKind } from "./itemGlyphs";
import { api } from "../api";
export function useBuilder(
  room: ReturnType<typeof useWorld>,
  mode: BuildMode | null,
) {
  const [enabled, setEnabled] = useState(false),
    [target, setTarget] = useState<BuildTarget | null>(null),
    [targetScreen, setTargetScreen] = useState<{ x: number; y: number } | null>(
      null,
    ),
    [material, setMaterial] =
      useState<BlockValue["definitionId"]>("island:stone"),
    [kind, setKind] = useState<
      DeviceInstance["definitionId"] | "bench" | "flower"
    >("island:bookshelf"),
    [rotation, setRotation] = useState<0 | 1 | 2 | 3>(0),
    [cutaway, setCutaway] = useState(false),
    [storedId, setStoredId] = useState("");
  type ToolShape =
    "door" | "single" | BatchShape | NonNullable<BlockValue["form"]>;
  const [shape, setShape] = useState<ToolShape>("single");
  const [doorsEnabled, setDoorsEnabled] = useState(false);
  const [formsEnabled, setFormsEnabled] = useState(false);
  const [facing, setFacing] = useState<BlockValue["rotation"]>(0);
  const form = shape === "slab" || shape === "stairs" ? shape : undefined;
  const block: BlockValue = {
    definitionId: shape === "door" ? "island:wood" : material,
    definitionVersion: 1,
    rotation: form === "stairs" || shape === "door" ? facing : 0,
    ...(shape === "door" ? { door: "lowerClosed" as const } : {}),
    ...(form ? { form } : {}),
  };
  const [selection, setSelection] = useState<BlockSelection | null>(null);
  const [wallHeight, setWallHeight] = useState(1);
  const batchActive =
    mode === "build" && (shape === "wall" || shape === "floor");
  const grid = buildGridForScene(room.snapshot.scene);
  useEffect(() => {
    let active = true;
    setEnabled(false);
    void api<{
      building: boolean;
      islandBuilding?: boolean;
      protocols?: string[];
    }>("/capabilities")
      .then((c) => {
        if (active) {
          setDoorsEnabled(c.protocols?.includes("buildingDoorsV1") ?? false);
          setFormsEnabled(c.protocols?.includes("blockFormsV1") ?? false);
          setEnabled(
            c.building &&
              (room.snapshot.scene !== "island" || !!c.islandBuilding),
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [room.snapshot.scene]);
  useEffect(() => {
    setSelection(null);
    setShape("single");
    setTarget(null);
  }, [mode, room.record?.id, room.snapshot.scene]);
  const batchPlan = useMemo(() => {
    if (!batchActive || !selection || !grid) return null;
    return planBlockSelection(
      room.snapshot,
      grid,
      selection,
      shape,
      wallHeight,
      { definitionId: material, definitionVersion: 1, rotation },
    );
  }, [
    room.snapshot,
    grid,
    selection,
    batchActive,
    shape,
    wallHeight,
    material,
    rotation,
  ]);
  const selectRange = (start: Cell, end: Cell) => {
    setSelection((previous) =>
      previous &&
      cellKey(previous.start) === cellKey(start) &&
      cellKey(previous.end) === cellKey(end)
        ? previous
        : { start, end },
    );
  };
  const confirmRange = () => {
    if (!batchPlan?.snapshot) return;
    const next = batchPlan.snapshot;
    const changed = room.edit((current) =>
      current === room.snapshot ? next : current,
    );
    if (!changed) return;
    room.notify(`已放置 ${batchPlan.count} 个方块，可一次撤销。`);
    setSelection(null);
  };
  const select = (picked: BuildTarget | null) => {
    // Pointer movement within one grid cell must not revalidate the whole world.
    setTarget((previous) =>
      JSON.stringify(previous) === JSON.stringify(picked) ? previous : picked,
    );
  };
  const operations = (picked = target): WorldOp[] => {
    const target = picked;
    if (!target || !mode) return [];
    if ("entityId" in target) {
      const error = removalError(room.snapshot, target.entityId);
      if (error) throw Error(error);
      return [{ op: "remove", id: target.entityId }];
    }
    if ("deviceId" in target) {
      const d = room.snapshot.devices?.find((d) => d.id === target.deviceId);
      return d
        ? [
            {
              op: "device.put",
              expected: d,
              device: { ...d, placement: { state: "stored" } },
            },
          ]
        : [];
    }
    if (!inGrid(target.cell, grid))
      throw Error(
        "这里不在绿色建造区内。点“定位绿色建造区”，再选择网格里的空地。",
      );
    const cells = readCells(room.snapshot.construction),
      value = cells.get(cellKey(target.cell)) ?? null;
    if (
      mode === "build" &&
      target.fillSlab &&
      value?.form === "slab" &&
      block.form === "slab" &&
      value.definitionId === material
    )
      return [
        {
          op: "block.set",
          cell: target.cell,
          expected: value,
          value: { definitionId: material, definitionVersion: 1, rotation: 0 },
        },
      ];
    if (mode === "build" && shape === "door")
      return doorOperations(cells, target.cell, "place", facing);
    if (mode === "remove" && value?.door)
      return doorOperations(cells, target.cell, "remove");
    if (mode === "build" && value)
      throw Error("这里已有方块，请指向它的表面继续搭建。");
    if (mode === "remove" && !value)
      throw Error("这里没有建筑方块，请点击要整理的物件或方块。");
    if (mode === "build" || mode === "remove")
      return [
        {
          op: "block.set",
          cell: target.cell,
          expected: value,
          value: mode === "remove" ? null : block,
        },
      ];
    if (!target.top) throw Error("请选地面或方块的水平顶面。");
    const min = cellMin(target.cell, grid),
      y = value ? (target.surfaceY ?? min.y + 1) : 0;
    const support = value
      ? { type: "blockTop" as const, ...target.cell }
      : { type: "ground" as const };
    if (kind === "bench" || kind === "flower") {
      const id = crypto.randomUUID();
      return [
        {
          op: "place",
          entity: {
            id,
            kind,
            x: min.x + 0.5,
            z: min.z + 0.5,
            seed: 123,
            growth: 1,
          },
        },
        ...(value
          ? [
              {
                op: "entity.support" as const,
                id,
                value: {
                  entityId: id,
                  y,
                  support: { type: "blockTop" as const, ...target.cell },
                },
              },
            ]
          : []),
      ];
    }
    const placement: Placement = {
      state: "placed",
      x: min.x + 0.5,
      y,
      z: min.z + 0.5,
      rotation,
      support,
    };
    const stored = room.snapshot.devices?.find((d) => d.id === storedId);
    if (stored)
      return [
        {
          op: "device.put",
          expected: stored,
          device: { ...stored, placement },
        },
      ];
    const base = {
      id: crypto.randomUUID(),
      definitionVersion: 1 as const,
      dataVersion: 1 as const,
      placement,
    };
    const d: DeviceInstance =
      kind === "island:bookshelf"
        ? {
            ...base,
            definitionId: kind,
            payload: { kind: "bookshelf", collectionId: crypto.randomUUID() },
          }
        : kind === "island:sign"
          ? {
              ...base,
              definitionId: kind,
              payload: { kind: "sign", lines: ["", "", "", ""] },
            }
          : kind === "island:nameplate"
            ? {
                ...base,
                definitionId: kind,
                payload: { kind: "nameplate", name: "我的小屋" },
              }
            : {
                ...base,
                definitionId: kind,
                payload: { kind: "displayCase", itemRef: null },
              };
    return [{ op: "device.put", expected: null, device: d }];
  };
  const prepare = (target: BuildTarget | null) => {
    if (!target) return { error: null, snapshot: null };
    try {
      const r = applyWorldOps(room.snapshot, operations(target));
      return r.ok
        ? {
            error: validateBuilding(r.snapshot, room.snapshot),
            snapshot: r.snapshot,
          }
        : { error: "当前位置不能这样修改。", snapshot: null };
    } catch (e) {
      return { error: (e as Error).message, snapshot: null };
    }
  };
  const preview = useMemo(
    () => prepare(batchActive ? null : target),
    [
      target,
      mode,
      room.snapshot,
      material,
      kind,
      rotation,
      storedId,
      batchActive,
      shape,
      facing,
    ],
  );
  const previewError = batchActive ? (batchPlan?.error ?? null) : preview.error;
  const commit = (prepared = preview, picked = target) => {
    const preview = prepared;
    if (!preview.snapshot) {
      room.notify(preview.error ?? "先点击场景选中位置或物件。");
      return;
    }
    if (preview.error) {
      room.notify(preview.error);
      return;
    }
    if (!room.edit(() => preview.snapshot!)) return;
    room.notify(
      mode === "remove"
        ? "已整理，可撤销。"
        : shape === "door"
          ? "木门已装好。完成搭建后，点门即可开关。"
          : "已放好，等待保存。",
    );
    if (mode === "build" && shape !== "door" && picked && "cell" in picked) {
      const n = picked.normal ?? { x: 0, y: 1, z: 0 };
      setTarget({
        ...picked,
        fillSlab: false,
        surfaceY: undefined,
        cell: {
          x: picked.cell.x + n.x,
          y: picked.cell.y + n.y,
          z: picked.cell.z + n.z,
        },
      });
    } else setTarget(null);
    setStoredId("");
  };
  const toggleDoor = useCallback(
    (cell: Cell, expected: BlockValue) => {
      if (!doorsEnabled || !enabled) return;
      let occupied = false;
      const changed = room.edit((current) => {
        const cells = readCells(current.construction);
        if (!expected.door || !sameValue(cells.get(cellKey(cell)), expected))
          return current;
        const ops = doorOperations(cells, cell, "toggle");
        const player = playerAgent();
        if (player) {
          const leaves = new Map<string, BlockValue>();
          for (const op of ops)
            if (op.op === "block.set" && op.value)
              leaves.set(cellKey(op.cell), op.value);
          occupied = bodyBlocked(
            { x: player.x, y: player.y ?? 0, z: player.z },
            leaves,
            [],
            grid,
          );
          if (occupied) return current;
        }
        const next = applyWorldOps(current, ops);
        return next.ok ? next.snapshot : current;
      });
      if (occupied) room.notify("先退一步，给门留点空间。");
      else if (changed)
        room.notify(doorIsOpen(expected) ? "木门已关上。" : "木门已打开。");
    },
    [doorsEnabled, enabled, grid, room.edit, room.notify],
  );
  const editor: BuildingEditor | undefined = mode
    ? {
        mode,
        block,
        batch: batchActive
          ? {
              selection,
              select: selectRange,
              cancel: () => setSelection(null),
              bounds: batchPlan ?? undefined,
            }
          : undefined,
        target: batchActive ? null : target,
        select,
        place: (picked) => {
          if (mode === "remove" || batchActive) return;
          setTarget(picked);
          commit(prepare(picked), picked);
        },
        reportTarget: (point) =>
          setTargetScreen((previous) =>
            previous?.x === point?.x && previous?.y === point?.y
              ? previous
              : point,
          ),
        previewError,
        device:
          kind === "bench" || kind === "flower" ? "island:bookshelf" : kind,
        held:
          mode === "remove"
            ? "shovel"
            : mode === "build"
              ? glyphForBlock(block.definitionId)
              : glyphForKind(kind),
        rotation,
        cutaway,
      }
    : undefined;
  return {
    grid,
    enabled,
    shape,
    formsEnabled,
    doorsEnabled,
    toggleDoor,
    facing,
    setFacing,
    wallHeight,
    setWallHeight,
    batchActive,
    batchPlan,
    changeShape(next: typeof shape) {
      setSelection(null);
      setTarget(null);
      setShape(next);
    },
    canCommit: batchActive ? !!batchPlan?.snapshot : !!target && !previewError,
    editor,
    target,
    targetScreen,
    material,
    setMaterial,
    kind,
    setKind,
    rotation,
    setRotation,
    cutaway,
    setCutaway,
    storedId,
    setStoredId,
    previewError,
    commit: batchActive ? confirmRange : () => commit(),
  };
}
