/**
 * Companions: a caught animal no longer keeps to a home. It walks with the
 * player wherever they go, and can be told to wait where it used to live
 * instead. The rules here are pure — whether to walk, wait or hurry, and
 * where to — so they can be rehearsed frame by frame without a scene.
 */
import type { Point } from "./index.js";
import { walkSpecs } from "./walk.js";

export const COMPANION = {
  /** How much quicker the player steps while an animal's greeting lasts
   *  (see a species' `behavior.greeting` for who greets that way, and for how long). */
  greetingSpeed: 1.5,
  /** A waiting companion sets off again once it is further from its place than this. */
  followFrom: 3.1,
  /** A walking companion only stops once it is this close to the player. Further in than
   *  `followFrom`, so that one at the player's heels — where the distance
   *  rises and falls as they step along — does not stop and start every frame. */
  beside: 2.2,
  /** This far behind its place it hurries the rest of the way: a bird flies, another runs. */
  lost: 6,
  /** Seconds the ground must be in its way — steps only possible by sliding
   *  along something — before a companion that is behind hurries to catch up. */
  stuckFor: 1.2,
  /** How long a catch-up flight lasts, in seconds. */
  flight: 0.9,
  /**
   * Where the first two come to rest behind the player: walking up, or out
   * of the air — the same place either way, so landing does not leave a step
   * to correct. With the side offset (`shoulder`) this is about 2.8 from the
   * player: further out than `beside`, so it gets there before stopping, and
   * nearer than `followFrom`, so it does not set off again at once.
   */
  walkUp: 2.4,
  landing: 2.4,
  /** A companion this far from its perch gets back to it by air rather than on foot. */
  homeFlightFrom: 14,
  /**
   * How fast a companion trots on the ground, as a multiple of the player's
   * walking pace. Quick enough to draw level with someone walking and stay
   * at their heels rather than trailing; a sprinting player still outstrips
   * it, and then it hurries to catch up.
   */
  pace: 1.3,
  /** How much faster than a trot an animal that cannot fly runs to catch up. */
  dash: 2.4,
  /** Seconds between two greetings, so a companion at the player's side is not forever calling. */
  greetEvery: 14,
  /** How far ahead of itself a flying companion aims, as a multiple of the flight time. */
  lead: 0.85,
  /** How far to one side of the player's heels a companion keeps, and how far two
   *  companions stand from each other: far enough apart not to overlap. */
  shoulder: 1.5,
  /** Each further row of companions stands this much further back. */
  row: 2.2,
  /**
   * An animal that cannot fly and is this far behind — the player crossed
   * the island without it — is simply beside them again next frame. It would
   * be too small to see by then; running the whole way is not worth showing.
   */
  recalled: 30,
  /** Seconds an animal that cannot fly may be hemmed in before it, too, is beside the player again. */
  giveUp: 4,
} as const;

/** A companion's speed on the ground, given the player's walking pace. */
export const companionSpeed = (walkSpeed: number) => walkSpeed * COMPANION.pace;

/** Walkable ground on the main island. */
const open = (p: Point) => walkSpecs.island.walkable(p.x, p.z);

/** Whether this resident walks with the player: it can be caught, and it has been. */
export function isCompanion(
  resident: { catchId?: string | null },
  caught: readonly string[],
): boolean {
  return !!resident.catchId && caught.includes(resident.catchId);
}

/** Where one companion keeps: behind the player (opposite the way they face), `out` from them, and to their left (-1), right (1) or straight behind (0). */
export type CompanionSlot = { side: -1 | 0 | 1; out: number };

/**
 * The place of the companion caught `index`-th: the first to the left, the
 * second to the right, then a row further back, and the fifth behind them
 * all. Fixed by place in the record, so companions never trade places as
 * they walk.
 */
export function companionSlot(index: number): CompanionSlot {
  const row = Math.floor(index / 2);
  if (index >= 4) return { side: 0, out: COMPANION.walkUp + COMPANION.row * 2 };
  return {
    side: index % 2 === 0 ? -1 : 1,
    out: COMPANION.walkUp + row * COMPANION.row,
  };
}

/** True when a companion this far behind its place, held up this long, should hurry to the player. */
export function companionCaughtOut(
  dist: number,
  stuck: number,
  out: number = COMPANION.walkUp,
): boolean {
  return (
    dist > out + (COMPANION.lost - COMPANION.walkUp) ||
    (dist > out - (COMPANION.walkUp - COMPANION.beside) && stuck > COMPANION.stuckFor)
  );
}

/** What a companion should do this frame. */
export type CompanionStep =
  | { kind: "fly"; to: Point }
  | { kind: "walk"; to: Point }
  | { kind: "wait"; face: Point | null };

/**
 * A companion's decision this frame, from where it and the player are.
 *
 * When to walk and when to wait is a small state, not a distance alone: a
 * companion that is walking keeps walking until it is within `beside` of its
 * place, and one that is waiting only sets off again once it is further than
 * `followFrom`. Judged by distance alone it would stop and start every other
 * frame at the player's heels, where the gap rises and falls as they step.
 * `walking` is whether it was walking last frame.
 *
 * `stuck` is how long the ground has been in its way (a step only possible
 * by sliding along something). `velocity` is how the player is moving: a
 * bird that takes off aims for where they will be when it lands. A walking
 * companion does not — it is quicker than a walk, so aiming at a spot behind
 * them is enough to draw level; aiming ahead would only put its goal further
 * off.
 *
 * `slot` is where it keeps (see `companionSlot`); `others` are places already
 * taken — another companion at the player's side — that it must not stand in.
 */
export function companionStep(
  bird: Point,
  player: Point,
  stuck: number,
  facing: number,
  velocity: Point = { x: 0, z: 0 },
  walking = false,
  slot: CompanionSlot = companionSlot(0),
  others: Point[] = [],
  walkable = open,
): CompanionStep {
  const dist = Math.hypot(player.x - bird.x, player.z - bird.z);
  if (walking ? dist > slot.out - (COMPANION.walkUp - COMPANION.beside) : dist > slot.out + (COMPANION.followFrom - COMPANION.walkUp)) {
    if (companionCaughtOut(dist, stuck, slot.out)) {
      const ahead = companionAhead(player, velocity, COMPANION.flight * COMPANION.lead);
      return {
        kind: "fly",
        to: companionBeside(walkable(ahead) ? ahead : player, facing, slot.out, slot.side, others, walkable),
      };
    }
    return {
      kind: "walk",
      to: companionBeside(player, facing, slot.out, slot.side, others, walkable),
    };
  }
  return { kind: "wait", face: player };
}

/**
 * Where the player will be in `seconds`, if they keep going as they are. A
 * bird in the air aims there, so that it lands where they will be and not
 * where they were.
 */
function companionAhead(player: Point, velocity: Point, seconds: number): Point {
  return { x: player.x + velocity.x * seconds, z: player.z + velocity.z * seconds };
}

/**
 * A point on walkable ground near `at`: the wanted spot if it is free,
 * otherwise the nearest free point on widening rings. Free means walkable, at
 * least `clear` from `at`, and not within `taken` of anywhere in `avoid`.
 * Allows a tighter spacing when the scene has no room for the formation.
 */
export function companionSpot(at: Point, want: Point, clear: number, avoid: Point[] = [], walkable = open): Point {
  // How far to keep from a place that is already taken: two companions
  // standing closer than this would be inside one another.
  const taken = COMPANION.shoulder;
  const free = (p: Point) =>
    walkable(p) &&
    avoid.every((o) => Math.hypot(p.x - o.x, p.z - o.z) >= taken);
  const hasClearance = (p: Point) => Math.hypot(p.x - at.x, p.z - at.z) >= clear;
  let fallback = free(want) ? want : undefined;
  if (fallback && hasClearance(want)) return want;
  // Around the wanted spot first, then around `at` itself.
  for (const centre of [want, at]) {
    for (let ring = 0.7; ring <= 4.2; ring += 0.7) {
      const count = Math.max(8, Math.round(ring * 10));
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const p = { x: centre.x + Math.cos(a) * ring, z: centre.z + Math.sin(a) * ring };
        if (!free(p)) continue;
        if (hasClearance(p)) return p;
        fallback ??= p;
      }
    }
  }
  return fallback ?? at;
}

/**
 * Where a companion comes to rest: behind the player (opposite the way they
 * face), `out` from them, at the player's left or right heel according to
 * `side`. Behind them, so it never lands in their way; off to one side, so
 * two companions do not stand in one another.
 */
export function companionBeside(
  player: Point,
  facing: number,
  out: number,
  side: -1 | 0 | 1 = 0,
  others: Point[] = [],
  walkable = open,
): Point {
  const back = { x: -Math.sin(facing), z: -Math.cos(facing) },
    left = { x: -back.z, z: back.x },
    across = side * COMPANION.shoulder;
  return companionSpot(
    player,
    {
      x: player.x + back.x * out + left.x * across,
      z: player.z + back.z * out + left.z * across,
    },
    // Never nearer the player than where it would stop walking — further
    // back rows keep their distance too.
    Math.max(COMPANION.beside, out - (COMPANION.walkUp - COMPANION.beside)),
    others,
    walkable,
  );
}

/**
 * Where a companion that has been told to wait stands: its perch, or the
 * nearest walkable ground to it (a perch right on a rock or a path edge).
 */
export function companionPerch(perch: Point): Point {
  return companionSpot(perch, perch, 0);
}

// The rider stays over ground where they can step off immediately. A gliding
// bird also needs clear ground on both sides for its unfolded wings.
export const ridingStyles = {
  glide: { lift: 1.8, seat: 1.37, speed: 1.55, clearance: 2 },
  dash: { lift: 0, seat: 1.17, speed: 2, clearance: 0.55 },
} as const;
export type RidingStyle = keyof typeof ridingStyles;

export function ridingSpace(style: RidingStyle, x: number, z: number, clear: (x: number, z: number) => boolean) {
  const r = ridingStyles[style].clearance;
  return clear(x, z) && clear(x + r, z) && clear(x - r, z) && clear(x, z + r) && clear(x, z - r);
}
