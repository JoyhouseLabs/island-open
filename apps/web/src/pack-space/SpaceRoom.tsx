import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Lightbulb,
  MapPin,
  RotateCcw,
} from "lucide-react";
import type { PackPlace } from "@island/contracts";
import { compilePackSpace, type PackSpot } from "@island/world-core";
import { IslandGuideContext } from "../companion/IslandGuide";
import { useHomeSession } from "../HomeSession";
import {
  useSceneActions,
  useSceneActivities,
  type SceneActivity,
} from "../navigation/store";
import { useInputLayer, topInputLayer } from "../navigation/inputLayers";
import { paths } from "../routes";
import Grove, { type Walk } from "./Grove";
import SpaceTeam from "./SpaceTeam";
import "./room.css";

const directions: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
export default function SpaceRoom({
  place,
  busy,
  start,
  error,
  travel,
}: {
  place: PackPlace;
  busy: boolean;
  start: (id: string, anchorId: string) => void;
  error: string;
  travel: (id: string) => void;
}) {
  const { config, exits, lessons } = place;
  const navigate = useNavigate();
  const location = useLocation();
  const { quality } = useHomeSession();
  const guide = useContext(IslandGuideContext)?.stream;
  const world = useMemo(
    () => compilePackSpace(config.space!, config.ground.size),
    [config],
  );
  const [spot, setSpot] = useState(
    () => world.restore(location.hash.slice(1)).spot,
  );
  const [walk, setWalk] = useState<Walk>();
  const [reset, setReset] = useState(0);
  const [notice, setNotice] = useState("");
  const [panel, setPanel] = useState<"route" | "guide" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => setPanel(null);
  useInputLayer("card", !!panel, dialog, close);
  useEffect(() => {
    const element = dialog.current;
    if (!panel || !element) return;
    element.showModal();
    return () => element.close();
  }, [panel]);
  const stop = walk ? undefined : world.stopAt(spot);
  const lesson = lessons.find((l) => l.id === stop?.lesson);
  const atGate = stop === world.entry;
  const label = walk
    ? "前往" + (world.stopAt(walk.to)?.label ?? "选中位置")
    : (stop?.label ?? (spot.surface === "ground" ? "草地" : "高处平台"));
  const hint = lesson?.hint || config.tagline || "打开路线，选一个想去的地方。";
  const id = stop?.id;
  useEffect(() => {
    if (!guide) return;
    const send = () =>
      guide.emit({
        type: "scene.observed",
        view:
          walk || document.hidden
            ? null
            : {
                area: "place",
                placeId: config.id,
                name: config.name,
                spot: label,
                surface: spot.surface,
                anchorId: id,
                hint,
                facing: null,
                nearby: null,
              },
      });
    send();
    const timer = setInterval(send, 1400);
    document.addEventListener("visibilitychange", send);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", send);
      guide.emit({ type: "scene.observed", view: null });
    };
  }, [guide, config, walk, label, spot, id, hint]);
  function move(to?: PackSpot) {
    if (walk || busy) return;
    const path = to && world.route(spot, to);
    if (!path || !to) {
      setNotice("这里没有可走的路，试试别的落脚点。");
      return;
    }
    close();
    setNotice("");
    if (to === spot) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) setSpot(to);
    else setWalk({ to, path });
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.isComposing ||
        topInputLayer() ||
        panel ||
        e.defaultPrevented
      )
        return;
      if (e.key === "Escape") {
        setWalk(undefined);
        return;
      }
      const delta = directions[e.key];
      if (!delta) return;
      e.preventDefault();
      move(world.step(spot, ...delta));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useSceneActions({ loading: busy });
  const actions: SceneActivity[] = [
    {
      id: "space-route",
      icon: Compass,
      label: "路线",
      disabled: !!walk,
      run: () => setPanel("route"),
    },
  ];
  if (lesson && stop)
    actions.push({
      id: "space-course",
      icon: BookOpen,
      label: lesson.locked ? "先修课" : lesson.completed ? "看成果" : "学一学",
      hint: lesson.title,
      run: () =>
        lesson.locked ? setPanel("guide") : start(lesson.id, stop.id),
    });
  else if (atGate && exits.length)
    actions.push({
      id: "space-exit",
      icon: MapPin,
      label:
        exits.length === 1 && exits[0]!.name.length <= 5
          ? "去" + exits[0]!.name
          : "去别处",
      run: () =>
        exits.length === 1 ? travel(exits[0]!.id) : setPanel("route"),
    });
  actions.push({
    id: "space-guide",
    icon: Lightbulb,
    label: "小提示",
    disabled: !!walk,
    run: () => setPanel("guide"),
  });
  useSceneActivities(actions);
  return (
    <main className="app space-room">
      <div className="scene" aria-label={config.name + "多层场景"}>
        <Grove
          scene={config}
          world={world}
          spot={spot}
          walk={walk}
          move={move}
          reset={reset}
          low={
            quality === "low" || (quality === "auto" && window.innerWidth < 700)
          }
          arrive={(to) => {
            setSpot(to);
            setWalk(undefined);
          }}
        >
          <SpaceTeam world={world} spot={spot} walk={walk} />
        </Grove>
      </div>
      <header className="topbar">
        <button className="room-back" onClick={() => navigate(paths.island)}>
          <ArrowLeft size={17} />
          返回主岛
        </button>
        <button className="room-back" onClick={() => setReset((v) => v + 1)}>
          <RotateCcw size={17} />
          重置视角
        </button>
      </header>
      <section className="space-caption" aria-live="polite">
        <small>
          {place.title} · {config.name}
        </small>
        <h1>
          {label} {!walk && <span>{spot.y} 米</span>}
        </h1>
        <p>
          {error ||
            notice ||
            (walk
              ? "沿路线行走中"
              : (lesson?.title ??
                (atGate
                  ? "点亮地标，或打开路线选择目的地。"
                  : "回到入口可切换场景。")))}
        </p>
      </section>
      {panel && (
        <dialog
          className="pack-place-dialog"
          ref={dialog}
          aria-modal="true"
          aria-labelledby="space-title"
          onCancel={close}
        >
          <small>
            {config.name} · {label}
          </small>
          <h2 id="space-title">
            {panel === "route" ? "想去哪儿？" : "观察提示"}
          </h2>
          {panel === "route" ? (
            <>
              {world.stops.map((target) => {
                const course = lessons.find((l) => l.id === target.lesson);
                return (
                  <button
                    key={target.id}
                    disabled={target === stop}
                    onClick={() => move(target.spot)}
                  >
                    {target.label} · {target.spot.y} 米
                    {course?.locked
                      ? " · 需先修"
                      : course?.completed
                        ? " · 已完成"
                        : course
                          ? " · 有课"
                          : ""}
                  </button>
                );
              })}
              {atGate
                ? exits.map((e) => (
                    <button key={e.id} onClick={() => travel(e.id)}>
                      去{e.name}
                    </button>
                  ))
                : !!exits.length && (
                    <p>回到{world.entry.label}可以去其他场景。</p>
                  )}
            </>
          ) : (
            <>
              {lesson?.locked && (
                <p>先完成《{lesson.prerequisite}》，再来探索这一课。</p>
              )}
              <p>{hint}</p>
            </>
          )}
          <button onClick={close}>关闭</button>
        </dialog>
      )}
    </main>
  );
}
