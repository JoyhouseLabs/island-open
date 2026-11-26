import { describe, expect, test } from "vitest";
import { BIRD_RULES, type BirdPlay } from "@island/contracts";
import {
  BirdRuleError,
  applyBirdPlay,
  birdChance,
  birdGiftDay,
  birdGiftReady,
  birdInRange,
  birdResting,
  emptyBirdPlay,
  residents,
  wildBirdHomes,
} from "./index.js";

/** Noon in Beijing. */
const NOW = Date.parse("2026-11-26T04:00:00Z");
const H = 3_600_000;
const always =
  (value: number) =>
  () =>
    value;
/** A throw against the record's current revision, as the client would send it. */
const throwAt = (state: BirdPlay, bird: "zapdos" | "fighter", now = NOW, roll = 0.9, weather?: string) =>
  applyBirdPlay(
    state,
    { actionId: "0f1e2d3c-4b5a-4968-8777-66554433aabb", expectedRevision: state.revision, action: { op: "throw", bird } },
    now,
    { roll: always(roll), weather },
  );

const giftAt = (state: BirdPlay, now = NOW) =>
  applyBirdPlay(state, { actionId: "0f1e2d3c-4b5a-4968-8777-66554433aabb", expectedRevision: state.revision, action: { op: "gift" } }, now);

function refusal(run: () => unknown): BirdRuleError {
  try {
    run();
  } catch (error) {
    if (error instanceof BirdRuleError) return error;
    throw error;
  }
  throw new Error("expected the action to be refused");
}

const state0 = emptyBirdPlay;

describe("bird play rules", () => {
  test("a new island starts with three balls and nobody caught", () => {
    expect(emptyBirdPlay()).toEqual({
      version: 1,
      revision: 0,
      balls: 3,
      caught: { zapdos: false, fighter: false },
      throws: { zapdos: 0, fighter: 0 },
      escapedInRow: { zapdos: 0, fighter: 0 },
      restUntil: 0,
      giftDay: null,
      history: [],
    });
    expect(birdGiftReady(emptyBirdPlay(), NOW)).toBe(true);
  });

  test("the free ball comes once per Beijing day and only while there is room", () => {
    expect(birdGiftDay(Date.parse("2026-11-26T15:59:59Z"))).toBe("2026-11-26");
    expect(birdGiftDay(Date.parse("2026-11-26T16:00:00Z"))).toBe("2026-11-27");
    const first = giftAt(emptyBirdPlay(), NOW);
    expect(first.state.balls).toBe(4);
    expect(first.state.giftDay).toBe("2026-11-26");
    expect(first.outcome).toBeUndefined();
    expect(birdGiftReady(first.state, NOW + H)).toBe(false);
    expect(refusal(() => giftAt(first.state, NOW + H)).code).toBe("GIFT_TAKEN");
    const nextDay = giftAt(first.state, Date.parse("2026-11-26T16:00:00Z"));
    expect(nextDay.state.balls).toBe(5);
    expect(nextDay.state.giftDay).toBe("2026-11-27");
    const full = { ...nextDay.state, balls: BIRD_RULES.maxBalls };
    expect(birdGiftReady(full, Date.parse("2026-11-27T16:00:00Z"))).toBe(false);
    expect(refusal(() => giftAt(full, Date.parse("2026-11-27T16:00:00Z"))).code).toBe("BALLS_FULL");
  });

  test("the rolled number decides a throw, and the record says how", () => {
    const caught = throwAt(emptyBirdPlay(), "fighter", NOW, 0.39);
    expect(caught.outcome).toEqual({ bird: "fighter", caught: true, roll: 0.39, chance: 0.4, guaranteed: false });
    expect(caught.state).toMatchObject({
      revision: 1,
      balls: 2,
      caught: { zapdos: false, fighter: true },
      throws: { zapdos: 0, fighter: 1 },
      escapedInRow: { zapdos: 0, fighter: 0 },
      restUntil: 0,
      history: [{ at: NOW, bird: "fighter", caught: true }],
    });
    expect(caught.message).toContain("格斗闪电鸟");
    const escaped = throwAt(emptyBirdPlay(), "fighter", NOW, 0.4);
    expect(escaped.outcome?.caught).toBe(false);
    expect(escaped.state).toMatchObject({
      revision: 1,
      balls: 2,
      caught: { zapdos: false, fighter: false },
      throws: { fighter: 1 },
      escapedInRow: { fighter: 1 },
      restUntil: NOW + BIRD_RULES.restMs.fighter,
    });
  });

  test("a thunderstorm makes Zapdos easier to catch and changes nothing else", () => {
    expect(birdChance("zapdos")).toBe(0.1);
    for (const weather of ["sun", "rain", "wind"]) expect(birdChance("zapdos", weather)).toBe(0.1);
    expect(birdChance("zapdos", "thunder")).toBeCloseTo(1 / 3);
    expect(birdChance("fighter")).toBe(0.4);
    expect(birdChance("fighter", "thunder")).toBe(0.4);
    expect(throwAt(emptyBirdPlay(), "zapdos", NOW, 0.2, "sun").outcome?.caught).toBe(false);
    expect(throwAt(emptyBirdPlay(), "zapdos", NOW, 0.2, "thunder").outcome?.caught).toBe(true);
  });

  test("a bird that keeps escaping is caught for certain on the next throw", () => {
    for (const bird of ["zapdos", "fighter"] as const) {
      let state = emptyBirdPlay();
      for (let i = 1; i < BIRD_RULES.pity[bird]; i++) {
        state = throwAt({ ...state, balls: 3 }, bird, NOW + i * H, 0.99).state;
        expect(state.caught[bird]).toBe(false);
        expect(state.escapedInRow[bird]).toBe(i);
      }
      const last = throwAt({ ...state, balls: 3 }, bird, NOW + 99 * H, 0.99);
      expect(last.outcome).toMatchObject({ bird, caught: true, guaranteed: true });
      expect(last.state.caught[bird]).toBe(true);
      expect(last.state.escapedInRow[bird]).toBe(0);
    }
  });

  test("an escaped bird rests first, and no ball may be thrown meanwhile", () => {
    const rest = BIRD_RULES.restMs.fighter;
    const escaped = throwAt(emptyBirdPlay(), "fighter").state;
    expect(birdResting(escaped, NOW + rest - 1)).toBe(true);
    expect(birdResting(escaped, NOW + rest)).toBe(false);
    expect(refusal(() => throwAt(escaped, "fighter", NOW + rest - 1)).code).toBe("BIRD_RESTING");
    expect(refusal(() => throwAt(escaped, "zapdos", NOW + rest - 1)).code).toBe("BIRD_RESTING");
    expect(throwAt(escaped, "fighter", NOW + rest, 0).outcome?.caught).toBe(true);
  });

  test("no ball, a caught bird: each is refused and the record stays as it was", () => {
    let state = emptyBirdPlay();
    for (let i = 0; i < 3; i++) state = throwAt(state, "fighter", NOW + i * H, 0.9).state;
    expect(state.balls).toBe(0);
    expect(state.escapedInRow.fighter).toBe(3);
    const before = JSON.stringify(state);
    expect(refusal(() => throwAt(state, "fighter", NOW + 99 * H)).code).toBe("NO_BALLS");
    expect(JSON.stringify(state)).toBe(before);
    const caught = throwAt(giftAt(state, NOW + 200 * H).state, "fighter", NOW + 200 * H, 0).state;
    expect(caught.caught.fighter).toBe(true);
    const caughtBefore = JSON.stringify(caught);
    expect(refusal(() => throwAt(caught, "fighter", NOW + 300 * H)).code).toBe("BIRD_CAUGHT");
    expect(JSON.stringify(caught)).toBe(caughtBefore);
  });

  test("actions never change the state they were given", () => {
    const state = emptyBirdPlay();
    const before = JSON.stringify(state);
    giftAt(state, NOW);
    throwAt(state, "fighter", NOW, 0.9);
    throwAt(state, "zapdos", NOW, 0.9);
    expect(JSON.stringify(state)).toBe(before);
  });

  test("a request built against an older record is refused", () => {
    const gifted = giftAt(state0(), NOW);
    const stale = refusal(() =>
      applyBirdPlay(
        gifted.state,
        { actionId: "0f1e2d3c-4b5a-4968-8777-66554433aabb", expectedRevision: 0, action: { op: "throw", bird: "fighter" } },
        NOW + 1000,
        { roll: always(0) },
      ),
    );
    expect(stale.code).toBe("BIRD_CONFLICT");
    expect(gifted.state.balls).toBe(4);
  });

  test("the log of throws keeps the latest twenty", () => {
    let state = emptyBirdPlay();
    for (let i = 0; i < 25; i++) {
      const fresh = { ...state, balls: 3, escapedInRow: { zapdos: 0, fighter: 0 }, restUntil: 0 };
      state = throwAt(fresh, "fighter", NOW + i * H).state;
    }
    expect(state.history).toHaveLength(20);
    expect(state.history[0]).toEqual({ at: NOW + 5 * H, bird: "fighter", caught: false });
    expect(state.throws.fighter).toBe(25);
    expect(state.escapedInRow.fighter).toBe(1);
  });
});

describe("where the wild birds live", () => {
  test("balls can be thrown from inside each bird's area and not from outside", () => {
    const { x, z, reach } = wildBirdHomes.zapdos;
    expect(birdInRange("zapdos", { x, z })).toBe(true);
    expect(birdInRange("zapdos", { x: x + reach, z })).toBe(true);
    expect(birdInRange("zapdos", { x, z: z + reach + 0.5 })).toBe(false);
    expect(birdInRange("zapdos", { x: 0, z: 0 })).toBe(false);
    const meadow = wildBirdHomes.fighter;
    expect(birdInRange("fighter", { x: meadow.x, z: meadow.z })).toBe(true);
    expect(birdInRange("fighter", { x: meadow.x + meadow.rx, z: meadow.z })).toBe(true);
    expect(birdInRange("fighter", { x: meadow.x, z: meadow.z + meadow.rz + 0.5 })).toBe(false);
    expect(birdInRange("fighter", { x, z })).toBe(false);
  });

  test("both birds become residents where they were caught, and only they need catching", () => {
    const wild = residents.island!.filter((r) => r.catchId);
    expect(wild.map((r) => [r.species, r.name, r.catchId])).toEqual([
      ["zapdos", "闪电鸟", "zapdos"],
      ["zapfist", "格斗闪电鸟", "fighter"],
    ]);
    for (const bird of wild) {
      expect(bird.unlockId).toBeUndefined();
      expect(birdInRange(bird.catchId!, bird.home)).toBe(true);
    }
    expect(residents.island!.find((r) => r.species === "zapdos")!.home.x).toBe(wildBirdHomes.zapdos.x + 1);
  });
});
