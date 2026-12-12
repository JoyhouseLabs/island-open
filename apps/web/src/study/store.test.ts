import { beforeEach, describe, expect, it, vi } from "vitest";
import { STUDY_RULES, type StudyOffer, type StudyResult } from "@island/contracts";
vi.mock("../api", () => ({ api: vi.fn() }));
vi.mock("../contentStore", () => ({ featuresStatus: vi.fn(async () => ({ study: true })) }));
import { api } from "../api";
import { patAsks, studyMayAsk, StudyStore, type StudyGate } from "./store";

const open: StudyGate = { enabled: true, owner: true, quiet: true };
/** A random source that can be made to give any value. */
const giving = (value: number) => () => value;

describe("whether a pat may bring a question at all", () => {
  it("needs the feature on, an owner, and nothing else in the foreground", () => {
    expect(studyMayAsk(open)).toBe(true);
    for (const off of [
      { enabled: false },
      { owner: false },
      { quiet: false },
      { enabled: false, owner: false, quiet: false },
    ])
      expect(studyMayAsk({ ...open, ...off })).toBe(false);
  });
});

describe("whether this pat is the one that asks", () => {
  it("asks on a low roll and not on a high one", () => {
    expect(patAsks(open, null, giving(0))).toBe(true);
    expect(patAsks(open, null, giving(0.19))).toBe(true);
    expect(patAsks(open, null, giving(0.2))).toBe(false);
    expect(patAsks(open, null, giving(0.999))).toBe(false);
  });
  it("never asks when it may not, whatever the roll", () => {
    for (const gate of [
      { ...open, enabled: false },
      { ...open, owner: false },
      { ...open, quiet: false },
    ])
      for (const roll of [0, 0.1, 0.5, 0.9])
        expect(patAsks(gate, null, giving(roll))).toBe(false);
  });
  it("does not ask again from the same animal inside the cooldown", () => {
    const cooldown = STUDY_RULES.cooldownMs;
    expect(patAsks(open, 0, giving(0))).toBe(false);
    expect(patAsks(open, cooldown - 1, giving(0))).toBe(false);
    // Just past it, it may.
    expect(patAsks(open, cooldown, giving(0))).toBe(true);
    expect(patAsks(open, cooldown * 10, giving(0.1))).toBe(true);
    // A different animal is not held by this one's last question.
    expect(patAsks(open, null, giving(0))).toBe(true);
  });
  it("asks about one pat in five over many pats", () => {
    // A deterministic source spread evenly over [0, 1).
    let n = 0;
    const even = () => ((n = (n * 16807 + 11) % 2147483647) % 1_000_000) / 1_000_000;
    let asked = 0;
    const pats = 100_000;
    for (let i = 0; i < pats; i++) if (patAsks(open, null, even)) asked++;
    const share = asked / pats;
    expect(share).toBeGreaterThan(0.18);
    expect(share).toBeLessThan(0.22);
    expect(share).toBeCloseTo(STUDY_RULES.chance, 2);
  });
});

/* ------------------------------ going on under an answer ------------------------------ */

const offer = (n: number): StudyOffer => ({
  offerId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  greeting: "我想到一道题。",
  question: { kind: "arithmetic", op: "add", a: 2, b: 3, story: "二加三。", options: [4, 5, 6, 7] },
  expiresAt: Date.now() + STUDY_RULES.expiresS * 1000,
});
const judged: StudyResult = {
  correct: true,
  answer: 5,
  remark: "答对啦！2 + 3 = 5。",
  completed: [],
  tally: { answered: 1, right: 1, nextStar: { needs: 5, towards: 1, title: "越学越有劲", stars: 2 } },
};
const giraffe = { animalId: "island-giraffe", name: "高高", species: "giraffe" };
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const asksForTheNext = [
  "/study/offer?world=w1",
  { method: "POST", body: JSON.stringify({ animalId: "island-giraffe", species: "giraffe", intent: "practice" }) },
];

/** A store with the giraffe's first question answered, as after a real answer. */
async function answeredStore() {
  const store = new StudyStore();
  store.bind({ owner: true, player: "u1", world: "w1" }, () => true);
  await store.load();
  vi.mocked(api).mockResolvedValueOnce(offer(1));
  store.practice(giraffe, () => true, () => {}, () => {});
  await tick();
  expect(store.card?.step).toBe("asking");
  vi.mocked(api).mockResolvedValueOnce(judged);
  await store.answer(5);
  expect(store.card?.step).toBe("answered");
  return store;
}

describe("going on under an answer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("asks the same partner for the next question at once, and it takes the answer's place", async () => {
    const store = await answeredStore();
    vi.mocked(api).mockResolvedValueOnce(offer(2));
    store.goOn();
    expect(store.pending).toBe(true);
    await tick();
    expect(api).toHaveBeenLastCalledWith(...asksForTheNext);
    expect(store.card).toMatchObject({ step: "asking", animalId: "island-giraffe", name: "高高" });
    expect(store.card?.offer.offerId).toBe(offer(2).offerId);
    expect(store.pending).toBe(false);
    expect(store.stopped).toBeNull();
    // The answer can go on again from the new question: it is a question like the first.
    vi.mocked(api).mockResolvedValueOnce(judged);
    await store.answer(5);
    expect(store.card?.step).toBe("answered");
  });

  it("keeps the answer, and says why, when no question comes", async () => {
    const nothing = await answeredStore();
    vi.mocked(api).mockResolvedValueOnce({ reason: "empty" });
    nothing.goOn();
    await tick();
    expect(nothing.card?.step).toBe("answered");
    expect(nothing.card?.offer.offerId).toBe(offer(1).offerId);
    expect(nothing.stopped).toEqual({ reason: "empty" });
    expect(nothing.pending).toBe(false);

    // A server that still holds questions back inside the cooldown.
    const cooling = await answeredStore();
    vi.mocked(api).mockResolvedValueOnce({ reason: "cooldown", retryAt: Date.now() + 60_000 });
    cooling.goOn();
    await tick();
    expect(cooling.card?.step).toBe("answered");
    expect(cooling.stopped?.reason).toBe("cooldown");

    // Nothing came back at all.
    const failed = await answeredStore();
    vi.mocked(api).mockRejectedValueOnce(new Error("offline"));
    failed.goOn();
    await tick();
    expect(failed.card?.step).toBe("answered");
    expect(failed.stopped).toEqual({ reason: "failed" });
    expect(failed.pending).toBe(false);
    // It can be tried again.
    vi.mocked(api).mockResolvedValueOnce(offer(3));
    failed.goOn();
    await tick();
    expect(failed.card?.step).toBe("asking");
    expect(failed.stopped).toBeNull();
  });

  it("asks once, however many times it is pressed while the question is on its way", async () => {
    const store = await answeredStore();
    let arrive!: (value: StudyOffer) => void;
    vi.mocked(api).mockImplementationOnce(
      () => new Promise<StudyOffer>((resolve) => (arrive = resolve)),
    );
    store.goOn();
    store.goOn();
    store.goOn();
    expect(api).toHaveBeenCalledTimes(3); // the first question, its answer, and one more
    arrive(offer(2));
    await tick();
    expect(store.card?.step).toBe("asking");
    store.goOn();
    expect(api).toHaveBeenCalledTimes(3); // not under a question still to be answered
  });

  it("does not ask with no card, and does not bring a card back after it was put away", async () => {
    const store = await answeredStore();
    let arrive!: (value: StudyOffer) => void;
    vi.mocked(api).mockImplementationOnce(
      () => new Promise<StudyOffer>((resolve) => (arrive = resolve)),
    );
    store.goOn();
    store.close();
    arrive(offer(2));
    await tick();
    expect(store.card).toBeNull();
    expect(store.pending).toBe(false);
    store.goOn();
    expect(api).toHaveBeenCalledTimes(3); // nothing more was asked for
  });
});

describe("reading a course from the start", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  const course = { course: "qianziwen" as const, title: "千字文", step: 3, total: 249, marks: [] };
  const asksForTheCourse = [
    "/study/offer?world=w1",
    { method: "POST", body: JSON.stringify({ animalId: "island-giraffe", species: "giraffe", intent: "course" }) },
  ];

  async function reading() {
    const store = new StudyStore();
    store.bind({ owner: true, player: "u1", world: "w1" }, () => true);
    await store.load();
    vi.mocked(api).mockResolvedValueOnce({ ...offer(1), course });
    store.readCourse(giraffe, () => true, () => {}, () => {});
    await tick();
    return store;
  }

  it("asks for the course, and the card carries where the reader is", async () => {
    const store = await reading();
    expect(api).toHaveBeenLastCalledWith(...asksForTheCourse);
    expect(store.card).toMatchObject({ step: "asking", offer: { course: { step: 3 } } });
  });

  it("goes on through the course, not back to random questions", async () => {
    const store = await reading();
    vi.mocked(api).mockResolvedValueOnce({ ...judged, course: { ...course, step: 4 } });
    await store.answer(5);
    vi.mocked(api).mockResolvedValueOnce({ ...offer(2), course: { ...course, step: 4 } });
    store.goOn();
    await tick();
    expect(api).toHaveBeenLastCalledWith(...asksForTheCourse);
  });

  it("says so, and keeps the answer, when the course is read to its end", async () => {
    const store = await reading();
    vi.mocked(api).mockResolvedValueOnce(judged);
    await store.answer(5);
    vi.mocked(api).mockResolvedValueOnce({ reason: "finished" });
    store.goOn();
    await tick();
    expect(store.card?.step).toBe("answered");
    expect(store.stopped).toEqual({ reason: "finished" });
  });

  it("tells the details card when the book is already finished", async () => {
    const store = new StudyStore();
    store.bind({ owner: true, player: "u1", world: "w1" }, () => true);
    await store.load();
    vi.mocked(api).mockResolvedValueOnce({ reason: "finished" });
    const said: string[] = [];
    store.readCourse(giraffe, () => true, () => {}, (text) => said.push(text));
    await tick();
    expect(store.card).toBeNull();
    expect(said.at(-1)).toContain("读到最后");
  });

  it("is for a signed-in owner only", async () => {
    const store = new StudyStore();
    store.bind({ owner: false }, () => true);
    await store.load();
    store.readCourse(giraffe, () => true, () => {}, () => {});
    expect(api).not.toHaveBeenCalled();
  });
});
