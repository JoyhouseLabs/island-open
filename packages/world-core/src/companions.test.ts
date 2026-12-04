import { describe, expect, test } from "vitest";
import type { Point } from "./index.js";
import { BIRD_RULES } from "@island/contracts";
import {
  COMPANION,
  ridingSpace,
  companionBeside,
  companionCaughtOut,
  companionPerch,
  companionSlot,
  companionSpeed,
  companionSpot,
  companionStep,
  isCompanion,
  residents,
  walkSpecs,
  type CompanionSlot,
} from "./index.js";

/** The record holds at most this many caught animals (see birds.test.ts). */
const CATCH_PARTY = BIRD_RULES.party;

/** Open ground south-west of the village, well clear of houses and the pond. */
const FIELD = { x: 20, z: 20 };
const open = (p: { x: number; z: number }) => walkSpecs.island.walkable(p.x, p.z);
const FACING = 0;

describe("companions: who walks with the player", () => {
  const island = residents.island!;
  test("any caught resident of the main island walks with the player; nobody uncaught does", () => {
    const caught = ["zapdos", "tuantuan", "fighter"];
    expect(island.filter((r) => isCompanion(r, caught)).map((r) => r.name)).toEqual(["团团", "闪电鸟", "格斗闪电鸟"]);
    expect(island.filter((r) => !isCompanion(r, caught))).toHaveLength(island.length - 3);
    expect(island.filter((r) => isCompanion(r, []))).toHaveLength(0);
    // Every one of them can be: each has an id of its own in the record.
    expect(new Set(island.map((r) => r.catchId)).size).toBe(island.length);
    for (const r of island)
      expect(island.filter((o) => isCompanion(o, [r.catchId!])).map((o) => o.name)).toEqual([r.name]);
    // No other scene has one: catching is the main island's.
    for (const [scene, list] of Object.entries(residents))
      if (scene !== "island") expect(list!.filter((r) => isCompanion(r, caught))).toHaveLength(0);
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
  test("uses the current scene when the predicted landing is outside its terrain", () => {
    const player = { x: 1000, z: 1000 };
    const walkable = (p: Point) => Math.abs(p.x - player.x) <= 1 && Math.abs(p.z - player.z) <= 1;
    const step = companionStep(
      { x: player.x, z: player.z - 10 },
      player,
      0,
      0,
      { x: 0, z: 20 },
      false,
      companionSlot(0),
      [],
      walkable,
    );
    expect(step.kind).toBe("fly");
    if (step.kind !== "fly") return;
    expect(walkable(step.to)).toBe(true);
    expect(step.to).not.toEqual(player);
  });
});

describe("companions: two of them", () => {
  const heel = (side: number): CompanionSlot => ({ side: side as -1 | 1, out: COMPANION.walkUp });
  const far = (side: number, others: Point[] = []) =>
    companionStep({ x: FIELD.x + 9, z: FIELD.z }, FIELD, 0, FACING, { x: 0, z: 0 }, false, heel(side), others);
  const near = (side: number, others: Point[] = []) =>
    companionStep({ x: FIELD.x + 4, z: FIELD.z }, FIELD, 0, FACING, { x: 0, z: 0 }, true, heel(side), others);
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
    const step = companionStep({ x: FIELD.x + 4, z: FIELD.z }, FIELD, 0, FACING, { x: 0, z: 0 }, true, heel(-1), [taken]);
    expect(apart(goal(step), taken)).toBeGreaterThanOrEqual(COMPANION.shoulder - 1e-6);
    // Even when both are asked for the same side: the second must step aside.
    const sameSide = companionStep({ x: FIELD.x + 4, z: FIELD.z }, FIELD, 0, FACING, { x: 0, z: 0 }, true, heel(1), [taken]);
    expect(apart(goal(sameSide), taken)).toBeGreaterThanOrEqual(COMPANION.shoulder - 1e-6);
    expect(open(goal(sameSide))).toBe(true);
  });
  test("with a side offset, where it comes to rest is still behind the player and inside the band", () => {
    for (const facing of [0, 0.7, Math.PI, -2.4])
      for (const side of [-1, 1])
        for (const out of [COMPANION.landing, COMPANION.walkUp]) {
          const spot = companionBeside(FIELD, facing, out, side as -1 | 1);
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
  test("a home on walkable ground is its own waiting spot", () => {
    // Sent home, any caught animal waits where it always lived.
    for (const resident of residents.island!.filter((r) => isCompanion(r, [r.catchId!]))) {
      const spot = companionPerch(resident.home);
      expect(open(spot)).toBe(true);
      expect(spot).toEqual(resident.home);
    }
  });
});

describe("companions: a party of five", () => {
  const slots = [0, 1, 2, 3, 4].map(companionSlot);
  test("the first two keep to the heels, the next two a row behind, the fifth behind them all", () => {
    expect(slots.map((s) => s.side)).toEqual([-1, 1, -1, 1, 0]);
    expect(slots.map((s) => Math.round(s.out * 100))).toEqual([240, 240, 460, 460, 680]);
    // Never more than five: the record cannot hold a sixth.
    expect(CATCH_PARTY).toBe(5);
  });
  test("no two of the five places overlap, and all are behind the player on open ground", () => {
    for (const facing of [0, 0.7, Math.PI, -2.4]) {
      const places = slots.map((s) => companionBeside(FIELD, facing, s.out, s.side));
      const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
      for (const place of places) {
        expect(open(place)).toBe(true);
        const dx = place.x - FIELD.x,
          dz = place.z - FIELD.z;
        expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(COMPANION.beside);
        expect(dx * Math.sin(facing) + dz * Math.cos(facing)).toBeLessThanOrEqual(0.01);
      }
      for (let i = 0; i < places.length; i++)
        for (let j = i + 1; j < places.length; j++)
          expect(apart(places[i]!, places[j]!)).toBeGreaterThanOrEqual(COMPANION.shoulder - 1e-6);
    }
  });
  test("a place is one its companion reaches before stopping, and stays in", () => {
    for (const slot of slots) {
      // Left or right of the player, it is a little further than `out`.
      const rest = Math.hypot(slot.out, slot.side * COMPANION.shoulder);
      // To one side it is a little further out than `out`; straight behind, exactly `out`.
      expect(rest - (slot.out - (COMPANION.walkUp - COMPANION.beside))).toBeGreaterThan(0.15);
      expect(slot.out + (COMPANION.followFrom - COMPANION.walkUp) - rest).toBeGreaterThan(0.2);
    }
  });
  test("a further row stops and sets off by its own distance, not the front row's", () => {
    const tail = companionSlot(4);
    const at = (dx: number, walking: boolean) =>
      companionStep({ x: FIELD.x + dx, z: FIELD.z }, FIELD, 0, FACING, { x: 0, z: 0 }, walking, tail);
    // At 6.5 it is home: further from the player than the front row ever waits.
    expect(at(6.5, true).kind).toBe("wait");
    expect(at(6.9, false).kind).toBe("wait");
    expect(at(7.0, true).kind).toBe("walk");
    expect(at(7.6, false).kind).toBe("walk");
    // Hurrying, too, is measured from its own place: at 8 it only walks.
    expect(at(8, false).kind).toBe("walk");
    expect(at(10.5, false).kind).toBe("fly");
    // The front row is as it was.
    expect(companionCaughtOut(COMPANION.lost + 0.1, 0)).toBe(true);
    expect(companionCaughtOut(COMPANION.lost - 0.1, 0)).toBe(false);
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
    // An animal that cannot fly runs when behind: faster than a sprinting player, so it draws level.
    expect(trot * COMPANION.dash).toBeGreaterThan(sprint * 1.5);
    expect(COMPANION.dash).toBeLessThan(3);
  });
});

test("a flyer needs wing room and both riders always have walkable landing ground", () => {
  const trail = (x: number, z: number) => Math.abs(x) < 1 && z >= 0;
  expect(ridingSpace("glide", 0, 5, trail)).toBe(false);
  expect(ridingSpace("dash", 0, 5, trail)).toBe(true);
  expect(ridingSpace("dash", 0, 0, trail)).toBe(false);
  expect(ridingSpace("glide", 8, 5, () => true)).toBe(true);
  expect(ridingSpace("glide", 0, 0, (x, z) => x !== 0 || z !== 0)).toBe(false);
});
