import { Suspense, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { LearningResponse, LearningSession } from "@island/contracts";
import { api, RequestError } from "../api";
import { useLearner } from "./LearningLayout";
import { activityOf, modelBefore, type LessonViewStep } from "./activities";
import { learningTravel, returnUrl } from "./travel";
export default function LearningPlayer() {
  const { sessionId } = useParams(),
    user = useLearner(),
    navigate = useNavigate();
  const [session, setSession] = useState<LearningSession | null>(null),
    [error, setError] = useState("");
  const load = () => {
    setError("");
    setSession(null);
    void api<LearningSession>(`/learning/sessions/${sessionId}`)
      .then(setSession)
      .catch((e) => setError(e.message));
  };
  useEffect(load, [sessionId, user.id]);
  const exit = () => {
    if (session) {
      learningTravel.pending = session.returnContext;
      void navigate(returnUrl(session.returnContext));
    }
  };
  if (!session)
    return (
      <section className="learn-empty">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button onClick={load}>重新读取</button>
            <Link to="/learn">返回学习主页</Link>
          </>
        ) : (
          <p role="status">正在恢复学习进度…</p>
        )}
      </section>
    );
  const step = session.lesson.steps[session.completedSteps.length];
  /** What the learner made, on the page after the lesson: the work that
   *  stands on its own first, then a card for each of the other activities. */
  const kept = (place: "featured" | "card") =>
    session!.lesson.steps.flatMap((s) => {
      const activity = activityOf(s);
      if (activity.show?.place !== place) return [];
      const answer = activity.response.safeParse(session!.responses[s.id]);
      return answer.success
        ? [<activity.show.View key={s.id} step={s} response={answer.data} />]
        : [];
    });
  return (
    <div className="learn-content learn-player">
      <nav className="learn-breadcrumb">
        <Link to="/learn">← 学习主页</Link>
        <span>
          {session.lesson.title} · 第 {session.version} 版
        </span>
      </nav>
      <ol className="learn-steps">
        {session.lesson.steps.map((s, i) => (
          <li
            key={s.id}
            aria-current={s.id === step?.id ? "step" : undefined}
            className={session.completedSteps.includes(s.id) ? "done" : ""}
          >
            <span>{session.completedSteps.includes(s.id) ? "✓" : i + 1}</span>
            {s.title}
          </li>
        ))}
      </ol>
      {session.status === "completed" ? (
        <section className="learn-complete">
          <span className="learn-badge">✧ {session.badge}</span>
          <h1>又多了一个小小发现</h1>
          {kept("featured")}
          {kept("card")}
          <p>
            作品与进度已保存到云端。探索完成不代表已经掌握全部知识，可以和家长一起聊聊你的发现。
          </p>
          <button className="learn-primary" onClick={exit}>
            带着发现，返回小岛 →
          </button>
          <Link to="/learn">继续挑选活动</Link>
        </section>
      ) : (
        step && (
          <Activity
            key={`${session.id}:${step.id}`}
            session={session}
            step={step}
            userId={user.id}
            onSaved={setSession}
            onReload={load}
            onExit={exit}
          />
        )
      )}
    </div>
  );
}
/** One step of a lesson, from its first look to its finish. What is common
 *  to every activity lives here: the answer kept in this browser and in the
 *  cloud, saving, a conflict between the two, leaving. What is special to a
 *  kind of activity is in `activities.tsx`, and reached through `activity`. */
function Activity({
  session,
  step,
  userId,
  onSaved,
  onReload,
  onExit,
}: {
  session: LearningSession;
  step: LessonViewStep;
  userId: string;
  onSaved: (s: LearningSession) => void;
  onReload: () => void;
  onExit: () => void;
}) {
  const activity = activityOf(step);
  const key = `island-learning-draft:${userId}:${session.id}:${step.id}`;
  const before = modelBefore(
    session.lesson.steps,
    session.responses,
    session.lesson.steps.findIndex((s) => s.id === step.id),
  );
  const fallback: LearningResponse = activity.start(step, {
    lessonId: session.lessonId,
    before,
  });
  const [initial] = useState(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(key) ?? "null");
      if (
        draft &&
        Number.isInteger(draft.revision) &&
        (activity.restores
          ? activity.restores(step, draft.response)
          : activity.response.safeParse(draft.response).success)
      )
        return {
          response: draft.response as LearningResponse,
          revision: draft.revision as number,
        };
    } catch {
      /* Server checkpoint remains available. */
    }
    return {
      response: session.responses[step.id] ?? fallback,
      revision: session.revision,
    };
  });
  const [response, setResponse] = useState<LearningResponse>(initial.response);
  const [needsReview, setNeedsReview] = useState(
    initial.revision !== session.revision,
  );
  const [busy, setBusy] = useState(false),
    lock = useRef(false),
    [error, setError] = useState(""),
    [conflict, setConflict] = useState(false),
    [notice, setNotice] = useState("");
  /** An answer as one string, with whatever the activity's reading puts in
   *  order, so two copies of it can be told apart. */
  const serialize = (value: LearningResponse | undefined) => {
    const parsed = activity.response.safeParse(value);
    return JSON.stringify(parsed.success ? parsed.data : value);
  };
  const dirty = serialize(response) !== serialize(session.responses[step.id]);
  useEffect(() => {
    try {
      if (dirty)
        localStorage.setItem(
          key,
          JSON.stringify({
            revision: needsReview ? initial.revision : session.revision,
            response,
          }),
        );
      else localStorage.removeItem(key);
    } catch {
      setNotice("此浏览器无法保留本地草稿，请及时保存进度。");
    }
  }, [key, response, dirty, needsReview, session.revision, initial.revision]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function save(complete: boolean, exit = false) {
    if (lock.current || needsReview) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setConflict(false);
    setNotice("");
    try {
      const result = await api<LearningSession>(
        `/learning/sessions/${session.id}/steps/${step.id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            revision: session.revision,
            response,
            complete,
          }),
        },
      );
      try {
        localStorage.removeItem(key);
      } catch {
        /* Cloud checkpoint succeeded. */
      }
      onSaved(result);
      setNotice("进度已保存到云端。");
      if (exit) onExit();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败，本地草稿会保留。");
      setConflict(e instanceof RequestError && e.status === 409);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const Work = activity.Work;
  return (
    <section className="learn-activity">
      <span className="learn-eyebrow">慢慢来，随时都可以休息</span>
      <h1>{step.title}</h1>
      {needsReview && (
        <div className="learn-error" role="alert">
          <p>
            云端有更新的进度。这台设备还保留着一份草稿，请选择要继续的内容。
          </p>
          <button onClick={() => setNeedsReview(false)}>
            继续使用本机草稿
          </button>
          <button
            onClick={() => {
              setResponse(session.responses[step.id] ?? fallback);
              setNeedsReview(false);
            }}
          >
            使用云端记录
          </button>
        </div>
      )}
      <p className="learn-instruction">{step.text}</p>
      <Suspense fallback={<p role="status">正在准备实验…</p>}>
        <Work
          step={step}
          response={response}
          disabled={busy || needsReview}
          lessonId={session.lessonId}
          onChange={setResponse}
        />
      </Suspense>
      {error && (
        <div className="learn-error" role="alert">
          {error}
          {conflict && (
            <button onClick={onReload}>保留草稿，重新读取进度</button>
          )}
        </div>
      )}
      <p className="learn-muted" role="status">
        {notice ||
          (dirty
            ? "当前修改保留在此浏览器；点击保存后可跨设备继续。"
            : "当前进度已保存到云端。")}
      </p>
      <footer className="learn-actions">
        <button
          disabled={busy || needsReview}
          className="learn-primary"
          onClick={() => void save(true)}
        >
          {busy ? "正在保存…" : activity.finish}
        </button>
        <button disabled={busy || needsReview} onClick={() => void save(false)}>
          保存进度
        </button>
        <button
          disabled={busy || needsReview}
          onClick={() => void save(false, true)}
        >
          保存并回到小岛
        </button>
      </footer>
    </section>
  );
}
