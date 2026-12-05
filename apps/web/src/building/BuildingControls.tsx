import { useEffect, useState } from "react";
import { cellMin } from "@island/world-core";
import "./building-controls.css";
import ItemPreview from "./ItemPreview";
import { deviceDefinitions, type DeviceInstance } from "@island/contracts";
import type { useBuilder } from "./useBuilder";
import type { useWorld } from "../useWorld";
import {
  glyphForBlock,
  glyphForDevice,
  glyphForKind,
  ItemGlyph,
  type GlyphId,
} from "./itemGlyphs";

const materials = [
  { id: "island:stone", name: "石块", glyph: "stone" },
  { id: "island:wood", name: "木块", glyph: "wood" },
  { id: "island:glass", name: "玻璃", glyph: "glass" },
] as const;

const kinds = [
  ...Object.entries(deviceDefinitions).map(([id, d]) => ({
    id: id as DeviceInstance["definitionId"],
    name: d.name,
  })),
  { id: "bench" as const, name: "长椅" },
  { id: "flower" as const, name: "花丛" },
];

function storedName(d: DeviceInstance) {
  if (d.payload.kind === "nameplate") return d.payload.name || "命名牌";
  if (d.payload.kind === "sign")
    return d.payload.lines.find((line) => line.trim()) || "告示牌";
  return deviceDefinitions[d.definitionId].name;
}

function Slot({
  label,
  pressed,
  glyph,
  onClick,
}: {
  label: string;
  pressed: boolean;
  glyph: GlyphId;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="item-slot"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <span>
        <ItemGlyph id={glyph} size={36} />
      </span>
      <span className="item-slot-name">{label}</span>
    </button>
  );
}

export default function BuildingControls({
  builder: b,
  room,
  onToggleMode,
  onFinish,
}: {
  onToggleMode?: () => void;
  onFinish?: () => void;
  builder: ReturnType<typeof useBuilder>;
  room: ReturnType<typeof useWorld>;
}) {
  const [compact, setCompact] = useState(true);
  const focus = (view?: "near" | "top") => {
    const batchCell = b.editor?.batch?.selection?.end;
    const targetCell =
      batchCell ?? (b.target && "cell" in b.target ? b.target.cell : null);
    const min = targetCell ? cellMin(targetCell, b.grid) : null;
    window.dispatchEvent(
      new CustomEvent("island-focus-building", {
        detail: {
          view,
          point:
            view && min
              ? { x: min.x + 0.5, y: min.y + 0.5, z: min.z + 0.5 }
              : undefined,
        },
      }),
    );
    setCompact(true);
  };
  const rotate = () => b.setRotation(((b.rotation + 1) % 4) as 0 | 1 | 2 | 3);
  useEffect(() => {
    if (!b.editor) return;
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.defaultPrevented ||
        e.repeat ||
        el?.closest(
          "input, textarea, select, [contenteditable=true], [role=dialog]",
        ) ||
        document.querySelector("[aria-modal=true]")
      )
        return;
      const k = e.key.toLowerCase();
      if (e.altKey || e.shiftKey) return;
      if (k === "z" && room.history.length) {
        e.preventDefault();
        room.undo();
        return;
      }
      if (e.ctrlKey || e.metaKey) return;
      if (b.editor?.mode === "build" && ["1", "2", "3"].includes(k)) {
        e.preventDefault();
        b.setMaterial(materials[Number(k) - 1]!.id);
      } else if (k === "r" && b.editor?.mode === "device") {
        e.preventDefault();
        rotate();
      } else if (k === "f") {
        e.preventDefault();
        focus("near");
      } else if (k === "escape") {
        b.editor?.batch?.cancel();
        b.editor?.select(null);
      } else if (
        (k === "enter" || (b.editor?.mode === "remove" && k === "delete")) &&
        !el?.closest("button, a")
      ) {
        e.preventDefault();
        if (b.canCommit) b.commit();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (!b.editor) return null;
  const mode = b.editor.mode;
  const held =
    mode === "build"
      ? glyphForBlock(b.editor.block.definitionId)
      : glyphForKind(b.kind);
  const selectedName =
    mode === "build"
      ? b.shape === "door"
        ? "木门"
        : materials.find((m) => m.id === b.material)!.name
      : kinds.find((k) => k.id === b.kind)!.name;
  const descriptions: Partial<Record<GlyphId, string>> = {
    stone: "不透明的实心石块，可搭墙、地板和屋顶，会挡住角色。",
    wood: "带木纹的实心方块，可搭木屋、地板和屋顶，会挡住角色。",
    glass: "半透明的完整方块，适合做窗户；能看穿，但角色不能穿过。",
    bookshelf: "摆好后点击书架，创建笔记本或短笺；上架后朋友才能阅读。",
    sign: "独立立在地上的告示牌，可写四行文字，每行最多 24 字。",
    nameplate: "带支架的立体小牌，为小屋或角落起名，最多 20 字。",
    display: "带透明玻璃的展示柜。摆好后选择已有背包物品，不扣除数量。",
    bench: "可坐的长椅。放在地面或完整支撑的平台上，前方要留出空间。",
    flower: "一簇花，可种在地面或完整支撑的平台上。",
  };
  const stored = (room.snapshot.devices ?? []).filter(
    (d) =>
      d.placement.state === "stored" &&
      b.kind !== "bench" &&
      b.kind !== "flower" &&
      d.definitionId === b.kind,
  );
  const explanation = (
    <section className="item-explanation" aria-label="所选物件说明">
      <strong>{selectedName}</strong>
      <p>
        {mode === "build" && b.shape === "door"
          ? "留出上下两格，放在地面或整块地板上。完成搭建后，点门就能开关。"
          : mode === "build" && b.shape === "slab"
            ? "半格高，可直接走上去。点它的顶面再放同材质半砖，就能合成整块。"
            : mode === "build" && b.shape === "stairs"
              ? "每级半格。从低的一侧走上去，旋转可换上升方向。"
              : descriptions[held]}
      </p>
      {!compact && (
        <ItemPreview
          kind={held}
          rotation={mode === "build" ? 0 : b.rotation}
          block={mode === "build" ? b.editor.block : undefined}
        />
      )}
    </section>
  );
  return (
    <>
      {mode === "remove" && b.target && b.targetScreen && (
        <button
          className="building-remove-here"
          style={{ left: b.targetScreen.x, top: b.targetScreen.y }}
          disabled={!!b.previewError}
          onClick={b.commit}
        >
          整理此处
        </button>
      )}
      <aside
        className={`building-controls${compact ? " is-compact" : ""}`}
        aria-label="建造与整理"
        data-mode={mode}
      >
        <strong>
          {mode === "build"
            ? "搭一间自己的小屋"
            : mode === "remove"
              ? "整理这片空间"
              : "布置小屋"}
        </strong>
        <div className="building-panel-actions">
          {onToggleMode && (
            <button onClick={onToggleMode}>
              {mode === "build" ? "拆除" : "搭方块"}
            </button>
          )}
          {onFinish && <button onClick={onFinish}>完成搭建</button>}
          <button type="button" onClick={() => setCompact(!compact)}>
            {compact ? "展开物件与说明" : "收起面板选位置"}
          </button>
          <button
            type="button"
            onClick={() => {
              focus();
            }}
          >
            定位绿色建造区
          </button>
        </div>
        {mode === "build" && b.shape !== "door" && (
          <div
            className="item-row building-hotbar"
            role="group"
            aria-label="材料"
          >
            {materials.map((m) => (
              <Slot
                key={m.id}
                label={m.name}
                glyph={m.glyph}
                pressed={b.material === m.id}
                onClick={() => b.setMaterial(m.id)}
              />
            ))}
          </div>
        )}
        {mode === "build" && (
          <div className="building-shape">
            <label>
              搭法{" "}
              <select
                value={b.shape}
                onChange={(e) =>
                  b.changeShape(e.target.value as typeof b.shape)
                }
              >
                <option value="single">单块</option>
                {b.formsEnabled && <option value="slab">半砖</option>}
                {b.formsEnabled && <option value="stairs">楼梯</option>}
                {b.doorsEnabled && <option value="door">木门</option>}
                <option value="wall">搭一排墙</option>
                <option value="floor">铺地板</option>
              </select>
            </label>
            {(b.shape === "stairs" || b.shape === "door") && (
              <button
                type="button"
                onClick={() =>
                  b.setFacing(((b.facing + 1) % 4) as typeof b.facing)
                }
              >
                {b.shape === "door"
                  ? `旋转木门 · 门位于${["北", "东", "南", "西"][b.facing]}侧`
                  : `旋转楼梯 · 向${["南", "东", "北", "西"][b.facing]}上升`}
              </button>
            )}
            {b.shape === "wall" && (
              <label>
                墙高{" "}
                <select
                  value={b.wallHeight}
                  onChange={(e) => b.setWallHeight(Number(e.target.value))}
                >
                  {Array.from({ length: b.grid?.height ?? 16 }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1} 格
                    </option>
                  ))}
                </select>
              </label>
            )}
            {b.batchPlan && (
              <button type="button" onClick={b.editor.batch?.cancel}>
                重选范围
              </button>
            )}
          </div>
        )}
        <div className="building-quick-actions">
          <button type="button" onClick={() => focus("near")} title="F">
            近看目标
          </button>
          <button type="button" onClick={() => focus("top")}>
            俯视目标
          </button>
          {mode === "device" && (
            <button
              type="button"
              onClick={rotate}
              aria-label={`旋转，当前朝向 ${b.rotation * 90} 度`}
            >
              旋转 {b.rotation * 90}° · R
            </button>
          )}
          <button
            type="button"
            disabled={!room.history.length}
            onClick={room.undo}
          >
            撤销 · Z
          </button>
        </div>
        <div className="building-settings" hidden={compact}>
          <p>
            {mode === "build"
              ? b.batchActive
                ? "在同一层选择两端，或按住拖出范围。墙沿较长的一边对齐。"
                : "鼠标移动预览，单击放置；拖动调整视角。手机点选位置，再点“放置”。按 1 / 2 / 3 切换材料。"
              : mode === "remove"
                ? "选中树花椅、方块或装置，再确认。收起装置会保留作品。"
                : "选择物件后，鼠标指向预览、单击放置；手机点选位置再点“放置”。R 旋转，Z 撤销。"}
          </p>
          {mode === "build" && explanation}
          {mode === "device" && (
            <>
              <div>
                <span className="field-label">摆什么</span>
                <div className="item-row" role="group" aria-label="摆什么">
                  {kinds.map((k) => (
                    <Slot
                      key={k.id}
                      label={k.name}
                      glyph={glyphForKind(k.id)}
                      pressed={b.kind === k.id}
                      onClick={() => {
                        b.setKind(k.id);
                        b.setStoredId("");
                      }}
                    />
                  ))}
                </div>
              </div>
              {explanation}
              <div>
                <span className="field-label">新建或重新摆放</span>
                <div className="item-row" role="group" aria-label="待摆放">
                  <Slot
                    label="放一件新的"
                    glyph={held}
                    pressed={b.storedId === ""}
                    onClick={() => b.setStoredId("")}
                  />
                  {stored.map((d) => (
                    <Slot
                      key={d.id}
                      label={storedName(d)}
                      glyph={glyphForDevice(d.definitionId)}
                      pressed={b.storedId === d.id}
                      onClick={() => b.setStoredId(d.id)}
                    />
                  ))}
                  {stored.length === 0 && (
                    <small>没有收起的{selectedName}，当前将放一件新的。</small>
                  )}
                </div>
              </div>
            </>
          )}
          {mode === "remove" && (
            <p>
              <ItemGlyph id="shovel" size={36} />
              铲子会跟着鼠标走。点选要整理的东西，再确认。
            </p>
          )}
          <label>
            <input
              type="checkbox"
              checked={b.cutaway}
              onChange={(e) => b.setCutaway(e.target.checked)}
            />
            淡化高处方块，看看屋里
          </label>
        </div>
        <div className="building-confirmation">
          {compact && mode !== "remove" && (
            <strong>已选：{selectedName}</strong>
          )}
          <p role="status">
            {b.batchActive
              ? b.batchPlan
                ? `已选 ${b.batchPlan.count} 格。${b.previewError ?? "可拖动或点选调整终点，确认后一起放置。"}`
                : "点起点和终点，或按住拖出范围。选好后确认搭建。"
              : b.previewError
                ? `⚠ ${b.previewError}`
                : b.target
                  ? mode === "remove"
                    ? "✓ 物件已选，可以整理。"
                    : "✓ 位置可用，可单击或点“放置”。"
                  : mode === "remove"
                    ? "点击要整理的物件或方块，再确认整理。"
                    : "鼠标指向预览、单击放置；手机点选位置后点“放置”。"}
          </p>
          {!b.batchActive && b.target && "cell" in b.target && (
            <small className="building-position">
              网格 {b.target.cell.x + 1}, {b.target.cell.z + 1} · 第{" "}
              {b.target.cell.y + 1} 层
            </small>
          )}
          <button
            className="primary-button"
            disabled={!b.canCommit}
            onClick={b.commit}
          >
            {b.batchActive
              ? "确认搭建"
              : mode === "remove"
                ? "确认整理"
                : "放置"}
          </button>
        </div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("island-safe-entry"))}
        >
          回到安全入口
        </button>
      </aside>
    </>
  );
}
