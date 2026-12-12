import { describe, expect, it } from "vitest";
import {
  classicTexts,
  courseItem,
  courseLength,
  courseProgress,
  courseStep,
  studyCourses,
  qianziwenText,
  recitePhrases,
  shapeNameIds,
  shapeNames,
  studyItemSchema,
  studyIssues,
  studyCanonical,
  studyFingerprint,
  studyPresent,
  studyQuestionSchema,
  type StudyAnswer,
  type StudyItem,
  type StudyQuestion,
} from "./index.js";

const next = (over: Partial<Extract<StudyItem, { mode: "next" }>> = {}) =>
  ({
    kind: "recite",
    mode: "next",
    source: "qianziwen",
    given: { source: "qianziwen", text: "天地玄黄，宇宙洪荒。" },
    answer: { source: "qianziwen", text: "日月盈昃，辰宿列张。" },
    wrong: [
      { source: "qianziwen", text: "金生丽水，玉出昆冈。" },
      { source: "qianziwen", text: "海咸河淡，鳞潜羽翔。" },
      { source: "qianziwen", text: "鸣凤在竹，白驹食场。" },
    ],
    ...over,
  }) satisfies Extract<StudyItem, { mode: "next" }>;

const sum = (over: Partial<Extract<StudyItem, { kind: "arithmetic" }>> = {}) =>
  ({
    kind: "arithmetic",
    op: "add",
    a: 7,
    b: 5,
    answer: 12,
    story: "我采了 7 颗浆果，又捡到 5 颗。",
    wrong: [11, 13, 2],
    ...over,
  }) satisfies Extract<StudyItem, { kind: "arithmetic" }>;

const square: [number, number][] = [
  [20, 20],
  [80, 20],
  [80, 80],
  [20, 80],
];
const shape = (
  over: Partial<Extract<StudyItem, { kind: "shape" }>> = {},
  points: [number, number][] = square,
) =>
  ({
    kind: "shape",
    figure: { type: "polygon", points: points.map(([x, y]) => ({ x, y })) },
    ask: "sides",
    prompt: "数一数，这个图形有几条边？",
    name: "square",
    answer: 4,
    wrong: [3, 5, 6],
    ...over,
  }) satisfies Extract<StudyItem, { kind: "shape" }>;

describe("the classics are the real text", () => {
  it("is cut from the built-in book, in four-character phrases", () => {
    const phrases = classicTexts.qianziwen!;
    expect(phrases).toHaveLength(250);
    expect(phrases.every((p) => p.length === 4)).toBe(true);
    expect(phrases.join("")).toBe(recitePhrases(qianziwenText).join(""));
    expect(phrases[0]).toBe("天地玄黄");
    expect(phrases.at(-1)).toBe("焉哉乎也");
  });
  it("drops punctuation and keeps only the characters", () => {
    expect(recitePhrases("天地玄黄，宇宙洪荒。")).toEqual(["天地玄黄", "宇宙洪荒"]);
    expect(recitePhrases("日月盈昃")).toEqual(["日月盈昃"]);
  });
});

describe("a recite question is checked against the text", () => {
  // Two other real lines of the primer: fair wrong answers to "what comes next?".
  const elsewhere = [
    { source: "qianziwen", text: "金生丽水，玉出昆冈。" },
    { source: "qianziwen", text: "海咸河淡，鳞潜羽翔。" },
  ];
  // Two passages in the primer's manner that are not in it.
  const madeUp = [
    { source: "qianziwen", text: "云腾致雨，露结成霜。" },
    { source: "qianziwen", text: "鸣凤在林，白驹食草。" },
  ];
  const next = (over = {}) =>
    ({
      kind: "recite",
      mode: "next",
      source: "qianziwen",
      given: { source: "qianziwen", text: "天地玄黄，宇宙洪荒。" },
      answer: { source: "qianziwen", text: "日月盈昃，辰宿列张。" },
      wrong: [
        ...elsewhere,
        { source: "qianziwen", text: "云腾致雨，露结为霜。" },
      ],
      ...over,
    }) satisfies Extract<StudyItem, { mode: "next" }>;
  const find = (over = {}) =>
    ({
      kind: "recite",
      mode: "find",
      source: "qianziwen",
      anchor: { source: "qianziwen", text: "孤陋寡闻，愚蒙等诮。" },
      answer: { source: "qianziwen", text: "谓语助者，焉哉乎也。" },
      wrong: madeUp,
      ...over,
    }) satisfies Extract<StudyItem, { mode: "find" }>;

  it("accepts the line that really comes next", () => {
    expect(studyIssues(next())).toEqual([]);
    // The classic is looked up by default: a caller need not pass it.
    expect(studyIssues(next(), {})).toEqual(["unknown_source"]);
  });
  it("for 'what comes next?', another real line is a fair wrong answer", () => {
    // The fixtures are what they say they are.
    const text = classicTexts.qianziwen!.join("");
    for (const w of elsewhere) expect(text).toContain(recitePhrases(w.text).join(""));
    for (const w of madeUp) expect(text).not.toContain(recitePhrases(w.text).join(""));
    // A real line from elsewhere in the primer is allowed as a wrong answer.
    expect(studyIssues(next())).toEqual([]);
  });
  it("refuses an answer that is not what comes next", () => {
    expect(
      studyIssues(next({ answer: { source: "qianziwen", text: "寒来暑往，秋收冬藏。" } })),
    ).toEqual(["not_next"]);
  });
  it("refuses a passage that is not in the text at all", () => {
    // A line a model might invent, in the style of the primer.
    expect(
      studyIssues(
        next({
          answer: { source: "qianziwen", text: "日月盈昃，星河灿烂。" },
        }),
      ),
    ).toEqual(["answer_not_in_text", "not_next"]);
    expect(
      studyIssues(
        next({ given: { source: "qianziwen", text: "山川壮丽，鸟语花香。" } }),
      ),
    ).toEqual(["given_not_in_text", "not_next"]);
  });
  it("refuses two options that read the same", () => {
    // The same line twice over, whatever punctuation it wears.
    expect(
      studyIssues(next({ wrong: [...elsewhere, { source: "qianziwen", text: "金生丽水、玉出昆冈。" }] })),
    ).toEqual(["duplicate_option"]);
    // The same words the other way round read as another option altogether.
    expect(
      studyIssues(next({ wrong: [...elsewhere, { source: "qianziwen", text: "宇宙洪荒，天地玄黄。" }] })),
    ).toEqual([]);
  });
  it("for 'find the real line', a wrong option that is in the book is refused", () => {
    expect(studyIssues(find())).toEqual([]);
    expect(
      studyIssues(find({ wrong: [madeUp[0], { source: "qianziwen", text: "寒来暑往，秋收冬藏。" }] })),
    ).toEqual(["wrong_in_text"]);
    // Even in a different order of words it is not in the book, so it is fine.
    expect(studyIssues(find({ wrong: madeUp }))).toEqual([]);
  });
  it("refuses a classic it does not have", () => {
    expect(
      studyIssues(
        next({ source: "lunyu", given: { source: "lunyu", text: "学而时习之" } }),
      ),
    ).toEqual(["unknown_source"]);
  });
  it("the last line can only be found, never followed", () => {
    const tail = "谓语助者，焉哉乎也。";
    expect(studyIssues(next({ given: { source: "qianziwen", text: tail } }))).toEqual([
      "not_next",
    ]);
    expect(studyIssues(find({ answer: { source: "qianziwen", text: tail } }))).toEqual([]);
  });
});

describe("an arithmetic question adds up", () => {
  it("acceptates a sum whose answer is its result", () => {
    expect(studyIssues(sum())).toEqual([]);
    expect(studyIssues(sum({ op: "sub", a: 9, b: 4, answer: 5, wrong: [4, 6, 13] }))).toEqual([]);
    expect(
      studyIssues(sum({ op: "mul", a: 6, b: 7, answer: 42, wrong: [41, 49, 36] })),
    ).toEqual([]);
  });
  it("refuses an answer that is not the result", () => {
    // 13 is wrong, and it repeats a distractor: both are said.
    expect(studyIssues(sum({ answer: 13 }))).toEqual(["answer_mismatch", "duplicate_option"]);
    expect(studyIssues(sum({ op: "mul", a: 6, b: 7, answer: 48 }))).toEqual(["answer_mismatch"]);
  });
  it("refuses a subtraction that would go below zero", () => {
    const parsed = studyItemSchema.safeParse({ ...sum(), op: "sub", a: 3, b: 8 }).success;
    expect(parsed).toBe(true);
    // The schema cannot hold -5, so the stored answer is a positive number
    // that is simply wrong; either way it is refused, and says why.
    const below = sum({ op: "sub", a: 3, b: 8, answer: 0 });
    expect(studyIssues(below)).toEqual(["answer_mismatch", "negative_difference"]);
  });
  it("refuses a distractor equal to the answer or to another", () => {
    expect(studyIssues(sum({ wrong: [12, 13, 2] }))).toEqual(["duplicate_option"]);
    expect(studyIssues(sum({ wrong: [11, 11, 2] }))).toEqual(["duplicate_option"]);
  });
});

describe("a shape question matches its drawing", () => {
  it("accepts a square asked for its sides", () => {
    expect(studyIssues(shape())).toEqual([]);
    expect(studyIssues(shape({ ask: "corners", answer: 4 }))).toEqual([]);
    expect(studyIssues(shape({ ask: "name", name: "square", answer: 4 }))).toEqual([]);
  });
  it("counts the sides from the corners, not from what the question claims", () => {
    // 3 is not what four corners give, and it repeats a distractor: both said.
    expect(studyIssues(shape({ answer: 3 }))).toEqual(["answer_mismatch", "duplicate_option"]);
    expect(studyIssues(shape({ answer: 8 }))).toEqual(["answer_mismatch", "far_option"]);
    expect(studyIssues(shape({ answer: 7, wrong: [3, 5, 6] }))).toEqual(["answer_mismatch"]);
    // Three corners drawn, called a square.
    expect(studyIssues(shape({ name: "square" }, [[20, 20], [80, 20], [50, 80]]))).toEqual([
      "answer_mismatch",
      "name_mismatch",
    ]);
  });
  it("refuses a drawing that folds back on itself or runs flat", () => {
    // A bow tie: the edges cross.
    // The fixture still calls it a square, and a bow tie is not one: both said.
    expect(
      studyIssues(shape({ answer: 4 }, [[20, 20], [80, 20], [20, 80], [80, 80]])),
    ).toEqual(["figure_bent", "not_a_square"]);
    expect(
      studyIssues(
        shape({ name: undefined, answer: 4 }, [[20, 20], [80, 20], [20, 80], [80, 80]]),
      ),
    ).toEqual(["figure_bent"]);
    // Three corners in a row: the middle one is not a corner.
    expect(
      studyIssues(shape({ name: undefined, answer: 4 }, [[20, 20], [50, 20], [80, 20], [50, 80]])),
    ).toEqual(["figure_bent"]);
    // A repeated corner.
    expect(
      studyIssues(
        shape({ name: undefined, answer: 4 }, [[20, 20], [80, 20], [80, 20], [20, 80]]),
      ),
    ).toEqual(["figure_bent"]);
  });
  it("lets an L be counted, but not named a square", () => {
    const ell: [number, number][] = [
      [20, 20],
      [80, 20],
      [80, 50],
      [50, 50],
      [50, 80],
      [20, 80],
    ];
    // Six corners, six sides: a fair counting question.
    expect(studyIssues(shape({ name: undefined, answer: 6, wrong: [5, 7, 8] }, ell))).toEqual([]);
    // Called a hexagon it is refused: a hexagon is not notched.
    expect(studyIssues(shape({ name: "hexagon", ask: "name", answer: 6 }, ell))).toContain(
      "not_convex",
    );
    // An arrowhead has four corners but is no square.
    const dart: [number, number][] = [
      [50, 20],
      [80, 50],
      [50, 40],
      [20, 50],
    ];
    expect(studyIssues(shape({ ask: "name", name: "square", answer: 4 }, dart))).toContain(
      "not_convex",
    );
  });
  it("a square has equal sides and right angles, and a rectangle needs right angles", () => {
    const rectangle: [number, number][] = [
      [20, 30],
      [85, 30],
      [85, 70],
      [20, 70],
    ];
    // A 65 by 40 outline is a rectangle, not a square.
    expect(studyIssues(shape({ ask: "name", name: "square" }, rectangle))).toEqual([
      "not_a_square",
    ]);
    expect(studyIssues(shape({ ask: "name", name: "rectangle" }, rectangle))).toEqual([]);
    // A parallelogram is neither.
    const leaning: [number, number][] = [
      [30, 30],
      [90, 30],
      [70, 70],
      [10, 70],
    ];
    expect(studyIssues(shape({ ask: "name", name: "rectangle" }, leaning))).toEqual([
      "not_a_rectangle",
    ]);
    expect(studyIssues(shape({ ask: "name", name: "square" }, leaning))).toEqual([
      "not_a_square",
    ]);
    const rhombus: [number, number][] = [[15, 45], [55, 15], [85, 55], [45, 85]];
    const skewed: [number, number][] = [[15, 20], [65, 20], [95, 60], [45, 60]];
    expect(studyIssues(shape({ ask: "name", name: "square" }, rhombus))).toEqual([]);
    expect(studyIssues(shape({ ask: "name", name: "square" }, skewed))).toEqual(["not_a_square"]);
    // Drawn slightly off by hand, a square is still a square.
    const nearly: [number, number][] = [
      [20, 20],
      [80, 21],
      [81, 80],
      [20, 80],
    ];
    expect(studyIssues(shape({ ask: "name", name: "square" }, nearly))).toEqual([]);
  });
  it("refuses too few corners, and a circle without its parts", () => {
    // Unfinished is all it is: two corners are not also a crooked outline.
    expect(studyIssues(shape({ name: undefined, answer: 2 }, [[20, 20], [80, 20]]))).toEqual([
      "figure_incomplete",
    ]);
    expect(
      studyIssues({
        kind: "shape",
        figure: { type: "circle", points: [] },
        ask: "name",
        prompt: "这是什么形状？",
        name: "circle",
        answer: 0,
        wrong: [1, 2],
      }),
    ).toEqual(["figure_incomplete"]);
  });
  it("a circle has no sides and no corners", () => {
    const circle = {
      kind: "shape",
      figure: { type: "circle" as const, points: [], center: { x: 50, y: 50 }, radius: 30 },
      ask: "sides" as const,
      prompt: "圆有几条边？",
      answer: 0,
      wrong: [1, 2, 3],
    } satisfies Extract<StudyItem, { kind: "shape" }>;
    expect(studyIssues(circle)).toEqual([]);
    expect(studyIssues({ ...circle, answer: 1 })).toEqual(["answer_mismatch", "duplicate_option"]);
    expect(studyIssues({ ...circle, answer: 4, wrong: [1, 2, 3] })).toEqual(["answer_mismatch"]);
    expect(studyIssues({ ...circle, name: "square" as const })).toEqual(["name_mismatch"]);
  });
  it("refuses distractors that repeat or are far from the answer", () => {
    expect(studyIssues(shape({ wrong: [4, 5, 6] }))).toEqual(["duplicate_option"]);
    expect(studyIssues(shape({ wrong: [3, 5, 12] }))).toEqual(["far_option"]);
  });
});

describe("what the player is shown never gives the answer away", () => {
  it("has the options in a different order each time, and still one right one", () => {
    // One of each kind, with its options' element type, so the checks below
    // type-check without a cast.
    const cases: Array<{ shown: StudyQuestion; key: StudyAnswer }> = [
      studyPresent(next()),
      studyPresent(sum()),
      studyPresent(shape()),
    ];
    for (const { shown, key } of cases) {
      expect(shown.options).toHaveLength(4);
      expect(shown.options.filter((o: unknown) => o === key)).toHaveLength(1);
      expect(studyQuestionSchema.safeParse(shown).success).toBe(true);
    }
  });
  it("shuffles with the random source it is given, so a run can be replayed", () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const a = studyPresent(sum(), random).shown.options;
    seed = 7;
    const b = studyPresent(sum(), random).shown.options;
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(4);
  });
  it("names a shape from the fixed list, never trusting a stored option", () => {
    const named = shape({ ask: "name", name: "square", answer: 4 });
    const { shown, key } = studyPresent(
      named as Extract<StudyItem, { kind: "shape"; ask: "name" }>,
    );
    // Four options: the right name and three of the other five.
    expect(shown.options).toHaveLength(4);
    expect(shown.options).toContain("正方形");
    expect(key).toBe("正方形");
    expect(new Set(shown.options).size).toBe(4);
    const labels = Object.values(shapeNames).map((s) => s.label);
    for (const option of shown.options) expect(labels).toContain(option);
  });
  it("carries no answer field", () => {
    const shown = studyPresent(shape()).shown;
    expect(JSON.stringify(shown)).not.toMatch(/"answer"|"wrong"|"key"/);
  });
  const mixed: unknown = {
    kind: "arithmetic",
    op: "add",
    a: 1,
    b: 1,
    story: "一个加一个",
    options: [2, 3, 1, 4],
    answer: 2,
  };
  it("a question with an answer in it is not a valid offer", () => {
    expect(studyQuestionSchema.safeParse(mixed).success).toBe(false);
    expect(studyItemSchema.safeParse({ ...sum(), extra: 1 }).success).toBe(false);
  });
});

describe("a question is named by what it asks and answers", () => {
  // A digest that is plain to read, so a failure shows the text itself.
  const digest = (text: string) => text;
  const name = (item: unknown) => studyFingerprint(item as StudyItem, digest);
  it("does not change when its fields are in another order", () => {
    // What PostgreSQL's jsonb gives back: the same fields, reordered.
    const stored = { b: 5, wrong: [11, 13, 2], story: "我采了 7 颗浆果，又捡到 5 颗。", answer: 12, op: "add", kind: "arithmetic", a: 7 };
    expect(name(stored)).toBe(name(sum()));
  });
  it("does not change with the distractors or their order", () => {
    // The options are shuffled when shown: their order is not the question.
    expect(name(sum({ wrong: [2, 11, 13] }))).toBe(name(sum()));
    // Nor are the wrong answers themselves, nor the story told with it.
    expect(name(sum({ wrong: [11, 14, 2] }))).toBe(name(sum()));
    expect(name(sum({ story: "篮子里还有几个？" }))).toBe(name(sum()));
    expect(name(sum({ wrong: undefined }))).toBe(name(sum()));
  });
  it("does change when what is asked or answered changes", () => {
    expect(name(sum({ a: 8 }))).not.toBe(name(sum()));
    expect(name(sum({ op: "mul" }))).not.toBe(name(sum()));
    expect(name(sum({ answer: 13 }))).not.toBe(name(sum()));
    // Another line to follow, or another line that follows.
    expect(name(next({ given: { source: "qianziwen", text: "寒来暑往，秋收冬藏。" } }))).not.toBe(
      name(next()),
    );
    expect(name(next({ answer: { source: "qianziwen", text: "寒来暑往，秋收冬藏。" } }))).not.toBe(
      name(next()),
    );
    // The distractors do not matter here either.
    expect(name(next({ wrong: [next().wrong[0]!, next().wrong[0]!, next().wrong[0]!] }))).toBe(
      name(next()),
    );
  });
  it("names a shape by its drawing and what is asked of it", () => {
    // The same drawing, asked for its corners, is another question.
    expect(name(shape({ ask: "corners" }))).not.toBe(name(shape()));
    // A drawing with its points written the other way round is the same drawing.
    const flipped = {
      ...shape(),
      figure: { points: shape().figure.points.map((p) => ({ y: p.y, x: p.x })), type: "polygon" as const },
    };
    expect(name(flipped)).toBe(name(shape()));
    // Another drawing, with the same number of sides, is another question.
    expect(name(shape({}, [[10, 10], [90, 10], [90, 90], [10, 90]]))).not.toBe(name(shape()));
    // Naming the shape is asked without distractors; that is not what names it.
    expect(name({ ...shape(), ask: "name" })).not.toBe(name(shape()));
  });
  it("is not made for something that is not a question", () => {
    expect(() => name({ kind: "arithmetic" })).toThrow();
  });
});

describe("the shape name list is consistent", () => {
  it("has every name the schema allows", () => {
    expect(shapeNameIds.sort()).toEqual(Object.keys(shapeNames).sort());
    expect(shapeNames.triangle.sides).toBe(3);
    expect(shapeNames.circle.sides).toBe(0);
  });
});

describe("a course reads a classic straight through", () => {
  const phrases = classicTexts.qianziwen!;
  const steps = courseLength("qianziwen");

  it("has one step for each phrase that has another after it", () => {
    expect(steps).toBe(phrases.length - 1);
    expect(courseStep("qianziwen", steps - 1)).not.toBeNull();
    expect(courseStep("qianziwen", steps)).toBeNull();
    expect(courseStep("qianziwen", -1)).toBeNull();
    // The last star is the last step: reading to the end is what earns it.
    expect(Math.max(...studyCourses.qianziwen.marks)).toBe(steps);
  });

  it("asks what really follows each phrase, in order, from the first", () => {
    expect(courseStep("qianziwen", 0)).toMatchObject({ given: phrases[0], answer: phrases[1] });
    for (let i = 0; i < steps; i++) {
      const step = courseStep("qianziwen", i)!;
      expect(step.given).toBe(phrases[i]);
      expect(step.answer).toBe(phrases[i + 1]);
    }
  });

  it("makes every step a question the shared rules accept, with three wrong lines that are not the answer", () => {
    for (let i = 0; i < steps; i++) {
      const step = courseStep("qianziwen", i)!;
      const item = courseItem(step);
      expect(studyIssues(item), `step ${i}`).toEqual([]);
      expect(studyItemSchema.safeParse(item).success, `step ${i}`).toBe(true);
      expect(step.wrong).toHaveLength(3);
      expect(step.wrong).not.toContain(step.answer);
      expect(step.wrong).not.toContain(step.given);
      expect(new Set(step.wrong).size).toBe(3);
    }
  });

  it("is shown without its answer, whichever place the answer takes", () => {
    const item = courseItem(courseStep("qianziwen", 7)!);
    const shown = studyPresent(item, () => 0.5);
    expect(shown.shown.options).toHaveLength(4);
    expect(shown.shown.options).toContain(shown.key);
    expect(JSON.stringify(shown.shown)).not.toContain('"answer"');
  });

  it("says how far a reader has got, and which stars that has passed", () => {
    expect(courseProgress("qianziwen", 0)).toMatchObject({ step: 0, total: steps, marks: [] });
    expect(courseProgress("qianziwen", 49).marks).toEqual([]);
    expect(courseProgress("qianziwen", 50).marks).toEqual([50]);
    expect(courseProgress("qianziwen", 125).marks).toEqual([50, 125]);
    expect(courseProgress("qianziwen", steps).marks).toEqual([50, 125, steps]);
  });
});
