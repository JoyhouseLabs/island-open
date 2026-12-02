import { describe, expect, test } from "vitest";
import {
  BIRD_RULES,
  birdPlaySchema,
  type BirdAction,
  type BirdPlay,
  type BirdPlayV1,
} from "@island/contracts";
import {
  BirdRuleError,
  applyBirdPlay,
  birdChance,
  birdGiftDay,
  birdGiftReady,
  birdInRange,
  birdResting,
  CATCH,
  catchTarget,
  catchTargets,
  caughtResidentNames,
  emptyBirdPlay,
  isCaught,
  isWildCatch,
  readBirdPlay,
  residents,
  upgradeBirdPlay,
  wildBirdHomes,
} from "./index.js";

/** Noon in Beijing. */
const NOW = Date.parse("2026-11-26T04:00:00Z");
const H = 3_600_000;
const always =
  (value: number) =>
  () =>
    value;
const ID = "0f1e2d3c-4b5a-4968-8777-66554433aabb";
/** An action against the record's current revision, as the client would send it. */
const act = (
  state: BirdPlay,
  action: BirdAction,
  now = NOW,
  roll?: number,
  weather?: string,
) =>
  applyBirdPlay(
    state,
    { actionId: ID, expectedRevision: state.revision, action },
    now,
    roll === undefined ? {} : { roll: always(roll), weather },
  );
/** A throw at `target`; `roll` 0.9 misses anyone but by pity. */
const throwAt = (state: BirdPlay, target: string, now = NOW, roll = 0.9, weather?: string) =>
  act(state, { op: "throw", target }, now, roll, weather);
const giftAt = (state: BirdPlay, now = NOW) => act(state, { op: "gift" }, now);
const release = (state: BirdPlay, target: string, now = NOW) => act(state, { op: "release", target }, now);
/** With balls again: the clock is not what a test is about. */
const armed = (state: BirdPlay): BirdPlay => ({ ...state, balls: 3, restUntil: {} });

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

describe("catching: the record", () => {
  test("a new island starts with three balls and nobody caught", () => {
    expect(emptyBirdPlay()).toEqual({
      version: 2,
      revision: 0,
      balls: 3,
      caught: [],
      throws: {},
      escapedInRow: {},
      restUntil: {},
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

  test("actions never change the state they were given", () => {
    const state = emptyBirdPlay();
    const before = JSON.stringify(state);
    giftAt(state, NOW);
    throwAt(state, "fighter", NOW, 0.9);
    throwAt(state, "tuantuan", NOW, 0.9);
    expect(JSON.stringify(state)).toBe(before);
  });

  test("a request built against an older record is refused", () => {
    const gifted = giftAt(state0(), NOW);
    const stale = refusal(() =>
      applyBirdPlay(
        gifted.state,
        { actionId: ID, expectedRevision: 0, action: { op: "throw", target: "fighter" } },
        NOW + 1000,
        { roll: always(0) },
      ),
    );
    expect(stale.code).toBe("BIRD_CONFLICT");
    expect(gifted.state.balls).toBe(4);
  });

  test("the log of throws keeps the latest twenty", () => {
    let state = emptyBirdPlay();
    // Forgiveness is kept out of the way: this is about the length of the log.
    for (let i = 0; i < 25; i++)
      state = throwAt({ ...state, balls: 3, escapedInRow: {} }, "fighter", NOW + i * H).state;
    expect(state.history).toHaveLength(20);
    expect(state.history[0]).toEqual({ at: NOW + 5 * H, target: "fighter", caught: false });
    expect(state.throws.fighter).toBe(25);
    expect(state.escapedInRow.fighter).toBe(1);
  });
});

describe("catching: throws", () => {
  test("the rolled number decides a throw, and the record says how", () => {
    const caught = throwAt(emptyBirdPlay(), "fighter", NOW, 0.39);
    expect(caught.outcome).toEqual({ target: "fighter", caught: true, roll: 0.39, chance: 0.4, guaranteed: false });
    expect(caught.state).toMatchObject({
      revision: 1,
      balls: 2,
      caught: ["fighter"],
      throws: { fighter: 1 },
      escapedInRow: { fighter: 0 },
      restUntil: {},
      history: [{ at: NOW, target: "fighter", caught: true }],
    });
    expect(caught.message).toContain("格斗闪电鸟");
    const escaped = throwAt(emptyBirdPlay(), "fighter", NOW, 0.4);
    expect(escaped.outcome?.caught).toBe(false);
    expect(escaped.state).toMatchObject({
      revision: 1,
      balls: 2,
      caught: [],
      throws: { fighter: 1 },
      escapedInRow: { fighter: 1 },
      restUntil: { fighter: NOW + BIRD_RULES.restMs.fighter },
    });
  });

  test("a resident is easier than either bird, and says so in words that fit it", () => {
    expect(birdChance("tuantuan")).toBe(BIRD_RULES.chance.resident);
    expect(birdChance("tuantuan", "thunder")).toBe(BIRD_RULES.chance.resident);
    const caught = throwAt(emptyBirdPlay(), "tuantuan", NOW, 0.55);
    expect(caught.outcome).toEqual({
      target: "tuantuan",
      caught: true,
      roll: 0.55,
      chance: BIRD_RULES.chance.resident,
      guaranteed: false,
    });
    expect(caught.message).toBe("团团被你收服啦！从现在起它会一直跟着你走。");
    const escaped = throwAt(emptyBirdPlay(), "tuantuan", NOW, 0.7);
    expect(escaped.outcome?.caught).toBe(false);
    expect(escaped.message).toBe("团团从球里钻了出来，跑开了。再试一次吧。");
    expect(escaped.state.restUntil.tuantuan).toBe(NOW + BIRD_RULES.restMs.resident);
    // Catching it again is refused, in words for an animal that walks.
    expect(refusal(() => throwAt(caught.state, "tuantuan", NOW + H)).code).toBe("BIRD_CAUGHT");
    expect(refusal(() => throwAt(caught.state, "tuantuan", NOW + H)).message).toBe("团团已经跟着你啦。");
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

  test("an animal that keeps escaping is caught for certain on the next throw", () => {
    for (const [target, pity] of [
      ["zapdos", 6],
      ["fighter", 5],
      ["tuantuan", 3],
    ] as const) {
      expect(BIRD_RULES.pity[target === "tuantuan" ? "resident" : target]).toBe(pity);
      let state = emptyBirdPlay();
      for (let i = 1; i < pity; i++) {
        state = throwAt(armed(state), target, NOW + i * H, 0.99).state;
        expect(isCaught(state, target)).toBe(false);
        expect(state.escapedInRow[target]).toBe(i);
      }
      const last = throwAt(armed(state), target, NOW + 99 * H, 0.99);
      expect(last.outcome).toMatchObject({ target, caught: true, guaranteed: true });
      expect(isCaught(last.state, target)).toBe(true);
      expect(last.state.escapedInRow[target]).toBe(0);
    }
  });

  test("an escaped animal rests first: another may be thrown at meanwhile", () => {
    const rest = BIRD_RULES.restMs.fighter;
    const escaped = throwAt(emptyBirdPlay(), "fighter").state;
    expect(birdResting(escaped, NOW + rest - 1, "fighter")).toBe(true);
    expect(birdResting(escaped, NOW + rest, "fighter")).toBe(false);
    expect(birdResting(escaped, NOW + rest - 1, "tuantuan")).toBe(false);
    expect(birdResting(escaped, NOW + rest - 1)).toBe(true);
    expect(birdResting(escaped, NOW + rest)).toBe(false);
    expect(refusal(() => throwAt(escaped, "fighter", NOW + rest - 1)).code).toBe("BIRD_RESTING");
    // The old rule — both birds rested together — is gone: the summit is open.
    expect(throwAt(escaped, "zapdos", NOW + rest - 1, 0).outcome?.caught).toBe(true);
    expect(throwAt(armed(escaped), "fighter", NOW + rest, 0).outcome?.caught).toBe(true);
  });

  test("no ball, an unknown target: each is refused and the record stays as it was", () => {
    let state = emptyBirdPlay();
    for (let i = 0; i < 3; i++) state = throwAt(state, "fighter", NOW + i * H, 0.9).state;
    expect(state.balls).toBe(0);
    expect(state.escapedInRow.fighter).toBe(3);
    const before = JSON.stringify(state);
    expect(refusal(() => throwAt(state, "fighter", NOW + 99 * H)).code).toBe("NO_BALLS");
    // Well-formed, but nobody on the island stands for it.
    expect(refusal(() => throwAt(state, "mewtwo", NOW + 99 * H)).code).toBe("BIRD_UNKNOWN");
    expect(JSON.stringify(state)).toBe(before);
    expect(throwAt(giftAt(state, NOW + 200 * H).state, "fighter", NOW + 200 * H, 0).state.caught).toEqual(["fighter"]);
  });
});

describe("catching: a party of five, and letting one go", () => {
  /** Catches `n` animals, one after another, each on the first ball. */
  const party = (n: number): BirdPlay => {
    let state = emptyBirdPlay();
    for (const id of ["tuantuan", "gaogao", "fangfang", "pikachu", "leafeon", "vaporeon"].slice(0, n))
      state = throwAt(armed(state), id, NOW, 0).state;
    return state;
  };

  test("caught animals are remembered in the order they were caught", () => {
    expect(party(3).caught).toEqual(["tuantuan", "gaogao", "fangfang"]);
    expect(caughtResidentNames(party(3))).toEqual(["团团", "高高", "方方"]);
    expect(isCaught(party(3), "gaogao")).toBe(true);
    expect(isCaught(party(3), "leafeon")).toBe(false);
  });

  test("a sixth is refused before a ball is spent, and said in terms of the party", () => {
    const full = { ...party(5), balls: 3 };
    const before = JSON.stringify(full);
    const why = refusal(() => throwAt(full, "vaporeon", NOW));
    expect(why.code).toBe("PARTY_FULL");
    expect(why.message).toContain("5");
    expect(why.message).toContain("放生");
    expect(JSON.stringify(full)).toBe(before);
    // Still refused when a throw at a caught one would be refused anyway: no ball leaves.
    expect(refusal(() => throwAt(full, "tuantuan", NOW)).code).toBe("BIRD_CAUGHT");
  });

  test("releasing one makes room, keeps the others' order, and costs no ball", () => {
    const full = { ...party(5), balls: 3 };
    const freed = release(full, "gaogao", NOW + H);
    expect(freed.state.caught).toEqual(["tuantuan", "fangfang", "pikachu", "leafeon"]);
    expect(freed.state.balls).toBe(3);
    expect(freed.state.revision).toBe(full.revision + 1);
    expect(freed.state.throws.gaogao).toBe(1);
    expect(freed.outcome).toBeUndefined();
    expect(freed.message).toBe("高高回到了原来的家，又在岛上自在地散步。以后想它了，可以再收服。");
    // The same request does not act twice.
    expect(refusal(() => release(freed.state, "gaogao")).code).toBe("NOT_CAUGHT");
    // Room for one more; the one let go can be caught again later.
    const again = throwAt(freed.state, "vaporeon", NOW + 2 * H, 0).state;
    expect(again.caught).toEqual(["tuantuan", "fangfang", "pikachu", "leafeon", "vaporeon"]);
    expect(refusal(() => throwAt(again, "gaogao", NOW + 3 * H)).code).toBe("PARTY_FULL");
    const back = release(again, "vaporeon", NOW + 4 * H).state;
    expect(throwAt(back, "gaogao", NOW + 5 * H, 0).state.caught).toEqual(["tuantuan", "fangfang", "pikachu", "leafeon", "gaogao"]);
  });

  test("letting one go clears its escapes and rest, and a wild bird goes back to being wild", () => {
    let state = throwAt(emptyBirdPlay(), "zapdos", NOW, 0.99).state;
    expect(state.escapedInRow.zapdos).toBe(1);
    state = throwAt(armed(state), "zapdos", NOW + H, 0).state;
    expect(isCaught(state, "zapdos")).toBe(true);
    const freed = release(state, "zapdos", NOW + 2 * H);
    expect(freed.message).toBe("闪电鸟飞回了山顶，又是一只野鸟了。");
    expect(freed.state.caught).toEqual([]);
    expect(freed.state.escapedInRow.zapdos).toBeUndefined();
    expect(freed.state.restUntil.zapdos).toBeUndefined();
    expect(birdResting(freed.state, NOW, "zapdos")).toBe(false);
    // Its throws stay counted: the log is a history, not a tally of the party.
    expect(freed.state.throws.zapdos).toBe(2);
    expect(freed.state.history).toHaveLength(2);
    const caught = throwAt(freed.state, "fighter", NOW + 3 * H, 0).state;
    expect(release(caught, "fighter", NOW + 4 * H).message).toBe("格斗闪电鸟跑回了风眠草地，又是一只野鸟了。");
  });

  test("nobody is let go who was not caught, and the record says nothing changed", () => {
    const state = party(2);
    const before = JSON.stringify(state);
    expect(refusal(() => release(state, "pikachu")).code).toBe("NOT_CAUGHT");
    expect(refusal(() => release(state, "mewtwo")).code).toBe("BIRD_UNKNOWN");
    expect(JSON.stringify(state)).toBe(before);
  });

  test("a record the schema accepts: at most five, each once", () => {
    expect(birdPlaySchema.safeParse(party(5)).success).toBe(true);
    expect(birdPlaySchema.safeParse({ ...party(5), caught: [...party(5).caught, "vaporeon"] }).success).toBe(false);
    expect(birdPlaySchema.safeParse({ ...party(2), caught: ["tuantuan", "tuantuan"] }).success).toBe(false);
  });
});

describe("who can be caught, and from where", () => {
  test("every named resident of the main island, and nobody elsewhere", () => {
    expect(catchTargets.map((t) => [t.id, t.resident.name, t.wild])).toEqual([
      ["tuantuan", "团团", false],
      ["gaogao", "高高", false],
      ["fengshao", "风哨", false],
      ["vaporeon", "水伊布", false],
      ["fangfang", "方方", false],
      ["pikachu", "皮卡丘", false],
      ["sylveon", "仙子伊布", false],
      ["leafeon", "叶子伊布", false],
      ["zapdos", "闪电鸟", true],
      ["fighter", "格斗闪电鸟", true],
    ]);
    expect(new Set(catchTargets.map((t) => t.id)).size).toBe(catchTargets.length);
    expect(residents.island!.every((r) => r.catchId)).toBe(true);
    for (const [scene, list] of Object.entries(residents))
      if (scene !== "island") expect(list!.some((r) => r.catchId)).toBe(false);
    expect(isWildCatch("zapdos")).toBe(true);
    expect(isWildCatch("pikachu")).toBe(false);
    expect(isWildCatch("mewtwo")).toBe(false);
    expect(catchTarget("mewtwo")).toBeUndefined();
  });

  test("balls can be thrown from inside each wild bird's area and not from outside", () => {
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

  test("for a resident the server takes in the whole area it can wander to, and no more", () => {
    for (const { id, resident, wild } of catchTargets) {
      if (wild) continue;
      const { x, z, r } = resident.home;
      // At home, and as far out as a favourite flower or a chat may have taken it, with the player beside it.
      expect(birdInRange(id, { x, z })).toBe(true);
      expect(birdInRange(id, { x: x + r + 14, z })).toBe(true);
      expect(birdInRange(id, { x: x + r + CATCH.roam - 0.5, z })).toBe(true);
      expect(birdInRange(id, { x: x + r + CATCH.roam + 0.5, z })).toBe(false);
      expect(birdInRange(id, { x, z: z - r - CATCH.roam - 0.5 })).toBe(false);
    }
    expect(CATCH.near).toBeLessThan(CATCH.roam);
    // Nobody to throw at: nowhere is close.
    expect(birdInRange("mewtwo", { x: 0, z: 0 })).toBe(false);
  });
});

describe("records written before every animal could be caught", () => {
  const old: BirdPlayV1 = {
    version: 1,
    revision: 7,
    balls: 2,
    caught: { zapdos: true, fighter: true },
    throws: { zapdos: 4, fighter: 2 },
    escapedInRow: { zapdos: 0, fighter: 0 },
    restUntil: 0,
    giftDay: "2026-11-25",
    history: [
      { at: 1, bird: "fighter", caught: false },
      { at: 2, bird: "fighter", caught: true },
      { at: 3, bird: "zapdos", caught: false },
      { at: 4, bird: "zapdos", caught: true },
    ],
  };

  test("keeps balls, the day's gift and every count, with the birds in the order the log remembers", () => {
    const up = upgradeBirdPlay(old);
    expect(up).toEqual({
      version: 2,
      revision: 7,
      balls: 2,
      caught: ["fighter", "zapdos"],
      throws: { zapdos: 4, fighter: 2 },
      escapedInRow: { zapdos: 0, fighter: 0 },
      restUntil: {},
      giftDay: "2026-11-25",
      history: [
        { at: 1, target: "fighter", caught: false },
        { at: 2, target: "fighter", caught: true },
        { at: 3, target: "zapdos", caught: false },
        { at: 4, target: "zapdos", caught: true },
      ],
    });
    expect(old.version).toBe(1);
    expect(old.history[0]).toEqual({ at: 1, bird: "fighter", caught: false });
  });

  test("birds caught before the log began are kept too, and an unfinished rest fades out", () => {
    const up = upgradeBirdPlay({
      ...old,
      caught: { zapdos: true, fighter: false },
      history: [],
      restUntil: 99_999,
    });
    expect(up.caught).toEqual(["zapdos"]);
    expect(up.restUntil).toEqual({ zapdos: 99_999, fighter: 99_999 });
  });

  test("a current record passes through unchanged", () => {
    const now = throwAt(emptyBirdPlay(), "tuantuan", NOW, 0).state;
    expect(upgradeBirdPlay(now)).toBe(now);
  });

  test("reads either version, and refuses anything else", () => {
    expect(readBirdPlay(old)).toEqual(upgradeBirdPlay(old));
    expect(readBirdPlay(old).version).toBe(2);
    expect(readBirdPlay(emptyBirdPlay())).toEqual(emptyBirdPlay());
    expect(readBirdPlay(JSON.parse(JSON.stringify(old)))).toEqual(upgradeBirdPlay(old));
    for (const bad of [{ ...old, version: 3 }, { ...old, stars: 1 }, { version: 2 }, null, "x"])
      expect(() => readBirdPlay(bad)).toThrow();
    // An upgraded record is a valid current one: the next action is applied to it.
    const up = readBirdPlay(old);
    expect(throwAt(armed(up), "tuantuan", NOW, 0).state.caught).toEqual(["fighter", "zapdos", "tuantuan"]);
  });
});
