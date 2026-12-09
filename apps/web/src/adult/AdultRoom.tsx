import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router";
import { ArrowLeft, ArrowRight, ChevronRight, Coffee } from "lucide-react";
import { paths } from "../routes";
import SceneBoundary from "../SceneBoundary";
import { chooseStory, startStory, type StoryRun } from "../stories/playback";
import { exercisesForGoal, practiceGoals, transferExercise } from "./exercises";
import {
  adultPracticeSchema,
  renderPracticeStory,
  practiceSheetRows,
  sceneRegistry,
  type AdultPractice as Exercise,
} from "@island/contracts";
import "./adult.css";

const RoomView = lazy(() => import("./RoomView"));

type Screen =
  | { kind: "gate" }
  | { kind: "loading" | "error"; goal: string | null }
  | { kind: "shelf"; goal: string | null }
  | { kind: "play"; goal: string | null; exercise: Exercise; run: StoryRun };

export default function AdultRoom() {
  const [screen, setScreen] = useState<Screen>({ kind: "gate" });
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const goals = practiceGoals(exercises);
  const loading = screen.kind === "loading";
  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    void fetch("/api/content/adult-practices", {
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
    })
      .then((response) => {
        if (!response.ok) throw Error("读取练习目录失败");
        return response.json();
      })
      .then((raw) =>
        adultPracticeSchema
          .array()
          .parse(raw)
          .map((item) => ({ ...item, story: renderPracticeStory(item) })),
      )
      .then((catalog) => {
        if (controller.signal.aborted) return;
        setExercises(catalog);
        setScreen((current) =>
          current.kind === "loading"
            ? {
                kind: "shelf",
                goal: practiceGoals(catalog).includes(current.goal ?? "")
                  ? current.goal
                  : null,
              }
            : current,
        );
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setScreen((current) =>
            current.kind === "loading"
              ? { kind: "error", goal: current.goal }
              : current,
          );
      });
    return () => controller.abort();
  }, [loading]);
  const heading = useRef<HTMLHeadingElement>(null);
  const play = screen.kind === "play" ? screen : null;
  const node = play?.run.story.nodes.find(
    (card) => card.id === play.run.path.at(-1),
  );
  const goal = screen.kind === "gate" ? null : screen.goal;
  const start = (exercise: Exercise, intention = goal) =>
    setScreen({
      kind: "play",
      goal: intention,
      exercise,
      run: startStory(exercise.story),
    });
  const theme = play?.exercise.setting ?? "sunroom";
  const sheet = node && play?.exercise.sheets?.[node.id];
  const transfer =
    play && node?.kind === "ending"
      ? transferExercise(exercises, play.exercise, goal)
      : null;

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [screen.kind, play?.exercise.id, node?.id]);

  useEffect(() => {
    // Commit before a document can be frozen in the back/forward cache.
    const lock = () =>
      flushSync(() =>
        setScreen((current) =>
          current.kind === "gate" ? current : { kind: "gate" },
        ),
      );
    const visibility = () => {
      if (document.hidden) lock();
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) lock();
    };
    window.addEventListener("pagehide", lock);
    window.addEventListener("pageshow", restore);
    window.addEventListener("blur", lock);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pagehide", lock);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("blur", lock);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  return (
    <main className="adult-room">
      <header className="adult-bar">
        <span>
          心灵家园 <span aria-hidden="true">／</span> 成人练习室
        </span>
        <Link to={paths.island} replace>
          <ArrowLeft size={16} /> 回主岛
        </Link>
      </header>
      <div className="adult-layout">
        <div
          className={`adult-picture adult-picture-${theme}`}
          aria-hidden="true"
        >
          <SceneBoundary label="窗边小景" fallback={null}>
            <Suspense fallback={null}>
              <RoomView
                theme={theme}
                flowerAtWindow={
                  !!play?.exercise.flowerMoveAt &&
                  play.run.path.includes(play.exercise.flowerMoveAt)
                }
              />
            </Suspense>
          </SceneBoundary>
        </div>
        <section className="adult-paper">
          {screen.kind === "gate" && (
            <>
              <Coffee size={28} aria-hidden="true" />
              <h1 ref={heading} tabIndex={-1}>
                留一点时间给自己
              </h1>
              <p>
                这里是为成年人准备的生活练习。从今天想练的一件事出发。在岛上换个位置，试一种做法，看看接下来会发生什么。
              </p>
              <p className="adult-note">
                选择只留在当前窗口。刷新、切换窗口或离开都会结束本次练习。
              </p>
              <button
                className="adult-primary"
                onClick={() => setScreen({ kind: "loading", goal })}
              >
                我是成年人，进入练习室 <ArrowRight size={17} />
              </button>
            </>
          )}
          {loading && <p role="status">正在读取已发布的练习…</p>}
          {screen.kind === "error" && (
            <>
              <p role="alert">暂时无法读取练习目录。</p>
              <button
                className="adult-primary"
                onClick={() => setScreen({ kind: "loading", goal })}
              >
                重新读取
              </button>
            </>
          )}
          {screen.kind === "shelf" && (
            <>
              <h1 ref={heading} tabIndex={-1}>
                今天想练什么？
              </h1>
              {!exercises.length && <p>目前还没有开放的练习。</p>}
              <div
                hidden={!exercises.length}
                className="adult-goals"
                role="group"
                aria-label="按想练的能力选择"
              >
                {[null, ...goals].map((option) => (
                  <button
                    key={option ?? "all"}
                    aria-pressed={goal === option}
                    onClick={() => setScreen({ kind: "shelf", goal: option })}
                  >
                    {option ?? "随意逛逛"}
                  </button>
                ))}
              </div>
              <div className="adult-options">
                {exercisesForGoal(exercises, goal).map((exercise) => (
                  <button key={exercise.id} onClick={() => start(exercise)}>
                    <span>
                      <small>{exercise.topic}</small>
                      <strong>{exercise.story.title}</strong>
                      <span>{exercise.story.synopsis}</span>
                    </span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </>
          )}
          {play && node && (
            <>
              <div className="adult-topic">
                <span>
                  {sceneRegistry.find((s) => s.id === node.scene)?.name}
                </span>{" "}
                · <span>{play.exercise.story.title}</span>
              </div>
              <h1 ref={heading} tabIndex={-1}>
                {node.title}
              </h1>
              <p className="adult-story">{node.text}</p>
              {node.choices.length > 0 && (
                <div className="adult-options">
                  {node.choices.map((choice, index) => (
                    <button
                      key={index}
                      onClick={() =>
                        setScreen({
                          ...play,
                          run: chooseStory(play.run, index),
                        })
                      }
                    >
                      {choice.label}
                      <ChevronRight size={17} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
              {node.kind === "ending" && (
                <>
                  {sheet && (
                    <section className="adult-bill" aria-label={sheet.title}>
                      <h3>{sheet.title}</h3>
                      <dl>
                        {practiceSheetRows(sheet).map(
                          ([label, value], index) => (
                            <div key={index}>
                              <dt>{label}</dt>
                              <dd>{value}</dd>
                            </div>
                          ),
                        )}
                      </dl>
                    </section>
                  )}
                  <button
                    className="adult-primary"
                    onClick={() => start(play.exercise)}
                  >
                    再试另一种做法 <ArrowRight size={17} />
                  </button>
                  {transfer && (
                    <button
                      className="adult-transfer"
                      onClick={() => start(transfer.next, transfer.goal)}
                    >
                      <small>换个场景练「{transfer.goal}」</small>
                      <strong>{transfer.next.story.title} →</strong>
                    </button>
                  )}
                </>
              )}
              <footer className="adult-actions">
                {play.run.path.length > 1 && (
                  <button
                    onClick={() =>
                      setScreen({
                        ...play,
                        run: { ...play.run, path: play.run.path.slice(0, -1) },
                      })
                    }
                  >
                    <ArrowLeft size={15} /> 上一步
                  </button>
                )}
                <button onClick={() => setScreen({ kind: "loading", goal })}>
                  换个练习
                </button>
              </footer>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
