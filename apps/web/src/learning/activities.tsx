import {balanceLab} from "./BalanceLab";
import { lazy, useState, type ComponentType, type ReactNode } from "react";
import {
  catWorkSchema,
  geometryWorkSchema,
  initialGeometry,
  modelWorkSchema,
  optionAnswerSchema,
  readingAnswerSchema,
  solidFacts,
  type CatWork,
  type GeometryWork,
  type LessonView,
  type LessonStepKind,
  type LearningResponse,
  type ModelWork,
  type ReadingDemo,
} from "@island/contracts";
import CatPicture, { initialCat } from "./CatPicture";
import { legacyReadingDemo } from "./legacy";

// What a learner does for each kind of lesson activity. A lesson says which
// kind a step is; this table says what that kind reads, starts from, shows
// and keeps of the learner's work. A kind the lesson schema knows and this
// table does not will not compile, at `activities` and at `activityOf`.
const GeometryLab = lazy(() => import("./GeometryLab"));
const ModelLab = lazy(() => import("./ModelLab"));

/** A step as a learner sees it: a choice step arrives without its answer. */
export type LessonViewStep = LessonView["steps"][number];
type StepOf<K extends LessonStepKind> = Extract<LessonViewStep, { kind: K }>;

/** Reads a learner's answer: the shared schema type, spelled out so the
 *  client needs no schema library of its own. */
type Reads<T> = {
  safeParse(value: unknown):
    | { success: true; data: T }
    | { success: false; data?: undefined };
};

/** What an activity may need to know about the lesson around its step. */
type Context = {
  lessonId: string;
  /** The model left by an earlier model-lab step, for one that goes on from it. */
  before: ModelWork | undefined;
};

export type Activity<S extends LessonViewStep, R extends LearningResponse> = {
  /** The words on the button that finishes the activity. */
  finish: string;
  /** Reads a learner's answer of this kind. */
  response: Reads<R>;
  /** The answer the activity starts from. */
  start(step: S, context: Context): R;
  /** Whether an answer kept in this browser may be picked up again; the
   *  answer's shape unless a kind says otherwise. */
  restores?(step: S, answer: unknown): boolean;
  /** What the learner works with, below the instruction. */
  Work: ComponentType<{
    step: S;
    response: R;
    disabled: boolean;
    lessonId: string;
    onChange: (next: R) => void;
  }>;
  /** The learner's work on the page after the lesson, if it is worth showing:
   *  `featured` on its own above everything, `card` in the list under its title. */
  show: {
    place: "featured" | "card";
    View: ComponentType<{ step: S; response: R }>;
  } | null;
};
/** An activity as the player uses it: one step, one answer, whatever the kind. */
export type AnyActivity = Activity<LessonViewStep, LearningResponse>;

/* Reading: the text, and optionally one of the built-in pictures. */

/** The pictures a reading step can show. A lesson names one by its id, and
 *  never says how it is drawn. To add one: a component here, and its id in
 *  `readingDemos` in the lesson schema. */
const readingPictures: Record<
  ReadingDemo,
  ComponentType<{ separated: boolean; children?: ReactNode }>
> = {
  "cat-parts": CatParts,
};
function CatParts({
  separated,
  children,
}: {
  separated: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      <CatPicture separated={separated} />
      {children}
      <p className="learn-muted">3 个圆 · 2 个三角形 · 3 个椭圆</p>
    </>
  );
}
function ReadingWork({
  step,
  lessonId,
}: {
  step: StepOf<"reading">;
  lessonId: string;
}) {
  const [separated, setSeparated] = useState(false);
  const picture = step.demo ?? legacyReadingDemo(lessonId);
  const Picture = picture ? readingPictures[picture] : undefined;
  if (!Picture) return null;
  return (
    <Picture separated={separated}>
      <button onClick={() => setSeparated((s) => !s)}>
        {separated ? "组合起来" : "拆开看看"}
      </button>
    </Picture>
  );
}

/* Choice: one of the options. */

function ChoiceWork({
  step,
  response,
  disabled,
  onChange,
}: {
  step: StepOf<"choice">;
  response: number;
  disabled: boolean;
  onChange: (next: number) => void;
}) {
  return (
    <fieldset disabled={disabled} className="learn-choices">
      <legend>选择你的答案</legend>
      {step.options.map((option, i) => (
        <label key={i}>
          <input
            type="radio"
            name="answer"
            checked={response === i}
            onChange={() => onChange(i)}
          />
          {option}
        </label>
      ))}
    </fieldset>
  );
}

/* Cat shapes: head width, a colour, and a finding. */

const catColours = [
  ["#e7a35b", "暖橙色"],
  ["#97b7a3", "草绿色"],
  ["#91b7d5", "天空蓝"],
  ["#c4a3cc", "丁香紫"],
] as const;
function CatShapesWork({
  response,
  disabled,
  onChange,
}: {
  step: StepOf<"cat-shapes">;
  response: CatWork;
  disabled: boolean;
  onChange: (next: CatWork) => void;
}) {
  return (
    <div className="learn-workspace">
      <CatPicture work={response} />
      <fieldset disabled={disabled}>
        <legend>我的小猫设计</legend>
        <label>
          头的宽度{" "}
          <input
            aria-label="头的宽度"
            type="range"
            min="0.7"
            max={1.4}
            step="0.05"
            value={response.headWidth}
            onChange={(e) =>
              onChange({ ...response, headWidth: Number(e.target.value) })
            }
          />
        </label>
        <div className="learn-colors">
          {catColours.map(([color, name]) => (
            <button
              type="button"
              key={color}
              style={{ background: color }}
              aria-label={name}
              aria-pressed={response.color === color}
              onClick={() => onChange({ ...response, color })}
            />
          ))}
        </div>
        <label htmlFor="learning-reflection">
          我的发现（可以请家长代写）
        </label>
        <textarea
          id="learning-reflection"
          maxLength={500}
          rows={4}
          value={response.note}
          placeholder="我把小猫的头变宽了，发现……"
          onChange={(e) => onChange({ ...response, note: e.target.value })}
        />
      </fieldset>
    </div>
  );
}

/* The labs: three-dimensional geometry, and a model that learns. */

function GeometryLabWork({
  step,
  response,
  disabled,
  onChange,
}: {
  step: StepOf<"geometry-lab">;
  response: GeometryWork;
  disabled: boolean;
  onChange: (next: GeometryWork) => void;
}) {
  return (
    <GeometryLab
      work={response}
      task={step.geometry}
      disabled={disabled}
      onChange={onChange}
    />
  );
}
function ModelLabWork({
  step,
  response,
  disabled,
  onChange,
}: {
  step: StepOf<"model-lab">;
  response: ModelWork;
  disabled: boolean;
  onChange: (next: ModelWork) => void;
}) {
  return (
    <ModelLab
      work={response}
      task={step.model}
      disabled={disabled}
      onChange={onChange}
    />
  );
}

const reading = {
  finish: "完成这项活动 →",
  response: readingAnswerSchema,
  start: () => true,
  Work: ReadingWork,
  show: null,
} satisfies Activity<StepOf<"reading">, true>;

const choice = {
  finish: "完成这项活动 →",
  response: optionAnswerSchema,
  start: () => 0,
  // A choice kept earlier is only good while that option is still on offer.
  restores: (step, answer) => {
    const read = optionAnswerSchema.safeParse(answer);
    return read.success && read.data < step.options.length;
  },
  Work: ChoiceWork,
  show: null,
} satisfies Activity<StepOf<"choice">, number>;

const catShapes = {
  finish: "完成创作",
  response: catWorkSchema,
  start: () => initialCat,
  Work: CatShapesWork,
  show: {
    place: "featured",
    View: ({ response }) => (
      <>
        <CatPicture work={response} />
        <blockquote>{response.note}</blockquote>
      </>
    ),
  },
} satisfies Activity<StepOf<"cat-shapes">, CatWork>;

const geometryLab = {
  finish: "完成这项活动 →",
  response: geometryWorkSchema,
  start: () => initialGeometry(),
  Work: GeometryLabWork,
  show: {
    place: "card",
    View: ({ step, response }) => (
      <article className="learn-card">
        <h2>{step.title}</h2>
        <p>
          {solidFacts[response.solid].name} · 高 {response.height} · 底面大小{" "}
          {response.size}
        </p>
        <blockquote>{response.note}</blockquote>
      </article>
    ),
  },
} satisfies Activity<StepOf<"geometry-lab">, GeometryWork>;

const modelLab = {
  finish: "完成这项活动 →",
  response: modelWorkSchema,
  start: (step, { before }) => ({
    type: "model",
    weight: step.model.mode === "adapt" ? (before?.weight ?? 2) : 1,
    note: "",
  }),
  Work: ModelLabWork,
  show: {
    place: "card",
    View: ({ step, response }) => (
      <article className="learn-card">
        <h2>{step.title}</h2>
        <p>模型参数 k = {response.weight.toFixed(3)}</p>
        <blockquote>{response.note}</blockquote>
      </article>
    ),
  },
} satisfies Activity<StepOf<"model-lab">, ModelWork>;

/** One activity per kind of step. The type makes a kind without an activity
 *  a compile error: add a kind to the lesson schema, and this table will not
 *  build until it has an entry. */
export const activities = {
  reading,
  choice,
  "cat-shapes": catShapes,
  "geometry-lab": geometryLab,
  "model-lab": modelLab,
  "balance-lab": balanceLab,
} satisfies { [K in LessonStepKind]: unknown };

/** The model an earlier model-lab step of the lesson left, if any: what a
 *  step that goes on training starts from. */
export function modelBefore(
  steps: LessonView["steps"],
  responses: Record<string, LearningResponse>,
  index: number,
): ModelWork | undefined {
  for (let i = index - 1; i >= 0; i--) {
    const found = modelLab.response.safeParse(responses[steps[i]!.id]);
    if (found.success) return found.data;
  }
  return undefined;
}

/** The activity of one kind, seen the way the player uses it. Sound because
 *  `activityOf` only hands back the activity of a step's own kind. */
function erase<S extends LessonViewStep, R extends LearningResponse>(
  activity: Activity<S, R>,
): AnyActivity {
  return activity as unknown as AnyActivity;
}

/** The activity of a step, by its kind. The last line keeps this whole: a
 *  kind with no case here does not compile. */
export function activityOf(step: LessonViewStep): AnyActivity {
  switch (step.kind) {
    case "reading":
      return erase(reading);
    case "choice":
      return erase(choice);
    case "cat-shapes":
      return erase(catShapes);
    case "geometry-lab":
      return erase(geometryLab);
    case "balance-lab":return erase(balanceLab);
    case "model-lab":
      return erase(modelLab);
    default: {
      const unhandled: never = step;
      return unhandled;
    }
  }
}
