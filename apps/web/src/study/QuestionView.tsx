import { useState } from "react";
import type { StudyQuestion } from "@island/contracts";

/**
 * One question, drawn, with its options to choose from. Three kinds, each
 * drawn its own way:
 *  - a sum: large, with the little story the animal tells about it;
 *  - a classic: the line in large type, to be read, and lines to choose;
 *  - a shape: drawn, whose corners a child can light up one by one as they
 *    count — a help with counting, and a little play in itself.
 *
 * Nothing here knows the answer: the options are what the server sent, in
 * the order it sent them.
 */
export default function QuestionView({
  question,
  onChoose,
  dim,
}: {
  question: StudyQuestion;
  /** Called with the option chosen. */
  onChoose: (option: string | number) => void;
  /** No longer taking a choice (answered, or being sent). */
  dim: boolean;
}) {
  if (question.kind === "arithmetic")
    return <ArithmeticView question={question} onChoose={onChoose} dim={dim} />;
  if (question.kind === "recite")
    return <ReciteView question={question} onChoose={onChoose} dim={dim} />;
  return <ShapeView question={question} onChoose={onChoose} dim={dim} />;
}

/** The options as buttons: the same for every kind of question. */
function Options({
  options,
  onChoose,
  dim,
  wide,
}: {
  options: (string | number)[];
  onChoose: (option: string | number) => void;
  dim: boolean;
  /** Lines of text rather than short figures: stacked, not in a row. */
  wide?: boolean;
}) {
  return (
    <div className={wide ? "study-options study-options-lines" : "study-options"} role="group" aria-label="选项">
      {options.map((option, i) => (
        <button
          key={i}
          type="button"
          className="study-option"
          disabled={dim}
          onClick={() => onChoose(option)}
        >
          <span className="study-option-mark" aria-hidden="true">
            {"①②③④⑤⑥"[i] ?? ""}
          </span>
          {option}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------- arithmetic ------------------------------- */

const signs = { add: "+", sub: "−", mul: "×" } as const;

function ArithmeticView({
  question,
  onChoose,
  dim,
}: {
  question: Extract<StudyQuestion, { kind: "arithmetic" }>;
  onChoose: (option: string | number) => void;
  dim: boolean;
}) {
  return (
    <>
      <p className="study-story">{question.story}</p>
      <p className="study-sum" aria-label={`${question.a} ${signs[question.op]} ${question.b} 等于多少`}>
        {question.a}
        <span className="study-sum-sign">{signs[question.op]}</span>
        {question.b}
        <span className="study-sum-sign">=</span>
        <span className="study-sum-gap">?</span>
      </p>
      {/* Dots to count by: what there was, and what came or was taken.
          Only while there are few enough to count at a glance. */}
      {question.op !== "mul" && question.a <= 12 && question.b <= 12 && (
        <CountingDots a={question.a} b={question.b} taken={question.op === "sub"} />
      )}
      {/* A multiplication as rows: as far as the nine-times table goes. */}
      {question.op === "mul" && question.a <= 9 && question.b <= 9 && (
        <CountingRows rows={question.a} each={question.b} />
      )}
      <Options options={question.options} onChoose={onChoose} dim={dim} />
    </>
  );
}

/** Dots to count by. For an addition, two groups that make the whole; for a
 *  subtraction, the whole with the ones taken away crossed out, so the
 *  picture tells the same story as the question does. */
function CountingDots({ a, b, taken }: { a: number; b: number; taken: boolean }) {
  const dot = (i: number, extra?: string) => <i key={i} className={extra} />;
  return (
    <div className="study-dots" aria-hidden="true">
      {taken ? (
        // The whole, in one group; the last `b` of them are the ones taken.
        <span className="study-dots-group">
          {Array.from({ length: a }, (_, i) => dot(i, i >= a - b ? "is-taken" : undefined))}
        </span>
      ) : (
        <>
          <span className="study-dots-group">
            {Array.from({ length: a }, (_, i) => dot(i))}
          </span>
          <span className="study-dots-group study-dots-added">
            {Array.from({ length: b }, (_, i) => dot(i))}
          </span>
        </>
      )}
    </div>
  );
}

/** A multiplication as rows of dots: `rows` rows of `each`. */
function CountingRows({ rows, each }: { rows: number; each: number }) {
  return (
    <div className="study-rows" aria-hidden="true">
      {Array.from({ length: rows }, (_, r) => (
        <span key={r} className="study-dots-group">
          {Array.from({ length: each }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      ))}
    </div>
  );
}

/* --------------------------------- recite --------------------------------- */

function ReciteView({
  question,
  onChoose,
  dim,
}: {
  question: Extract<StudyQuestion, { kind: "recite" }>;
  onChoose: (option: string | number) => void;
  dim: boolean;
}) {
  const next = question.mode === "next";
  return (
    <>
      <p className="study-lead">{next ? "接下一句" : "找一找，哪句写在书里"}</p>
      <p className="study-classic">{question.given}</p>
      <Options options={question.options} onChoose={onChoose} dim={dim} wide />
    </>
  );
}

/* ---------------------------------- shape ---------------------------------- */

/** The drawing as a picture on a 0–100 grid, y downwards as on screen. */
function figurePoints(figure: Extract<StudyQuestion, { kind: "shape" }>["figure"]) {
  return figure.type === "circle" ? [] : figure.points;
}

function ShapeView({
  question,
  onChoose,
  dim,
}: {
  question: Extract<StudyQuestion, { kind: "shape" }>;
  onChoose: (option: string | number) => void;
  dim: boolean;
}) {
  // Corners the child has touched, to count them: play, and a help.
  const [lit, setLit] = useState<number[]>([]);
  const figure = question.figure;
  const points = figurePoints(figure);
  const path = points.map((p) => `${p.x},${p.y}`).join(" ");
  const toggle = (i: number) =>
    setLit((now) => (now.includes(i) ? now.filter((x) => x !== i) : [...now, i]));
  return (
    <>
      <p className="study-story">{question.prompt}</p>
      <svg
        className="study-figure"
        viewBox="0 0 100 100"
        role="img"
        aria-label={figure.type === "circle" ? "一个圆" : "一个图形"}
      >
        {figure.type === "circle" ? (
          <circle
            cx={figure.center?.x ?? 50}
            cy={figure.center?.y ?? 50}
            r={figure.radius ?? 30}
          />
        ) : (
          <>
            <polygon points={path} />
            {/* Corners are drawn over the outline, and can be touched. */}
            {points.map((p, i) => (
              <circle
                key={i}
                className={lit.includes(i) ? "study-corner is-lit" : "study-corner"}
                cx={p.x}
                cy={p.y}
                r={3.4}
                onClick={() => toggle(i)}
              />
            ))}
          </>
        )}
      </svg>
      {figure.type !== "circle" && (
        <p className="study-hint">
          {lit.length === 0
            ? "可以点一点每个角，数一个亮一个。"
            : lit.length === 1
              ? "已经点亮了 1 个角。"
              : `已经点亮了 ${lit.length} 个角。`}
        </p>
      )}
      <Options options={question.options} onChoose={onChoose} dim={dim} />
    </>
  );
}

/** A short heading for a question, by what sort it is. */
export function studyHeading(question: StudyQuestion): string {
  if (question.kind === "arithmetic") return "算一算";
  if (question.kind === "recite")
    return question.source === "qianziwen" ? "千字文" : "读一读";
  return "认图形";
}
