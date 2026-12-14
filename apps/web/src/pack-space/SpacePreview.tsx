import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  BookOpen,
  Compass,
  Footprints,
  Glasses,
  Home,
  Layers,
  Leaf,
  LocateFixed,
  MapPin,
  RotateCcw,
} from "lucide-react";
import type { PackPreview } from "@island/contracts";
import { compilePackSpace, type PackSpot } from "@island/world-core";
import Grove, { type Walk } from "./Grove";
import "./space.css";

const directions: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};
type PreviewProps = {
  pack: PackPreview;
  renderLesson: (index: number, onReturn: () => void) => ReactNode;
};
export default function SpacePreview(props: PreviewProps) {
  const { pack } = props;
  const [sceneId, setSceneId] = useState(pack.manifest.map!.entry);
  return (
    <PreviewScene key={sceneId} {...props} sceneId={sceneId} go={setSceneId} />
  );
}
function PreviewScene({
  sceneId,
  go,
  pack,
  renderLesson,
}: PreviewProps & { sceneId: string; go: (id: string) => void }) {
  const scene = pack.scenes.find((s) => s.id === sceneId)!;
  const exits = pack.manifest.map!.scenes.find((n) => n.id === sceneId)!.exits;
  const world = useMemo(
    () => compilePackSpace(scene.space!, scene.ground.size),
    [scene],
  );
  const [spot, setSpot] = useState(world.entry.spot);
  const [walk, setWalk] = useState<Walk>();
  const [lessonAt, setLessonAt] = useState<string>();
  const [home, setHome] = useState(false);
  const [message, setMessage] = useState("");
  const [reset, setReset] = useState(0);
  const stop = walk ? undefined : world.stopAt(spot);
  const lesson = pack.lessons.find((l) => l.id === stop?.lesson);
  const hint = pack.manifest.hints?.find((h) => h.lesson === lesson?.id);
  const target = walk && world.stopAt(walk.to);
  const destinations = [
    world.entry,
    ...world.stops.filter((s) => s !== world.entry),
  ];
  const place =
    stop?.label ?? (spot.surface === "ground" ? "草地" : spot.surface);
  function move(to?: PackSpot) {
    if (walk) return;
    const path = to && world.route(spot, to);
    if (!path || !to) {
      setMessage("这里没有可走的路，请换个落脚点。");
      return;
    }
    setMessage("");
    if (to === spot) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      setSpot(to);
    else setWalk({ to, path });
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (home || lessonAt || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Escape") {
        setWalk(undefined);
        return;
      }
      const direction = directions[e.key];
      if (!direction) return;
      e.preventDefault();
      move(world.step(spot, ...direction));
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (lessonAt) {
    const source = world.restore(lessonAt);
    return renderLesson(
      pack.lessons.findIndex((l) => l.id === source.lesson),
      () => {
        setSpot(source.spot);
        setLessonAt(undefined);
      },
    );
  }
  function exit() {
    setWalk(undefined);
    setMessage("");
    setSpot(world.entry.spot);
    setHome(true);
  }
  if (home)
    return (
      <div className="space-demo space-end">
        <Home size={34} />
        <h1>已回到主岛入口</h1>
        <p>这是本机模拟，未连接游戏存档。</p>
        <button className="space-primary" onClick={() => setHome(false)}>
          <RotateCcw size={17} /> 重新进入
        </button>
      </div>
    );
  return (
    <div className="space-demo">
      <header>
        <strong>
          <Leaf size={21} />
          心灵家园
        </strong>
        <span>本机试玩</span>
        {stop === world.entry &&
          exits
            .filter((key) => key !== "island")
            .map((key) => (
              <button key={key} onClick={() => go(key)}>
                去{pack.scenes.find((s) => s.id === key)?.name}
              </button>
            ))}
        <button onClick={exit}>
          <Home size={16} />
          模拟回主岛
        </button>
      </header>
      <main>
        <section className="space-stage" aria-label="三维场景">
          <Grove
            world={world}
            scene={scene}
            spot={spot}
            walk={walk}
            reset={reset}
            move={move}
            arrive={(to) => {
              setSpot(to);
              setWalk(undefined);
            }}
          />
          <div className="space-location" role="status">
            <MapPin size={17} />
            {walk ? "前往" + (target?.label ?? "选中位置") : place}
            {!walk && <span>高度 {spot.y} 米</span>}
          </div>
          <button
            className="space-camera"
            aria-label="复位镜头"
            title="复位镜头"
            onClick={() => setReset((r) => r + 1)}
          >
            <LocateFixed size={19} />
          </button>
          <div className="space-tip">
            {message || "点地面或按方向键行走 · 拖动旋转 · 双指缩放"}
          </div>
        </section>
        <aside>
          <small>
            <Compass size={15} />
            {scene.name}　/　v{pack.manifest.version}
          </small>
          <h1>{pack.manifest.title}</h1>
          <p>{scene.tagline}</p>
          <nav aria-label="步行目的地">
            {destinations.map((s, i) => (
              <button
                key={s.id}
                disabled={!!walk}
                aria-current={s === stop ? "location" : undefined}
                data-target={s === target || undefined}
                onClick={() => move(s.spot)}
              >
                <b>{s === world.entry ? <Home size={15} /> : i}</b>
                {s.label}
                <span>
                  <Layers size={13} />
                  {s.spot.y} 米
                </span>
                {s === target ? (
                  <Footprints size={15} />
                ) : s === stop ? (
                  <MapPin size={15} />
                ) : (
                  <ArrowRight size={15} />
                )}
              </button>
            ))}
          </nav>
          <div className="space-guide" aria-live="polite">
            <small>
              <Glasses size={18} />
              小墨书童 · 模拟提示
            </small>
            <p>
              {walk
                ? "正在路上，到达后再开始活动。"
                : (hint?.fallback ??
                  (lesson
                    ? lesson.description
                    : "选一个地点，我陪你走过去。看看脚下的高度有什么变化。"))}
            </p>
          </div>
          {walk ? (
            <button
              className="space-primary"
              onClick={() => setWalk(undefined)}
            >
              取消行走
            </button>
          ) : lesson && stop ? (
            <button
              className="space-primary"
              onClick={() => setLessonAt(stop.id)}
            >
              <BookOpen size={17} />
              {lesson.title}
            </button>
          ) : (
            <button
              className="space-primary"
              onClick={() => move(world.stops.find((s) => s.lesson)!.spot)}
            >
              <Footprints size={17} />
              去第一站
            </button>
          )}
        </aside>
      </main>
    </div>
  );
}
