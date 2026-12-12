import { IslandGuideContext } from "../companion/IslandGuide";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { RotateCw } from "lucide-react";
import { useSearchParams } from "react-router";
import type { CreationDefinition, CreationPlacement } from "@island/contracts";
import { creationPlacementError } from "@island/world-core";
import type { useWorld } from "../useWorld";
import type { CreationEditor } from "./CreationModel";
import { Workshop } from "./Workshop";
import { api } from "../api";
export function useCreations(
  world: ReturnType<typeof useWorld>,
  stopWalking: () => void,
) {
  const [open, setOpen] = useState(false),
    [active, setActive] = useState<CreationPlacement | null>(null),
    [preview, setPreview] = useState<CreationPlacement | null>(null);
  const blocked =
    !world.user ||
    !world.record ||
    !world.ready ||
    world.unsupported ||
    world.status === "conflict";
  const cancel = useCallback(() => {
    setActive(null);
    setPreview(null);
  }, []);
  const close = useCallback(() => setOpen(false), []);
  const show = () => {
    cancel();
    stopWalking();
    setOpen(true);
  };
  const userId = world.user?.id ?? null;
  const priorAccount = useRef(userId);
  useEffect(() => {
    cancel();
    if (priorAccount.current !== userId) setOpen(false);
    priorAccount.current = userId;
  }, [userId, world.record?.id, cancel]);
  useEffect(() => {
    if (blocked) cancel();
  }, [blocked, cancel]);
  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active, cancel]);
  const begin = (d: CreationDefinition) => {
    if (blocked) {
      world.notify("请先登录并等待家园加载，或处理存档冲突，再摆放造物。");
      return;
    }
    stopWalking();
    const f: CreationPlacement = {
      id: crypto.randomUUID(),
      definitionId: d.id,
      definitionVersion: d.version,
      blueprint: d.blueprint,
      x: 0,
      z: 0,
      rotation: 0,
    };
    setActive(f);
    setPreview(null);
    setOpen(false);
  };
  const [params, setParams] = useSearchParams();
  const requestedId = params.get("placeCreation");
  const requestedVersion = params.get("version");
  useEffect(() => {
    if (!requestedId || !world.ready) return;
    let current = true;
    const clear = () => {
      setParams((previous) => {
        const next = new URLSearchParams(previous);
        next.delete("placeCreation");
        next.delete("version");
        return next;
      }, { replace: true });
    };
    if (blocked) {
      world.notify("请先登录并确认家园存档，再从背包摆放作品。");
      clear();
      return;
    }
    const abort = new AbortController();
    void api<{ items: CreationDefinition[] }>("/creations", {
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(12000)]),
    }).then(({ items }) => {
      if (!current) return;
      const saved = items.find((item) => item.id === requestedId && String(item.version) === requestedVersion);
      if (saved) begin(saved);
      else world.notify("这件作品已更新或不在你的背包里，请打开「我的作品」重新选择。");
      clear();
    }).catch(() => {
      if (!current) return;
      world.notify("暂时无法读取作品，请从背包再试一次。");
      clear();
    });
    return () => { current = false; abort.abort(); };
  }, [requestedId, requestedVersion, world.ready, userId, world.record?.id, blocked, setParams]);
  const move = (id: string) => {
    if (blocked) return;
    const f = world.snapshot.creations?.find((f) => f.id === id);
    if (f) {
      stopWalking();
      setActive(f);
      setPreview(f);
      setOpen(false);
    }
  };
  const store = (id: string) => {
    if (blocked) return;
    const changed = world.edit((w) => ({
      ...w,
      creations: (w.creations ?? []).filter((f) => f.id !== id),
    }));
    if (!changed) return;
    cancel();
    world.notify("造物已收起，设计仍在物品工坊里。可用撤销恢复这次摆放。");
  };
  const problem = preview
    ? creationPlacementError(world.snapshot, preview)
    : "点击岛上的空地，选择摆放位置。";
  // Follow a lamp into the real island. Keep user-defined names and placement coordinates local.
  const stream = useContext(IslandGuideContext)?.stream;
  const lampHint = active?.blueprint.parts.some((part) => part.light)
    ? problem || "这里可以放灯。确认摆放后，回头看看亮光能不能帮朋友认路。"
    : null;
  useLayoutEffect(() => {
    if (!stream || !lampHint) return;
    stream.emit({
      type: "journey.changed",
      view: { area: "village", spot: "摆放小灯", hint: lampHint.slice(0, 80), facing: null, nearby: null },
    });
    return () => stream.emit({ type: "journey.changed", view: null });
  }, [stream, lampHint]);
  const editor: CreationEditor = {
    active: !!active,
    preview,
    invalid: !!problem,
    selectedId: preview ? (active?.id ?? null) : null,
    onPoint: (x, z) => {
      if (active && !blocked)
        setPreview({
          ...active,
          x: Math.round(x * 4) / 4,
          z: Math.round(z * 4) / 4,
        });
    },
    onSelect: move,
  };
  return {
    editor,
    cancel,
    show,
    begin,
    canPlace: !blocked,
    ui: (
      <>
        {open && (
          <Workshop
            key={userId ?? "visitor"}
            userId={userId}
            onClose={close}
            onPlace={begin}
            canPlace={!blocked}
            placed={world.snapshot.creations ?? []}
            onMove={move}
            onStore={store}
          />
        )}
        {active && (
          <section className="creation-tray" aria-label="摆放造物">
            <div>
              <strong>
                {active.blueprint.name} · 第 {active.definitionVersion} 版
              </strong>
              <p role="status">{problem || "位置合适，可以放在这里。"}</p>
            </div>
            <div className="creation-row">
              <button
                onClick={() => {
                  const rotation = ((active.rotation + 1) % 4) as 0 | 1 | 2 | 3;
                  setActive({ ...active, rotation });
                  setPreview((p) => (p ? { ...p, rotation } : null));
                }}
              >
                <RotateCw size={16} />
                旋转 {active.rotation * 90}°
              </button>
              <button
                className="creation-primary"
                disabled={blocked || !preview || !!problem}
                onClick={() => {
                  if (!preview || problem || blocked) return;
                  const f = preview;
                  const changed = world.edit((w) => ({
                    ...w,
                    creations: [
                      ...(w.creations ?? []).filter((p) => p.id !== f.id),
                      f,
                    ],
                  }));
                  if (!changed) return;
                  cancel();
                  world.notify("造物摆好啦，正在保存到家园。");
                }}
              >
                确认摆放造物
              </button>
              {world.snapshot.creations?.some((f) => f.id === active.id) && (
                <button onClick={() => store(active.id)}>收起造物</button>
              )}
              <button onClick={cancel}>取消摆放</button>
            </div>
          </section>
        )}
      </>
    ),
  };
}
