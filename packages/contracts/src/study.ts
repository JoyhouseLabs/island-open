/**
 * Study: the small learning questions an island animal now and then asks
 * the child who pats it — a line of a classic primer, a little sum, a shape
 * to look at. The questions are written in the admin console (by hand, or
 * by the model and then reviewed) and published; whether an answer is right
 * is decided by the rules here, on the server, never by the model and never
 * by the browser.
 *
 * Three kinds of question, each with an answer a program can check:
 *  - `recite`: a passage of a classic text. Either pick the line that comes
 *    next, or find the one passage among three that really appears in the text.
 *  - `arithmetic`: an addition, subtraction or multiplication, answered by
 *    tapping one of the options.
 *  - `shape`: a flat shape drawn from its corners. Count its sides or
 *    corners, name it, or give the number of sides of a shape not shown.
 */
import { z } from "zod";
import { qianziwenText } from "./books.js";

export const studyKinds = ["recite", "arithmetic", "shape"] as const;
export type StudyKind = (typeof studyKinds)[number];

/** Rough school level, so the console can keep the easy ones apart. */
export const studyLevels = ["easy", "medium", "hard"] as const;
export type StudyLevel = (typeof studyLevels)[number];

export const STUDY_RULES = {
  /** How often patting an animal brings a question instead of only a pat. */
  chance: 0.2,
  /** A question may not come from the same animal again within this time (ms). */
  cooldownMs: 90_000,
  /** The same question is not asked again within this time (ms). */
  repeatMs: 6 * 60_000,
  /** Options shown under a question; one of them is right. */
  options: 4,
  /** Seconds a question stays open before it is put away unanswered. */
  expiresS: 120,
} as const;

const slug = z.string().regex(/^[a-z0-9-]{2,40}$/, "id 只能用小写字母、数字和连字符");
/** Short Chinese text: one line, no markup, no links. */
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((v) => !/[\u0000-\u001f<>\\]/.test(v), "不能包含换行或尖括号")
    .refine((v) => !/https?|www\.|:\/\/|@[a-z]/i.test(v), "不能包含链接");

export const studyLevelSchema = z.enum(studyLevels);

/* ------------------------------ recite ------------------------------ */

export const reciteModeSchema = z.enum(["next", "find"]);
export type ReciteMode = z.infer<typeof reciteModeSchema>;

/** A passage as the model is asked for it, and as it is stored. */
export const recitePassageSchema = z
  .object({
    /** Which classic it comes from; a key in `classicTexts`. */
    source: slug,
    /** The passage itself: four-character phrases with the punctuation used in the book. */
    text: z
      .string()
      .trim()
      .min(4)
      .max(80)
      .refine((v) => !/[\u0000-\u001f<>\\]/.test(v), "不能包含换行或尖括号"),
  })
  .strict();
export type RecitePassage = z.infer<typeof recitePassageSchema>;

/** A passage that follows another in the text, as a `next` question needs. */
export const reciteNextSchema = z
  .object({
    kind: z.literal("recite"),
    mode: z.literal("next"),
    source: slug,
    /** What is read out loud: the passage before the gap. */
    given: recitePassageSchema,
    /** The passage that comes next in the text. */
    answer: recitePassageSchema,
    /** Two or three passages that are wrong: not what comes next. */
    wrong: z.array(recitePassageSchema).min(2).max(3),
  })
  .strict();

/** A `find` question: which of these is really written in the classic. */
export const reciteFindSchema = z
  .object({
    kind: z.literal("recite"),
    mode: z.literal("find"),
    source: slug,
    /** Shown above the options: a line of the text the options are taken from around. */
    anchor: recitePassageSchema,
    /** A passage that really appears in the text. */
    answer: recitePassageSchema,
    /** Passages that do not appear in it: mixed-up or made-up phrases. */
    wrong: z.array(recitePassageSchema).min(2).max(3),
  })
  .strict();

/* ----------------------------- arithmetic ---------------------------- */

export const arithmeticOpSchema = z.enum(["add", "sub", "mul"]);
export type ArithmeticOp = z.infer<typeof arithmeticOpSchema>;

export const arithmeticSchema = z
  .object({
    kind: z.literal("arithmetic"),
    op: arithmeticOpSchema,
    a: z.number().int().min(0).max(999),
    b: z.number().int().min(0).max(999),
    /** The right answer; checked against a and b by `studyIssues`. */
    answer: z.number().int().min(0).max(998_001),
    /** A short story the animal tells about the sum, in character. */
    story: line(60),
    /** Distractors near the right answer; the question is still well formed without them. */
    wrong: z.array(z.number().int().min(0).max(998_001)).max(3).optional(),
  })
  .strict();

/* ------------------------------- shape ------------------------------- */

/** A point on a 0–100 grid, y downwards as on screen. */
export const shapePointSchema = z
  .object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) })
  .strict();
export type ShapePoint = z.infer<typeof shapePointSchema>;

/** A polygon drawn through its corners, in order; a circle has no corners. */
export const shapeFigureSchema = z
  .object({
    type: z.enum(["polygon", "circle"]),
    points: z.array(shapePointSchema).max(12).default([]),
    /** Circle centre and radius on the same grid. */
    center: shapePointSchema.optional(),
    radius: z.number().min(4).max(45).optional(),
  })
  .strict();
export type ShapeFigure = z.infer<typeof shapeFigureSchema>;

export const shapeAskSchema = z.enum(["sides", "corners", "name"]);
export type ShapeAsk = z.infer<typeof shapeAskSchema>;

/** Shapes a question may ask the name of, with how many sides each has. */
export const shapeNames = {
  triangle: { label: "三角形", sides: 3 },
  square: { label: "正方形", sides: 4 },
  rectangle: { label: "长方形", sides: 4 },
  pentagon: { label: "五边形", sides: 5 },
  hexagon: { label: "六边形", sides: 6 },
  circle: { label: "圆", sides: 0 },
} as const;
export type ShapeName = keyof typeof shapeNames;
export const shapeNameIds = Object.keys(shapeNames) as [ShapeName, ...ShapeName[]];

export const shapeQuestionSchema = z
  .object({
    kind: z.literal("shape"),
    /** What to draw. */
    figure: shapeFigureSchema,
    /** What to ask about it. */
    ask: shapeAskSchema,
    /** The prompt in the animal's own words, ending without the answer. */
    prompt: line(60),
    /** For `name`: the shape it really is. For `sides`/`corners`: optional,
     *  the shape's name for the explanation. */
    name: z.enum(shapeNameIds).optional(),
    /** The right number of sides or corners; for a circle, 0. */
    answer: z.number().int().min(0).max(12),
    /** Distractors for a counting question, each within four of the answer.
     *  A `name` question draws its options from the fixed list and has none. */
    wrong: z.array(z.number().int().min(0).max(12)).max(3).default([]),
  })
  .strict()
  .superRefine((q, ctx) => {
    // The shape here is only what a stored question must be made of; how
    // many options it needs before it may be asked is a rule (studyIssues).
    if (q.ask === "name" && !q.name)
      ctx.addIssue({ code: "custom", message: "name_required", path: ["name"] });
  });

/* ------------------------------ a question ------------------------------ */

/** What a player may see of one question: no answer in it. Both recite
 *  modes share a kind, so this is a plain union. */
export const studyQuestionSchema = z.union([
  z
    .object({
      kind: z.literal("recite"),
      mode: reciteModeSchema,
      source: slug,
      /** For `next`: the passage read out; for `find`: the line it is taken from. */
      given: z.string(),
      /** The options, in the order they are to be shown. */
      options: z.array(z.string()).min(3).max(4),
    })
    .strict(),
  z
    .object({
      kind: z.literal("arithmetic"),
      op: arithmeticOpSchema,
      a: z.number().int().min(0).max(999),
      b: z.number().int().min(0).max(999),
      story: z.string(),
      options: z.array(z.number().int()).min(3).max(4),
    })
    .strict(),
  z
    .object({
      kind: z.literal("shape"),
      figure: shapeFigureSchema,
      ask: shapeAskSchema,
      prompt: z.string(),
      options: z.array(z.number().int()).min(3).max(4),
    })
    .strict(),
  z
    .object({
      kind: z.literal("shape"),
      figure: shapeFigureSchema,
      ask: z.literal("name"),
      prompt: z.string(),
      options: z.array(z.string()).min(3).max(4),
    })
    .strict(),
]);
export type StudyQuestion = z.infer<typeof studyQuestionSchema>;

/** What the player sends back: the option they chose, as it was shown. */
export const studyAnswerSchema = z.union([
  z.string().max(80),
  z.number().int().min(0).max(998_001),
]);
export type StudyAnswer = z.infer<typeof studyAnswerSchema>;

/* ------------------------------ stored content ------------------------------ */

/** One published question as the console keeps it: with its answer. Both
 *  recite modes share the "recite" kind, so this is a plain union: try each
 *  shape in turn. */
export const studyItemSchema = z.union([
  reciteNextSchema,
  reciteFindSchema,
  arithmeticSchema,
  shapeQuestionSchema,
]);
export type StudyItem = z.infer<typeof studyItemSchema>;

/** A theme groups questions for the console: "千字文 · 找一找", "乘法口诀 · 容易". */
export const studyThemeSchema = z
  .object({
    id: slug,
    title: line(24),
    kind: z.enum(studyKinds),
    level: studyLevelSchema,
    /** One line for the player, shown as the question's heading. */
    blurb: line(40).optional(),
    /** Species that ask from this theme; empty means every animal may. */
    species: z.array(z.string().min(1).max(24)).max(12).default([]),
  })
  .strict();

/** A theme as the admin console keeps it: its own fields and its questions,
 *  answers included. A draft may hold questions that are not ready to be
 *  asked; publishing one is the server's to allow. */
export const STUDY_MAX_QUESTIONS = 200;
export const studyDraftSchema = studyThemeSchema
  .extend({ questions: z.array(studyItemSchema).max(STUDY_MAX_QUESTIONS) })
  .strict();
export type StudyDraft = z.infer<typeof studyDraftSchema>;

/** How the model is asked for new questions of one theme. */
export const studyBriefSchema = z
  .object({
    themeId: slug,
    /** What to write, in the operator's words: "20 以内的进位加法，故事讲采摘". */
    brief: z.string().trim().min(2).max(600),
    /** How many questions to try for; the usable ones are kept. */
    count: z.number().int().min(1).max(10).default(4),
  })
  .strict();
export type StudyBrief = z.infer<typeof studyBriefSchema>;

/* ------------------------------ the published list ------------------------------ */

/** A course is a classic read straight through. Each step asks what follows
 *  one phrase, so a text of 250 phrases has 249 steps, and the last mark is
 *  the last step. The phrases are the built-in text, so a course is named by
 *  its source and needs no questions of its own. `marks` are the steps that
 *  earn a star. */
export const studyCourses = {
  qianziwen: { title: "千字文", marks: [50, 125, 249] },
} as const;
export type StudyCourseId = keyof typeof studyCourses;
export const studyCourseIds = Object.keys(studyCourses) as [StudyCourseId, ...StudyCourseId[]];

/** How far through a course someone is: `step` steps answered right, out of
 *  `total`, and which marks that has passed. */
export const studyCourseProgressSchema = z
  .object({
    course: z.enum(studyCourseIds),
    title: z.string(),
    step: z.number().int().min(0),
    total: z.number().int().min(1),
    marks: z.array(z.number().int().min(1)),
  })
  .strict();
export type StudyCourseProgress = z.infer<typeof studyCourseProgressSchema>;

/** What the browser asks with, when a pat is to bring a question. */
export const studyOfferRequestSchema = z
  .object({
    /** The animal patted, by the id the game knows it by (`island-团团`, `content-fox-1`…). */
    animalId: z.string().trim().min(1).max(80),
    /** Its species, as the packs say which animals may ask from them. */
    species: z.string().trim().min(1).max(24),
    /** The child asked this animal for a question themselves: it comes at
     *  once, where a pat inside the cooldown brings none. */
    intent: z.enum(["practice", "course"]).optional(),
  })
  .strict();
export type StudyOfferRequest = z.infer<typeof studyOfferRequestSchema>;

/** Why a question asked for did not come, in place of one. */
export type StudyUnavailable =
  /** What a server still holding questions back inside the cooldown says;
   *  kept here so that a client understands one it meets. */
  | { reason: "cooldown"; retryAt: number }
  /** Every question the animal may ask was asked lately. */
  | { reason: "empty" }
  /** The course asked for has been read to its last phrase. */
  | { reason: "finished" };

/** What the browser is given for one question: the question without its
 *  answer, and the words the animal says with it. Null in place of this
 *  when no question comes of a pat. */
export const studyOfferSchema = z
  .object({
    /** Names this ask on the way back. */
    offerId: z.string().uuid(),
    /** What the animal says as it asks. */
    greeting: z.string().min(1).max(60),
    /** The question, without its answer. */
    question: studyQuestionSchema,
    /** When the question stops taking answers (ms since the epoch). */
    expiresAt: z.number().int(),
    /** How far the course this question belongs to has been read, when it
     *  belongs to one. Absent for a question drawn from the themes. */
    course: studyCourseProgressSchema.optional(),
  })
  .strict();
export type StudyOffer = z.infer<typeof studyOfferSchema>;

/** A task the server found complete, with what it granted. Sent wherever
 *  the server writes the journal itself — a study answer, a save — so the
 *  browser can say what was earned without deciding anything. */
export const grantedTaskSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    stars: z.number().int(),
    /** The titles of the badges granted. */
    badges: z.array(z.string().max(40)).max(4),
  })
  .strict();
export type GrantedTask = z.infer<typeof grantedTaskSchema>;

/** What comes back after an answer. */
export const studyResultSchema = z
  .object({
    correct: z.boolean(),
    /** The right option, as it was shown among the options. */
    answer: studyAnswerSchema,
    /** A word from the animal, then the right answer: a small praise or a kind correction. */
    remark: z.string().min(1).max(200),
    /** Growth tasks this answer completed; each is already written to the journal. */
    completed: z.array(grantedTaskSchema).max(4),
    /** Running totals for this account. */
    tally: z
      .object({
        answered: z.number().int().min(0),
        right: z.number().int().min(0),
        /** The next star still to be earned: how many right answers it
         *  needs in all, and how many of them the journal already holds.
         *  Null once every star has been earned, so the card stops holding
         *  one out. */
        nextStar: z
          .object({
            needs: z.number().int().min(1),
            towards: z.number().int().min(0),
            title: z.string().min(1),
            stars: z.number().int().min(1),
          })
          .strict()
          .nullable(),
      })
      .strict(),
    /** Where the course stands after this answer, when the question was one
     *  of its steps. It moves on only when the answer was right. */
    course: studyCourseProgressSchema.optional(),
  })
  .strict();
export type StudyResult = z.infer<typeof studyResultSchema>;

export const studySubmitSchema = z
  .object({
    offerId: z.string().uuid(),
    /** The option chosen, exactly as shown. */
    answer: studyAnswerSchema,
  })
  .strict();
export type StudySubmit = z.infer<typeof studySubmitSchema>;

/* ------------------------------ rules ------------------------------ */

/** The result of a sum, the one truth every arithmetic question must agree with. */
export function arithmeticResult(op: ArithmeticOp, a: number, b: number) {
  return op === "add" ? a + b : op === "sub" ? a - b : a * b;
}

/**
 * The classics a recite question may quote, each as its four-character
 * phrases in order. These are the texts themselves, taken from the built-in
 * books, so a question is checked against the real text and the model is
 * never asked to remember a classic.
 */
export const classicTexts: Record<string, readonly string[]> = {
  qianziwen: recitePhrases(qianziwenText),
};
export const classicTitles: Record<string, string> = {
  qianziwen: "千字文",
};

/** Split a passage into its four-character phrases, punctuation dropped. */
export function recitePhrases(text: string) {
  return text
    .split(/[，。、；：？！,\s]+/)
    .map((p) => p.replace(/[^㐀-鿿]/g, ""))
    .filter(Boolean);
}

/** One step of a course, as the rules derive it from the text: the phrase to
 *  read, the phrase that follows, and phrases from elsewhere that do not. */
export type CourseStep = {
  source: StudyCourseId;
  /** Where in the text this step stands, counting from 0. */
  index: number;
  given: string;
  answer: string;
  wrong: string[];
};

/** The step a course asks at `index`, or null past its last step. `index` is
 *  how many steps have been answered right, so 0 asks what follows the first
 *  phrase. */
export function courseStep(
  source: StudyCourseId,
  index: number,
  texts: Record<string, readonly string[]> = classicTexts,
): CourseStep | null {
  const phrases = texts[source];
  if (!phrases || index < 0 || index >= phrases.length - 1) return null;
  const at = (i: number) => phrases[i]!;
  // The line after the next one, and two from later in the text: far enough
  // apart not to be each other, and none of them the answer.
  const wrong = [2, 40, 90]
    .map((skip) => at((index + skip) % phrases.length))
    .filter((phrase) => phrase !== at(index) && phrase !== at(index + 1));
  return {
    source,
    index,
    given: at(index),
    answer: at(index + 1),
    wrong: [...new Set(wrong)].slice(0, 3),
  };
}

/** A course step as a recite question, so it is asked and judged by the same
 *  rules as one a theme holds. */
export function courseItem(step: CourseStep): Extract<StudyItem, { mode: "next" }> {
  const passage = (text: string) => ({ source: step.source, text });
  return {
    kind: "recite",
    mode: "next",
    source: step.source,
    given: passage(step.given),
    answer: passage(step.answer),
    wrong: step.wrong.map(passage),
  };
}

/** How many steps a course has: one fewer than its phrases, for the last
 *  phrase has none after it to ask. */
export function courseLength(source: StudyCourseId): number {
  return classicTexts[source]!.length - 1;
}

/** Where a course stands once `step` steps of it have been answered right. */
export function courseProgress(source: StudyCourseId, step: number): StudyCourseProgress {
  const course = studyCourses[source];
  return {
    course: source,
    title: course.title,
    step,
    total: courseLength(source),
    marks: course.marks.filter((mark) => mark <= step),
  };
}

/** Everything wrong with a stored question, whoever wrote it. Empty when it can be asked. */
export function studyIssues(
  item: StudyItem,
  texts: Record<string, readonly string[]> = classicTexts,
): string[] {
  const issues: string[] = [];
  const push = (issue: string) => {
    if (!issues.includes(issue)) issues.push(issue);
  };
  if (item.kind === "arithmetic") {
    if (arithmeticResult(item.op, item.a, item.b) !== item.answer)
      push("answer_mismatch");
    if (item.op === "sub" && item.a < item.b)
      push("negative_difference");
    const all = [item.answer, ...(item.wrong ?? [])];
    if (new Set(all).size !== all.length) push("duplicate_option");
  } else if (item.kind === "recite") {
    const given = item.mode === "next" ? item.given : item.anchor;
    const phrases = texts[item.source];
    if (!phrases) push("unknown_source");
    else {
      const joined = phrases.join("");
      const inText = (p: RecitePassage) => joined.includes(recitePhrases(p.text).join(""));
      if (!inText(given)) push("given_not_in_text");
      if (!inText(item.answer)) push("answer_not_in_text");
      if (item.mode === "next" && phrases.length) {
        const i = joined.indexOf(recitePhrases(given.text).join(""));
        const next = joined.slice(i + recitePhrases(given.text).join("").length);
        if (i < 0 || !next.startsWith(recitePhrases(item.answer.text).join("")))
          push("not_next");
      }
      // "Which of these is really written in the book?" has two right
      // answers if a wrong option is in the book too. For "what comes
      // next?", another real line of the same book is exactly the sort of
      // wrong answer that makes the child think, so it is allowed there.
      if (item.mode === "find" && item.wrong.some((w) => inText(w)))
        push("wrong_in_text");
      if (
        new Set(
          [given.text, item.answer.text, ...item.wrong.map((w) => w.text)].map(
            (t) => recitePhrases(t).join(""),
          ),
        ).size !==
        item.wrong.length + 2
      )
        push("duplicate_option");
    }
  } else {
    const f = item.figure;
    if (f.type === "circle") {
      if (!f.center || f.radius === undefined) push("figure_incomplete");
      if (item.ask !== "name" && item.answer !== 0) push("answer_mismatch");
      if (item.name && item.name !== "circle") push("name_mismatch");
    } else {
      if (f.points.length < 3) push("figure_incomplete");
      const sides = f.points.length;
      if (item.ask !== "name" && item.answer !== sides) push("answer_mismatch");
      if (item.name && shapeNames[item.name].sides !== sides)
        push("name_mismatch");
      // Three corners in a row are not a corner, and an outline whose edges
      // cross (a bow tie) is not one shape: either way the child could not
      // count what the question says is there. An unfinished drawing is
      // already "figure_incomplete"; it is not also a crooked one.
      if (f.points.length >= 3) {
        const turn = turns(f.points);
        if (turn === "flat" || crosses(f.points)) push("figure_bent");
        // Naming a shape is about the outline as a whole: a notch (an L, an
        // arrowhead with four corners) has the right count but is not the
        // square or pentagon it would be held to be.
        if (item.ask === "name" && turn === "mixed") push("not_convex");
        // A named four-sided shape should also have the sides its name
        // implies: a square's four sides equal, a rectangle's corners square.
        if (item.name === "square" && sides === 4 && (!regular(f.points) || !rightAngles(f.points)))
          push("not_a_square");
        if (item.name === "rectangle" && sides === 4 && !rightAngles(f.points))
          push("not_a_rectangle");
      }
    }
    if (item.ask === "name" && !item.name) push("figure_incomplete");
    const all = [item.answer, ...item.wrong];
    if (new Set(all).size !== all.length) push("duplicate_option");
    if (item.wrong.some((w) => Math.abs(w - item.answer) > 4))
      push("far_option");
  }
  return issues;
}

/** Whether a polygon's corners all turn the same way ("even"), all the
 *  other way, both ("mixed": a concave or self-crossing outline), or not at
 *  all ("flat": three corners in a row, which would not read as a corner). */
function turns(points: readonly ShapePoint[]): "cw" | "ccw" | "mixed" | "flat" {
  let cw = 0,
    ccw = 0;
  const n = points.length;
  if (n < 3) return "flat";
  for (let i = 0; i < n; i++) {
    const a = points[(i + n - 1) % n]!,
      b = points[i]!,
      c = points[(i + 1) % n]!;
    // A corner whose two edges share a point is no corner.
    if (
      (a.x === b.x && a.y === b.y) ||
      (b.x === c.x && b.y === c.y) ||
      (a.x === c.x && a.y === c.y)
    )
      return "flat";
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (cross > 1e-6) cw++;
    else if (cross < -1e-6) ccw++;
    else return "flat";
  }
  return cw && ccw ? "mixed" : cw ? "cw" : "ccw";
}

/** Whether any two edges of the outline cross other than at a shared corner. */
function crosses(points: readonly ShapePoint[]): boolean {
  const n = points.length;
  if (n < 4) return false;
  const seg = (i: number) => [points[i % n]!, points[(i + 1) % n]!] as const;
  /** Sign of the turn at `o` from `a` to `b`, with a little slack for round-off. */
  const side = (o: ShapePoint, a: ShapePoint, b: ShapePoint) =>
    (b.x - o.x) * (a.y - o.y) - (b.y - o.y) * (a.x - o.x);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      // Neighbours share a corner on purpose; the last and first edge too.
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      const [a, b] = seg(i),
        [c, d] = seg(j);
      const d1 = side(c, d, a),
        d2 = side(c, d, b),
        d3 = side(a, b, c),
        d4 = side(a, b, d);
      if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0)))
        return true;
    }
  return false;
}

/** Length of the edge from `a` to `b`. */
const edge = (a: ShapePoint, b: ShapePoint) => Math.hypot(b.x - a.x, b.y - a.y);

/** Whether a four-sided outline's sides are all one length: a square, give or take a unit. */
function regular(points: readonly ShapePoint[]): boolean {
  const [a, b, c, d] = points as [ShapePoint, ShapePoint, ShapePoint, ShapePoint];
  const sides = [edge(a, b), edge(b, c), edge(c, d), edge(d, a)];
  return Math.max(...sides) - Math.min(...sides) < 2;
}

/** Whether a four-sided outline's four corners are right angles, give or take a few degrees. */
function rightAngles(points: readonly ShapePoint[]): boolean {
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[(i + n - 1) % n]!,
      b = points[i]!,
      c = points[(i + 1) % n]!;
    const dot = (a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y);
    const len = edge(a, b) * edge(b, c) || 1;
    if (Math.abs(dot) / len > 0.08) return false;
  }
  return true;
}

/** Whether every phrase of a classic is four characters. "What comes next?"
 *  steps through a book four characters at a time, so it can only be asked
 *  of a book written that way. A classic there is no text for is not. */
export function classicHasEvenLines(source: string): boolean {
  const book = classicTexts[source];
  return !!book && book.every((phrase) => phrase.length === 4);
}

/* ------------------------------ naming a question ------------------------------ */

/** The part of a question that makes it the question it is: what is asked,
 *  and what is answered — not the wrong options shown beside the answer.
 *
 *  Two questions that ask the same thing and answer it the same way are one
 *  question to the child, however their distractors differ or are ordered
 *  (the options are shuffled when shown). So that is what names a question
 *  when the island decides whether it was asked lately.
 *
 *  Fields are written in a fixed order whatever order they were in, because
 *  a question read back from a JSON column comes back with its fields in
 *  another order (PostgreSQL's jsonb reorders them). */
export function studyCanonical(item: StudyItem): string {
  const q = studyItemSchema.parse(item);
  const sorted = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(sorted)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.keys(value as object)
              .sort()
              .map((k) => [k, sorted((value as Record<string, unknown>)[k])]),
          )
        : value;
  const core =
    q.kind === "arithmetic"
      ? { kind: q.kind, op: q.op, a: q.a, b: q.b, answer: q.answer }
      : q.kind === "recite"
        ? // What is given: the line to go on from, or the line to look near.
          { kind: q.kind, mode: q.mode, source: q.source, given: q.mode === "next" ? q.given : q.anchor, answer: q.answer }
        : // A counting question is answered with a number, a naming one with a name.
          { kind: q.kind, figure: q.figure, ask: q.ask, answer: q.ask === "name" ? q.name : q.answer };
  return JSON.stringify(sorted(core));
}

/** A short name for one question, from what it asks and what it answers. The
 *  same question has the same name wherever it sits in a theme, however its
 *  fields are ordered and whatever distractors it is shown with. */
export function studyFingerprint(
  item: StudyItem,
  digest: (text: string) => string,
): string {
  return digest(studyCanonical(item));
}

/* ------------------------------ the shape of a question ------------------------------ */

/** One question as the player sees it, and the option that is right. */
export type Presented<Q extends StudyQuestion = StudyQuestion> = {
  shown: Q;
  /** The right option, exactly as it appears among `shown.options`. The
   *  caller keeps this and never sends it to the browser. */
  key: Q["options"][number];
};
type ShownArithmetic = Extract<StudyQuestion, { kind: "arithmetic" }>;
type ShownRecite = Extract<StudyQuestion, { kind: "recite" }>;
type ShownShapeCount = Extract<StudyQuestion, { kind: "shape"; ask: "sides" | "corners" }>;
type ShownShapeName = Extract<StudyQuestion, { kind: "shape"; ask: "name" }>;

/**
 * What the player is shown for one question, and which option is right.
 * The options are shuffled here, with a random source the caller passes in,
 * so neither the stored question nor the browser fixes which place is right.
 * `shown` carries no answer; `key` is the answer itself, for the caller to
 * keep on its side until the player's choice comes back.
 */
export function studyPresent(
  item: Extract<StudyItem, { kind: "arithmetic" }>,
  random?: () => number,
): Presented<ShownArithmetic>;
export function studyPresent(
  item: Extract<StudyItem, { kind: "recite" }>,
  random?: () => number,
): Presented<ShownRecite>;
export function studyPresent(
  item: Extract<StudyItem, { kind: "shape"; ask: "name" }>,
  random?: () => number,
): Presented<ShownShapeName>;
export function studyPresent(
  item: Extract<StudyItem, { kind: "shape"; ask: "sides" | "corners" }>,
  random?: () => number,
): Presented<ShownShapeCount>;
export function studyPresent(
  item: StudyItem,
  random?: () => number,
): Presented<ShownArithmetic> | Presented<ShownRecite> | Presented<ShownShapeCount> | Presented<ShownShapeName>;
// The implementation is typed wide on purpose: each branch returns one of
// the four shapes above, and a union return type would have every branch
// checked against all four.
export function studyPresent(
  item: StudyItem,
  random: () => number = Math.random,
): Presented<StudyQuestion> {
  const shuffle = <T,>(list: readonly T[]): T[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  if (item.kind === "arithmetic") {
    const key: StudyAnswer = item.answer;
    const options = shuffle([item.answer, ...(item.wrong ?? [])]);
    return {
      shown: {
        kind: "arithmetic",
        op: item.op,
        a: item.a,
        b: item.b,
        story: item.story,
        options,
      },
      key,
    };
  }
  if (item.kind === "recite") {
    const key: StudyAnswer = item.answer.text;
    return {
      shown: {
        kind: "recite",
        mode: item.mode,
        source: item.source,
        given: item.mode === "next" ? item.given.text : item.anchor.text,
        options: shuffle([item.answer.text, ...item.wrong.map((w) => w.text)]),
      },
      key,
    };
  }
  if (item.ask === "name") {
    // Named shapes draw their options from the fixed list: the right name
    // and three others. Nothing a stored question could supply is used.
    const name = item.name ?? shapeNameIds[0];
    const key = shapeNames[name].label;
    const others = shuffle(
      shapeNameIds.filter((n) => n !== name).map((n) => shapeNames[n].label),
    ).slice(0, STUDY_RULES.options - 1);
    return {
      shown: {
        kind: "shape",
        figure: item.figure,
        ask: "name",
        prompt: item.prompt,
        options: shuffle(others.concat(key)),
      },
      key,
    };
  }
  return {
    shown: {
      kind: "shape",
      figure: item.figure,
      ask: item.ask,
      prompt: item.prompt,
      options: shuffle([item.answer, ...item.wrong]),
    },
    key: item.answer,
  };
}
