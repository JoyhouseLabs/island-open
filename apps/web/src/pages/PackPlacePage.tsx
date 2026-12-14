import { lazy, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { BookOpen, Signpost, MessageCircle } from "lucide-react";
import type { LearningSession, PackPlace } from "@island/contracts";
import { api, RequestError } from "../api";
import { useHomeSession } from "../HomeSession";
import { useSceneActivities, type SceneActivity } from "../navigation/store";
import { useInputLayer } from "../navigation/inputLayers";
import { packPlacePath, paths } from "../routes";
import PlacePage from "./PlacePage";
import "./pack-place.css";

const SpaceRoom = lazy(() => import("../pack-space/SpaceRoom"));

export default function PackPlacePage() {
  const { releaseId = "", placeId = "" } = useParams();
  const { world } = useHomeSession();
  return (
    <Destination
      key={[world.user?.id, releaseId, placeId].join("/")}
      releaseId={releaseId}
      placeId={placeId}
    />
  );
}

function Destination({
  releaseId,
  placeId,
}: {
  releaseId: string;
  placeId: string;
}) {
  const navigate = useNavigate();
  const [place, setPlace] = useState<PackPlace>();
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true,
      pending = false;
    async function check() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const data = await api<PackPlace>(
          "/learning/packs/" +
            encodeURIComponent(releaseId) +
            "/places/" +
            encodeURIComponent(placeId) +
            "?surfaces=1",
        );
        // Keep the canvas, player and geometry stable during access checks.
        if (live)
          setPlace((old) => (old ? { ...old, lessons: data.lessons } : data));
      } catch (e) {
        if (!live) return;
        if (
          e instanceof RequestError &&
          [400, 401, 403, 404].includes(e.status)
        ) {
          void navigate(paths.island, {
            replace: true,
            state: { packUnavailable: true },
          });
        } else
          setError(
            e instanceof RequestError
              ? e.message
              : "暂时无法连接，请稍后重试。",
          );
      } finally {
        pending = false;
      }
    }
    void check();
    const timer = setInterval(check, 15000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, [releaseId, placeId, navigate]);
  if (!place)
    return (
      <main className="scene-loading" role="status">
        {error || "正在打开地图…"}
        <button onClick={() => navigate(paths.island)}>返回主岛</button>
      </main>
    );
  return <Room place={place} />;
}

type Panel = "lessons" | "exits" | "guide";
function Room({ place }: { place: PackPlace }) {
  const { releaseId, config, lessons, exits } = place;
  const { world } = useHomeSession();
  const navigate = useNavigate();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const close = () => {
    setPanel(null);
    setError("");
  };
  useInputLayer("card", !!panel, dialog, close);
  useEffect(() => {
    const element = dialog.current;
    if (!element || !panel) return;
    element.showModal();
    return () => element.close();
  }, [panel]);
  const lesson = lessons.find((l) => !l.completed && !l.locked) ?? lessons[0];
  const hint =
    lesson?.hint || config.tagline || "环顾四周，看看这里有什么特别之处。";
  async function start(id: string, anchorId?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    const request = new AbortController();
    controller.current = request;
    try {
      const s = await api<LearningSession>(
        "/learning/lessons/" + id + "/start",
        {
          method: "POST",
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(12000)]),
          body: JSON.stringify({
            returnContext: {
              worldId: world.record?.id ?? null,
              scene: "island",
            },
            packOrigin: { releaseId, placeId: config.id, anchorId },
          }),
        },
      );
      if (!request.signal.aborted) void navigate("/learn/sessions/" + s.id);
    } catch (e) {
      if (request.signal.aborted) return;
      setBusy(false);
      setError(e instanceof Error ? e.message : "课程暂时无法开始。");
      if (!config.space) setPanel("lessons");
    }
  }
  const travel = (id: string) =>
    navigate(packPlacePath(releaseId, id, world.record?.id));
  const activities: SceneActivity[] = [];
  if (lesson)
    activities.push({
      id: "pack-lessons",
      icon: BookOpen,
      label:
        lessons.length > 1
          ? "选课"
          : lesson.locked
            ? "先修课"
            : lesson.completed
              ? "看成果"
              : "学一学",
      hint: lessons.length === 1 ? lesson.title : undefined,
      disabled: busy,
      run: () =>
        lessons.length === 1 && !lesson.locked
          ? void start(lesson.id)
          : setPanel("lessons"),
    });
  const exit = exits[0];
  if (exit)
    activities.push({
      id: "pack-exits",
      icon: Signpost,
      label:
        exits.length === 1 && exit.name.length <= 4
          ? "去" + exit.name
          : "去别处",
      run: () =>
        exits.length === 1 ? void travel(exit.id) : setPanel("exits"),
    });
  activities.push({
    id: "pack-guide",
    icon: MessageCircle,
    label: "小提示",
    run: () => setPanel("guide"),
  });
  if (config.space)
    return (
      <SpaceRoom
        place={place}
        busy={busy}
        error={error}
        start={start}
        travel={travel}
      />
    );
  return (
    <>
      <FlatActivities activities={activities} />
      <PlacePage pack={place} hint={hint.slice(0, 80)} />
      {panel && (
        <dialog
          ref={dialog}
          className="pack-place-dialog"
          aria-labelledby="pack-panel-title"
          aria-modal="true"
          onCancel={close}
        >
          <small>
            {place.title} · {config.name}
          </small>
          <h2 id="pack-panel-title">
            {
              { guide: "观察提示", lessons: "这里的课程", exits: "想去哪儿？" }[
                panel
              ]
            }
          </h2>
          {error && <p role="alert">{error}</p>}
          {panel === "guide" && <p>{hint}</p>}
          {panel === "exits" &&
            exits.map((e) => (
              <button key={e.id} onClick={() => travel(e.id)}>
                去{e.name}
              </button>
            ))}
          {panel === "lessons" &&
            lessons.map((l) => (
              <div key={l.id}>
                <button
                  disabled={busy || l.locked}
                  onClick={() => void start(l.id)}
                >
                  {l.title}
                  {l.completed ? " · 已完成" : ""}
                </button>
                {l.locked && (
                  <p>先完成《{l.prerequisite}》，再来探索这一课。</p>
                )}
                {l.hint && <p>{l.hint}</p>}
              </div>
            ))}
          <button onClick={close}>关闭</button>
        </dialog>
      )}
    </>
  );
}

function FlatActivities({ activities }: { activities: SceneActivity[] }) {
  useSceneActivities(activities);
  return null;
}
