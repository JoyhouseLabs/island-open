import { Fragment, useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Compass,
  Lightbulb,
  MapPin,
  Shapes,
  Sparkles,
} from "lucide-react";
import { featuresStatus, type FeatureFlags } from "../contentStore";
import { paths } from "../routes";

const ideas = [
  {
    id: "welcomeLamp",
    scene: "island",
    name: "给远方的朋友留一盏灯",
    icon: Sparkles,
    detail: "跟小墨读一句书、做一盏灯，帮小狐狸找到家。",
    path: paths.lamp,
  },
  {
    id: "read",
    scene: "library",
    name: "读一段《千字文》",
    icon: BookOpen,
    detail: "打开书，跟着图和文字读一小段。",
    path: "/books/qianziwen",
  },
  {
    id: "geometry",
    scene: "library",
    name: "做个形状实验",
    icon: Shapes,
    detail: "转动立体模型，找找它们的面和顶点。",
    path: "/learn/lessons/geometry-01-solids",
  },
  {
    id: "lamp",
    scene: "library",
    name: "做一盏小灯",
    icon: Lightbulb,
    detail: "用三个部件做台灯，给它起名字。",
    path: `${paths.library}?workshop=lamp`,
  },
  {
    id: "view",
    scene: "mountain",
    name: "去山顶看风景",
    icon: Compass,
    detail: "去听风山，沿山路走到观景台。",
    path: paths.mountain,
  },
  {
    id: "explore",
    scene: "wilderness",
    name: "寻找恐龙足迹",
    icon: Compass,
    detail: "从营地出发，用探索手记记下发现。",
    path: paths.wilderness,
  },
  {
    id: "bird",
    scene: "island",
    name: "找闪电鸟",
    icon: Sparkles,
    detail: "到主岛北面的山顶附近看看。",
    path: paths.island,
  },
] as const;
export type MapIdea = (typeof ideas)[number];

function readActivity(scope: string | null) {
  try { return scope ? localStorage.getItem(`island-last-activity:${scope}`) : null; }
  catch { return null; }
}

export function useIslandGuide(scope: string | null, signedIn: boolean, currentPath: string) {
  const storageKey = scope && `island-map-goal:${scope}`;
  const [goal, setGoal] = useState<{ scope: string; id: string } | null>(null);
  const [recent, setRecent] = useState<{ scope: string; id: string } | null>(null);
  const remember = useCallback((id: MapIdea["id"]) => {
    if (!scope) return;
    setRecent({ scope, id });
    try { localStorage.setItem(`island-last-activity:${scope}`, id); }
    catch { /* Available for this visit. */ }
  }, [scope]);
  useEffect(() => {
    const arrived = ideas.find(idea => idea.id !== "bird" && idea.path === currentPath);
    if (arrived) remember(arrived.id);
    else if (scope) {
      const id = readActivity(scope);
      if (id) setRecent({ scope, id });
    }
  }, [scope, currentPath, remember]);
  const [flags, setFlags] = useState<FeatureFlags | null>(null);
  useEffect(() => {
    if (!scope) return;
    let active = true;
    void featuresStatus().then((next) => {
      if (active) setFlags(next);
    });
    return () => {
      active = false;
    };
  }, [scope]);
  useEffect(() => {
    if (!scope || !storageKey) return;
    try {
      const saved = sessionStorage.getItem(storageKey);
      setGoal(saved ? { scope, id: saved } : null);
    } catch {
      setGoal(null);
    }
  }, [scope, storageKey]);

  const choose = (id: MapIdea["id"] | null) => {
    if (!scope || !storageKey) return;
    setGoal(id ? { scope, id } : null);
    try {
      if (id) sessionStorage.setItem(storageKey, id);
      else sessionStorage.removeItem(storageKey);
    } catch {
      // The current map still remembers the selection.
    }
  };
  const available = scope
    ? ideas.filter(({ id }) =>
        id === "geometry"
          ? signedIn && flags?.learning
          : id === "bird"
            ? flags?.birds
            : true,
      )
    : [];
  const selected = available.find(
    ({ id }) => goal?.scope === scope && goal?.id === id,
  );
  const lastId = recent && recent.scope === scope ? recent.id : null;
  return { available, selected, choose, last: available.find(idea => idea.id === lastId), remember };
}

export function IslandGuide({
  available,
  selected,
  choose,
  launch,
  scene,
}: ReturnType<typeof useIslandGuide> & {
  scene: string;
  launch: (idea: MapIdea) => void;
}) {
  return (
    <section className="island-guide" aria-label="地图上的活动">
      <h3>选一件想做的事</h3>
      <div className="island-guide-ideas">
        {available.map(({ id, icon: Icon, name, detail, scene: place }) => (
          <Fragment key={id}>
            <button
              aria-pressed={selected?.id === id}
              onClick={() => choose(id)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>
                <strong>{name}</strong>
                <small>
                  {place === "library"
                    ? "林间书屋"
                    : place === "mountain"
                      ? "听风山"
                      : place === "wilderness" ? "外围探索" : "主岛"}{" "}
                  · {detail}
                </small>
              </span>
            </button>
            {selected?.id === id && (
              <div className="island-guide-target">
                <div role="status">
                  <MapPin size={17} aria-hidden="true" /> 已标记「{name}」
                </div>
                <button
                  className="nav-primary"
                  onClick={() => launch(selected)}
                >
                  {id === "bird"
                    ? scene === "island"
                      ? "去山顶附近"
                      : "返回主岛"
                    : "出发"}
                </button>
                <button onClick={() => choose(null)}>清除标记</button>
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </section>
  );
}
