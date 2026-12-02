import { useEffect, useState } from "react";
import { Shapes } from "lucide-react";
import type { CreationDefinition } from "@island/contracts";
import { api } from "../api";
import { creationPlacementPath } from "../creations/travel";
import { paths } from "../routes";
import { menus } from "./store";
import type { BagContext } from "./Backpack";

export default function CreationPocket({
  context,
  query,
  onlyUsable,
  revision,
  go,
}: {
  context: BagContext;
  query: string;
  onlyUsable: boolean;
  revision: number;
  go: (path: string) => void;
}) {
  const [items, setItems] = useState<CreationDefinition[] | null>(null);
  const [error, setError] = useState("");
  const userId = context.userId;
  useEffect(() => {
    setItems(null);
    setError("");
    if (!userId) return;
    const abort = new AbortController();
    void api<{ items: CreationDefinition[] }>("/creations", {
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(12000)]),
    }).then(
      (result) => {
        if (!abort.signal.aborted) setItems(result.items);
      },
      () => {
        if (!abort.signal.aborted)
          setError("暂时无法打开作品，请点「刷新」再试。");
      },
    );
    return () => abort.abort();
  }, [userId, revision]);

  const editable = !context.visiting && !context.compact;
  const mainIsland = context.scene === "island";
  const actions = menus.actions?.();
  const usableHere = editable && mainIsland && !!actions?.canPlaceCreation;
  const mayPlace =
    editable && !!context.homeId && (mainIsland ? usableHere : true);
  const visible = items?.filter(
    (item) =>
      item.blueprint.name.includes(query.trim()) && (!onlyUsable || usableHere),
  );

  return (
    <>
      {!userId && <p>登录后，这里会显示你保存的作品。</p>}
      {userId && !items && !error && <p role="status">正在取出你的作品…</p>}
      {error && <p role="alert">{error}</p>}
      {visible?.map((item) => (
        <article className="bag-item" key={item.id}>
          <span
            className="bag-icon"
            style={{ color: item.blueprint.parts[0]!.color }}
          >
            <Shapes aria-hidden="true" size={23} />
          </span>
          <div>
            <h3>{item.blueprint.name}</h3>
            <small>
              第 {item.version} 版 · {item.blueprint.parts.length} 个部件
            </small>
          </div>
          {mayPlace && (
            <button
              disabled={!!actions?.blocked}
              onClick={() => {
                if (usableHere && actions?.placeCreation) {
                  menus.open(null);
                  actions.placeCreation(item);
                } else go(creationPlacementPath(item));
              }}
            >
              {mainIsland ? "摆进家园" : "回主岛摆放"}
            </button>
          )}
        </article>
      ))}
      {visible?.length === 0 && (
        <p>
          {items?.length
            ? "没有符合当前筛选的作品。"
            : "你保存的新作品会放在这里。"}
        </p>
      )}
      {editable && (
        <button
          className="nav-primary"
          disabled={!!actions?.blocked}
          onClick={() => {
            if (actions?.workshop) {
              menus.open(null);
              actions.workshop();
            } else go(`${paths.library}?workshop=lamp`);
          }}
        >
          打开物品工坊
        </button>
      )}
    </>
  );
}
