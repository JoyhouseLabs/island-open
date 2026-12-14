import { Suspense, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Leaf,
  RotateCcw,
} from "lucide-react";
import type { LearningResponse, PackPreview } from "@island/contracts";
import { activityOf, modelBefore } from "./learning/activities";
import "./learning/learning.css";
import "./pack-preview.css";

export default function Preview({
  pack,
  initial = 0,
  consolePreview = false,
  onReturn,
}: {
  pack: PackPreview;
  initial?: number;
  consolePreview?: boolean;
  onReturn?: () => void;
}) {
  const { manifest, lessons, scenes } = pack;
  const [course, setCourse] = useState(initial);
  const [index, setIndex] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [offline, setOffline] = useState(false);
  const [answers, setAnswers] = useState<Record<string, LearningResponse>>({});
  const lesson = lessons[course]!;
  const step = lesson.steps[index];
  const hint = manifest.hints?.find((h) => h.lesson === lesson.id);
  const activity = step ? activityOf(step) : undefined;
  const Work = activity?.Work;
  const completed = index === lesson.steps.length;
  function restart(next: number) {
    setCourse(next);
    setAnswers({});
    setIndex(0);
    setAttempt((a) => a + 1);
  }
  return (
    <div className="learn-root pack-preview">
      <header>
        <strong>
          <Leaf size={21} /> 心灵家园
        </strong>
        <span>{consolePreview ? "发布前试玩" : "本机试玩"}</span>
        {onReturn ? (
          <button className="return-space" onClick={onReturn}>
            返回原位
          </button>
        ) : (
          <small>不判分，不保存进度</small>
        )}
      </header>
      <main>
        <aside>
          <small>
            {manifest.author} · v{manifest.version}
          </small>
          {!onReturn && lessons.length > 1 ? (
            <select
              aria-label="选择课程"
              value={course}
              onChange={(e) => restart(Number(e.target.value))}
            >
              {lessons.map((l, i) => (
                <option key={l.id} value={i}>
                  {l.title}
                </option>
              ))}
            </select>
          ) : (
            <h2>{lesson.title}</h2>
          )}
          <p>{lesson.description}</p>
          {manifest.map && (
            <p>
              场景 ·{" "}
              {scenes
                .filter((_, i) =>
                  manifest.map!.scenes[i]!.lessons.includes(lesson.id),
                )
                .map((s) => s.name)
                .join("、")}
            </p>
          )}
          <nav aria-label="课程步骤">
            {lesson.steps.map((s, i) => (
              <button
                key={s.id}
                aria-current={i === index ? "step" : undefined}
                onClick={() => setIndex(i)}
              >
                <span>{i + 1}</span>
                {s.title}
              </button>
            ))}
          </nav>
          {hint && (
            <div className="guide">
              {hint.optionalAI && (
                <select
                  aria-label="模拟引导状态"
                  value={offline ? "down" : "off"}
                  onChange={(e) => setOffline(e.target.value === "down")}
                >
                  <option value="off">未启用模型</option>
                  <option value="down">模拟服务中断</option>
                </select>
              )}
              <p>
                {offline && hint.optionalAI && "暂时连不上，试试老师的提示。"}
                {hint.fallback}
              </p>
            </div>
          )}
        </aside>
        <section className="learn-activity">
          {step && Work && activity ? (
            <>
              <span className="learn-eyebrow">
                <BookOpen size={16} /> 第 {index + 1} / {lesson.steps.length} 步
              </span>
              <h1>{step.title}</h1>
              <p className="learn-instruction">{step.text}</p>
              <Suspense fallback={<p role="status">正在准备实验…</p>}>
                <Work
                  key={attempt + ":" + step.id}
                  step={step}
                  lessonId={lesson.id}
                  disabled={false}
                  response={
                    (Object.hasOwn(answers, step.id)
                      ? answers[step.id]
                      : undefined) ??
                    activity.start(step, {
                      lessonId: lesson.id,
                      before: modelBefore(lesson.steps, answers, index),
                    })
                  }
                  onChange={(value) =>
                    setAnswers((prev) => ({ ...prev, [step.id]: value }))
                  }
                />
              </Suspense>
            </>
          ) : (
            <>
              <h1>试玩结束</h1>
              <p>
                你已浏览到《{lesson.title}
                》的最后一步。可以回看或重新试玩。
              </p>
            </>
          )}
          <div className="learn-actions">
            {index > 0 && (
              <button onClick={() => setIndex(index - 1)}>
                <ChevronLeft size={16} />
                上一步
              </button>
            )}
            {!completed ? (
              <button
                className="learn-primary"
                onClick={() => setIndex(index + 1)}
              >
                {index + 1 === lesson.steps.length ? "结束试玩" : "下一步"}
                <ChevronRight size={16} />
              </button>
            ) : onReturn ? (
              <button className="learn-primary" onClick={onReturn}>
                回到场景
              </button>
            ) : (
              <button className="learn-primary" onClick={() => restart(course)}>
                <RotateCcw size={16} />
                再试一次
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
