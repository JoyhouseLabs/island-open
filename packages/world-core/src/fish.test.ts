import { describe, expect, test } from "vitest";
import {
  FISH_RULES,
  fishColors,
  outness,
  pondFish,
  type PondFish,
  scareFish,
  swimFish,
  turnToward,
} from "./index.js";

const pond = { rx: 20, rz: 15 };
/** One fish from a pond, put where a test wants it. */
function fishAt(x: number, z: number): PondFish {
  return { ...pondFish(5, pond)[0]!, x, z, heading: 0, darting: 0 };
}
const moved = (a: PondFish, x: number, z: number) =>
  Math.hypot(a.x - x, a.z - z);

describe("the fish of a pond", () => {
  test("are placed by seed: the same fish every time, spread over the water and apart from each other", () => {
    const pond1 = pondFish(20261204, pond),
      again = pondFish(20261204, pond);
    expect(again).toEqual(pond1);
    expect(pond1).toHaveLength(FISH_RULES.count);
    expect(pondFish(20261205, pond)).not.toEqual(pond1);
    expect(pond1.map((f) => f.color)).toEqual([...fishColors.keys()]);
    for (const f of pond1) {
      expect(outness(pond, f.x, f.z)).toBeLessThan(FISH_RULES.bank);
      expect(f.darting).toBe(0);
    }
    for (const [i, f] of pond1.entries())
      for (const other of pond1.slice(i + 1))
        expect(moved(f, other.x, other.z)).toBeGreaterThanOrEqual(
          FISH_RULES.spacing,
        );
    const headings = pond1.map((f) => f.heading);
    expect(new Set(headings).size).toBe(headings.length);
  });

  test("still get room between them in a pond too small to hold them all", () => {
    const small = { rx: 1.5, rz: 1.2 };
    const fish = pondFish(7, small);
    expect(fish.length).toBeGreaterThan(0);
    for (const f of fish)
      expect(outness(small, f.x, f.z)).toBeLessThan(FISH_RULES.bank);
    for (const [i, f] of fish.entries())
      for (const other of fish.slice(i + 1))
        expect(moved(f, other.x, other.z)).toBeGreaterThanOrEqual(1.2 / 4);
  });

  test("turn toward where they mean to go the short way round, by no more than asked", () => {
    expect(turnToward(0.1, 0.3, 5)).toBeCloseTo(0.3);
    expect(turnToward(0.1, 0.3, 0.05)).toBeCloseTo(0.15);
    expect(turnToward(0.1, 0.3, 0)).toBeCloseTo(0.1);
    // From just short of north round to just the other side of it, the short way.
    const round = turnToward(3.0, -3.0, 5);
    expect(
      Math.abs(Math.atan2(Math.sin(round + 3.0), Math.cos(round + 3.0))),
    ).toBeCloseTo(0);
    expect(Math.abs(round - 3.0)).toBeLessThan(0.5);
  });

  test("swim, at about their cruising speed, in the direction they face", () => {
    const fish = pondFish(1, pond),
      before = fish.map((f) => ({ x: f.x, z: f.z }));
    swimFish(fish, 0.05, pond, 10);
    for (const [i, f] of fish.entries()) {
      const d = moved(f, before[i]!.x, before[i]!.z);
      expect(d).toBeGreaterThan(FISH_RULES.cruise[0] * 0.8 * 0.05 - 1e-9);
      expect(d).toBeLessThan(FISH_RULES.cruise[1] * 1.2 * 0.05 + 1e-9);
    }
  });

  test("never leave the water, however long they swim or however long a frame takes", () => {
    for (const dt of [1 / 60, 0.1, 0.5, 3]) {
      const fish = pondFish(3, pond);
      for (let t = 0; t < 600; t += dt) {
        swimFish(fish, dt, pond, t);
        for (const f of fish) {
          expect(outness(pond, f.x, f.z)).toBeLessThan(FISH_RULES.wall);
          expect(Number.isFinite(f.x + f.z + f.heading)).toBe(true);
        }
      }
    }
  });

  test("do not jump across the pond on a frame that took long", () => {
    const whole = [fishAt(0, 0)],
      brief = [fishAt(0, 0)];
    swimFish(whole, 0.05, pond, 0);
    swimFish(brief, 3, pond, 0);
    expect(moved(brief[0]!, 0, 0)).toBeLessThanOrEqual(
      moved(whole[0]!, 0, 0) * 2 + 1e-9,
    );
  });

  test("a tap on the water scares the fish near it into darting away, and only them", () => {
    const fish = [
      fishAt(0, 0),
      fishAt(15, 0),
      fishAt(0, FISH_RULES.scareRadius + 0.5),
    ];
    expect(scareFish(fish, 1, 0)).toBe(1);
    expect(fish[0]!.darting).toBe(FISH_RULES.dart.seconds);
    // Away from the tap: toward −x.
    expect(Math.sin(fish[0]!.heading)).toBeLessThan(-0.99);
    expect(fish.slice(1).map((f) => [f.heading, f.darting])).toEqual([
      [0, 0],
      [0, 0],
    ]);
  });

  test("dart fast for as long as the dart lasts, then cruise again", () => {
    const darting = [fishAt(0, 0)],
      cruising = [fishAt(0, 0)];
    scareFish(darting, 0, 0);
    swimFish(darting, 0.1, pond, 20);
    swimFish(cruising, 0.1, pond, 20);
    const burst = moved(darting[0]!, 0, 0),
      glide = moved(cruising[0]!, 0, 0);
    expect(burst).toBeCloseTo(FISH_RULES.dart.speed * 0.1, 5);
    expect(glide).toBeLessThan(burst / 3);
    for (let t = 0; t < FISH_RULES.dart.seconds + 0.5; t += 0.05)
      swimFish(darting, 0.05, pond, t);
    expect(darting[0]!.darting).toBe(0);
    const { x, z } = darting[0]!;
    swimFish(darting, 0.1, pond, 30);
    expect(moved(darting[0]!, x, z)).toBeLessThan(
      FISH_RULES.cruise[1] * 1.2 * 0.1 + 1e-9,
    );
  });

  test("a fish darting into the bank is not stuck there: the dart ends and it swims back out", () => {
    const small = { rx: 9, rz: 7 };
    // Almost at the east wall, darting straight into it.
    const fish = [
      {
        ...fishAt(0, 0),
        x: 0.95 * small.rx,
        z: 0,
        heading: Math.PI / 2,
        darting: FISH_RULES.dart.seconds,
      },
    ];
    for (let t = 0; t < 1.5; t += 0.05) swimFish(fish, 0.05, small, t);
    expect(outness(small, fish[0]!.x, fish[0]!.z)).toBeLessThan(
      FISH_RULES.wall,
    );
    expect(fish[0]!.darting).toBe(0);
    const { x, z } = fish[0]!;
    swimFish(fish, 0.1, small, 2);
    expect(moved(fish[0]!, x, z)).toBeGreaterThan(
      FISH_RULES.cruise[0] * 0.8 * 0.1 - 1e-9,
    );
  });
});
