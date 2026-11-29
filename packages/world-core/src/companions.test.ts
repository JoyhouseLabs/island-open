import { describe, expect, test } from "vitest";
import type { Point } from "./index.js";
import {
  COMPANION,
  companionBeside,
  companionCaughtOut,
  companionPerch,
  companionSpeed,
  companionSpot,
  companionStep,
  isCompanion,
  residents,
  walkSpecs,
} from "./index.js";

/** Open ground south-west of the village, well clear of houses and the pond. */
const FIELD = { x: 20, z: 20 };
const open = (p: { x: number; z: number }) => walkSpecs.island.walkable(p.x, p.z);
const FACING = 0;

describe("companions: who walks with the player", () => {
  test("only the two caught birds are companions", () => {
    const companions = residents.island!.filter(isCompanion);
    expect(companions.map((r) => r.name)).toEqual(["闪电鸟", "格斗闪电鸟"]);
    expect(residents.island!.filter((r) => !isCompanion(r))).toHaveLength(
      residents.island!.length - 2,
    );
    // No other scene has one: the birds live on the main island alone.
    for (const [scene, list] of Object.entries(residents))
      if (scene !== "island") expect(list!.filter(isCompanion)).toHaveLength(0);
  });
});

describe("companions: walk, wait or fly", () => {
  const step = (dx: number, stuck = 0) => companionStep({ x: FIELD.x + dx, z: FIELD.z }, FIELD, stuck, FACING);

  test("waits when it is beside the player", () => {
    expect(step(0)).toEqual({ kind: "wait", face: FIELD });
    expect(step(COMPANION.beside)).toMatchObject({ kind: "wait" });
  });
  test("walks when it has dropped behind, and keeps walking until it is close", () => {
    // In the band between the two distances it is already on its way.
    expect(step(COMPANION.followFrom + 0.1)).toMatchObject({ kind: "walk" });
    expect(step(COMPANION.lost - 0.1)).toMatchObject({ kind: "walk" });
  });
  test("flies when far behind, or held up for a moment while behind", () => {
    expect(step(COMPANION.lost + 0.1)).toMatchObject({ kind: "fly" });
    expect(step(5, COMPANION.stuckFor + 0.1)).toMatchObject({ kind: "fly" });
    // Held up, but already beside the player: it only waits.
    expect(companionCaughtOut(2, 99)).toBe(false);
    expect(companionCaughtOut(COMPANION.followFrom + 0.5, 0)).toBe(false);
    expect(companionCaughtOut(COMPANION.lost, COMPANION.stuckFor)).toBe(false);
  });
  test("the band is wide enough that a bird at the edge does not stop and start", () => {
    expect(COMPANION.followFrom - COMPANION.beside).toBeGreaterThanOrEqual(0.5);
  });
  test("stops and starts at different distances: a bird at the player's heels does not stutter", () => {
    const at = (dx: number, walking: boolean) =>
      companionStep({ x: FIELD.x + dx, z: FIELD.z }, FIELD, 0, FACING, { x: 0, z: 0 }, walking);
    // Between the two distances, a walking bird keeps walking and a waiting one keeps waiting.
    const mid = (COMPANION.beside + COMPANION.followFrom) / 2;
    expect(at(mid, true).kind).toBe("walk");
    expect(at(mid, false).kind).toBe("wait");
    // Outside them, the distance decides whatever it was doing.
    expect(at(COMPANION.beside - 0.1, true).kind).toBe("wait");
    expect(at(COMPANION.followFrom + 0.1, false).kind).toBe("walk");
  });
  test("where it walks to is a spot it will not have given up before reaching", () => {
    // The walk-up point lies further out than the distance at which it stops.
    expect(COMPANION.walkUp).toBeGreaterThan(COMPANION.beside);
    const spot = companionBeside(FIELD, FACING, COMPANION.walkUp);
    expect(spot).toEqual({ x: FIELD.x, z: FIELD.z - COMPANION.walkUp });
  });
  test("a walking bird does not aim ahead of a moving player", () => {
    // Aiming ahead only puts its goal further from it: it is behind them.
    const behind = { x: FIELD.x + 4, z: FIELD.z };
    const still = companionStep(behind, FIELD, 0, FACING, { x: 0, z: 0 }, true),
      moving = companionStep(behind, FIELD, 0, FACING, { x: 0, z: 8 }, true);
    if (still.kind !== "walk" || moving.kind !== "walk")
      throw new Error(`both should walk, got ${still.kind} and ${moving.kind}`);
    expect(moving.to).toEqual(still.to);
  });
  test("a flying bird aims ahead of a player on the move", () => {
    const far = { x: FIELD.x + 9, z: FIELD.z };
    const still = companionStep(far, FIELD, 0, FACING),
      moving = companionStep(far, FIELD, 0, FACING, { x: 0, z: 8 });
    if (still.kind !== "fly" || moving.kind !== "fly")
      throw new Error(`both should fly, got ${still.kind} and ${moving.kind}`);
    // Ahead in the direction of travel: a larger z than when the player stood still.
    expect(moving.to.z).toBeGreaterThan(still.to.z);
    expect(moving.to.z - still.to.z).toBeGreaterThan(4);
  });
});

describe("companions: two of them", () => {
  const far = (side: number, others: Point[] = []) =>
    companionStep({ x: FIELD.x + 9, z: FIELD.z }, FIELD, 0, FACING, { x: 0, z: 0 }, false, side, others);
  const near = (side: number, others: Point[] = []) =>
    companionStep({ x: FIELD.x + 4, z: FIELD.z }, FIELD, 0, FACING, { x: 0, z: 0 }, true, side, others);
  const goal = (step: ReturnType<typeof companionStep>) => {
    if (step.kind === "wait") throw new Error("expected it to move");
    return step.to;
  };
  const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

  test("two birds headed for the player do not choose the same spot", () => {
    // Both far behind, neither yet told where the other is: they keep to
    // opposite heels, so their goals differ from the start.
    for (const step of [far, near])
      for (const side of [-1, 1]) {
        const left = goal(step(-1)),
          right = goal(step(1));
        expect(apart(left, right)).toBeGreaterThanOrEqual(COMPANION.shoulder * 2 - 0.01);
        // Each is on its own side of the player: opposite signs along the left-right axis.
        expect(Math.sign(left.x - FIELD.x)).toBe(-Math.sign(right.x - FIELD.x));
        // And the one asked for is the one on the asked-for side.
        const mine = goal(step(side));
        expect(Math.sign(mine.x - FIELD.x)).toBe(side);
      }
  });
  test("a spot another companion already stands in is not chosen", () => {
    // The right-hand bird is already at its place; the left-hand one is
    // asked where to go with that place marked as taken.
    const taken = goal(near(1));
    const step = companionStep({ x: FIELD.x + 4, z: FIELD.z }, FIELD, 0, FACING, { x: 0, z: 0 }, true, -1, [taken]);
    expect(apart(goal(step), taken)).toBeGreaterThanOrEqual(COMPANION.shoulder - 1e-6);
    // Even when both are asked for the same side: the second must step aside.
    const sameSide = companionStep({ x: FIELD.x + 4, z: FIELD.z }, FIELD, 0, FACING, { x: 0, z: 0 }, true, 1, [taken]);
    expect(apart(goal(sameSide), taken)).toBeGreaterThanOrEqual(COMPANION.shoulder - 1e-6);
    expect(open(goal(sameSide))).toBe(true);
  });
  test("with a side offset, where it comes to rest is still behind the player and inside the band", () => {
    for (const facing of [0, 0.7, Math.PI, -2.4])
      for (const side of [-1, 1])
        for (const out of [COMPANION.landing, COMPANION.walkUp]) {
          const spot = companionBeside(FIELD, facing, out, side);
          expect(open(spot)).toBe(true);
          const dx = spot.x - FIELD.x,
            dz = spot.z - FIELD.z;
          // Not on the player's feet.
          expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(COMPANION.beside);
          // Behind them: no part of it is in front.
          expect(dx * Math.sin(facing) + dz * Math.cos(facing)).toBeLessThanOrEqual(0.01);
          // Near enough that it will not set off again at once.
          expect(Math.hypot(dx, dz)).toBeLessThanOrEqual(COMPANION.followFrom + 0.01);
        }
  });
  test("the resting place is one the bird will reach before stopping, and stay in", () => {
    // Further out than where it stops walking (so it gets there) and nearer
    // than where it would set off again (so it stays) — with room to spare
    // either side, so that a slow frame cannot tip it over an edge.
    const rest = Math.hypot(COMPANION.walkUp, COMPANION.shoulder);
    expect(rest - COMPANION.beside).toBeGreaterThan(0.4);
    expect(COMPANION.followFrom - rest).toBeGreaterThan(0.2);
    // Landing from a flight leaves it in that same place.
    expect(COMPANION.landing).toBe(COMPANION.walkUp);
  });
});

describe("companions: where it comes to rest", () => {
  test("behind the player, opposite the way they face, and clear of their feet", () => {
    for (const facing of [0, 0.7, Math.PI, -2.4])
      for (const out of [COMPANION.landing, COMPANION.walkUp]) {
        const spot = companionBeside(FIELD, facing, out);
        expect(open(spot)).toBe(true);
        const dx = spot.x - FIELD.x,
          dz = spot.z - FIELD.z;
        expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(COMPANION.beside);
        expect(dx * Math.sin(facing) + dz * Math.cos(facing)).toBeLessThanOrEqual(0.01);
      }
  });
  test("never lands inside a house", () => {
    for (const b of [
      { x: -28, z: 7 },
      { x: -48, z: 24 },
      { x: -9, z: 25 },
      { x: -80, z: 3 },
      { x: 72, z: 6 },
    ])
      for (const [ox, oz] of [
        [0, 12],
        [12, 0],
        [0, -12],
        [-12, 0],
      ]) {
        const player = { x: b.x + ox!, z: b.z + oz! };
        const spot = companionBeside(player, Math.atan2(-ox!, -oz!), COMPANION.landing);
        expect(open(spot)).toBe(true);
        expect(Math.hypot(spot.x - player.x, spot.z - player.z)).toBeGreaterThanOrEqual(COMPANION.beside);
      }
  });
  test("finds ground beside a wanted spot that is itself blocked", () => {
    const door = { x: -28, z: 18 };
    expect(open(door)).toBe(true);
    const inside = { x: -28, z: 7 };
    expect(open(inside)).toBe(false);
    const spot = companionSpot(door, inside, 0);
    expect(open(spot)).toBe(true);
    expect(Math.hypot(spot.x - door.x, spot.z - door.z)).toBeLessThan(COMPANION.lost);
  });
  test("a perch on walkable ground is its own waiting spot", () => {
    for (const bird of residents.island!.filter(isCompanion)) {
      const spot = companionPerch(bird.home);
      expect(open(spot)).toBe(true);
      expect(spot).toEqual(bird.home);
    }
  });
});

describe("companions: pace", () => {
  test("trots a little quicker than a walking player, and far slower than a sprint", () => {
    const walk = 6,
      sprint = walk * 1.7,
      trot = companionSpeed(walk);
    expect(trot).toBeGreaterThan(walk);
    expect(trot / walk).toBeLessThan(1.5);
    expect(trot).toBeLessThan(sprint);
  });
});
