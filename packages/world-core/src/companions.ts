/**
 * Companions: a caught wild bird no longer keeps to a home. It walks with
 * the player wherever they go, and can be told to wait by its old perch
 * instead. The rules here are pure — whether to walk, wait or fly, and
 * where to — so they can be rehearsed frame by frame without a scene.
 */
import type { Point } from "./index.js";
import { walkSpecs } from "./walk.js";

export const COMPANION = {
  /** A waiting bird sets off again once it is further from the player than this. */
  followFrom: 3.1,
  /** A walking bird only stops once it is this close. Further in than
   *  `followFrom`, so that a bird at the player's heels — where the distance
   *  rises and falls as they step along — does not stop and start every frame. */
  beside: 2.2,
  /** This far behind it comes the rest of the way by air. */
  lost: 6,
  /** Seconds the ground must be in its way — steps only possible by sliding
   *  along something — before a bird that is behind the player flies the rest. */
  stuckFor: 1.2,
  /** How long a catch-up flight lasts, in seconds. */
  flight: 0.9,
  /**
   * Where it comes to behind the player: walking up, or out of the air — the
   * same place either way, so landing does not leave it a step to correct.
   * With the side offset (`shoulder`) this is about 2.8 from the player:
   * further out than `beside`, so it gets there before stopping, and nearer
   * than `followFrom`, so it does not set off again at once.
   */
  walkUp: 2.4,
  landing: 2.4,
  /** A bird this far from its perch gets back to it by air rather than on foot. */
  homeFlightFrom: 14,
  /**
   * How fast a companion trots on the ground, as a multiple of the player's
   * walking pace. Quick enough to draw level with someone walking and stay
   * at their heels rather than trailing; a sprinting player still outstrips
   * it, and then it flies to catch up.
   */
  pace: 1.3,
  /** Seconds between two greetings, so a bird at the player's side is not forever calling. */
  greetEvery: 14,
  /** How far ahead of itself a flying bird aims, as a multiple of the flight time. */
  lead: 0.85,
  /** How far to one side of the player's heels a bird keeps, and how far two
   *  companions stand from each other: far enough apart not to overlap. */
  shoulder: 1.5,
} as const;

/** A companion's speed on the ground, given the player's walking pace. */
export const companionSpeed = (walkSpeed: number) => walkSpeed * COMPANION.pace;

/** Walkable ground on the main island. */
const open = (p: Point) => walkSpecs.island.walkable(p.x, p.z);

/** Whether this resident walks with the player. Only caught wild birds do. */
export function isCompanion(resident: { catchId?: string | null }): boolean {
  return !!resident.catchId;
}

/** True when a companion this far behind, held up this long, should fly to the player. */
export const companionCaughtOut = (dist: number, stuck: number) =>
  dist > COMPANION.lost || (dist > COMPANION.beside && stuck > COMPANION.stuckFor);

/** What a companion should do this frame. */
export type CompanionStep =
  | { kind: "fly"; to: Point }
  | { kind: "walk"; to: Point }
  | { kind: "wait"; face: Point | null };

/**
 * A companion's decision this frame, from where it and the player are.
 *
 * When to walk and when to wait is a small state, not a distance alone: a
 * bird that is walking keeps walking until it is within `beside` of the
 * player, and one that is waiting only sets off again once it is further
 * than `followFrom`. Judged by distance alone it would stop and start every
 * other frame at the player's heels, where the gap rises and falls as they
 * step. `walking` is whether it was walking last frame.
 *
 * `stuck` is how long the ground has been in the bird's way (a step only
 * possible by sliding along something). `velocity` is how the player is
 * moving: a bird that takes off aims for where they will be when it lands.
 * A walking bird does not — it is quicker than a walk, so aiming at a spot
 * behind them is enough to draw level; aiming ahead would only put its goal
 * further off.
 *
 * `side` is which of the player's heels this bird keeps to (-1 left, 1
 * right, 0 straight behind); `others` are places already taken — another
 * companion at the player's side — that it must not stand in.
 */
export function companionStep(
  bird: Point,
  player: Point,
  stuck: number,
  facing: number,
  velocity: Point = { x: 0, z: 0 },
  walking = false,
  side = 0,
  others: Point[] = [],
): CompanionStep {
  const dist = Math.hypot(player.x - bird.x, player.z - bird.z);
  if (walking ? dist > COMPANION.beside : dist > COMPANION.followFrom) {
    if (companionCaughtOut(dist, stuck))
      return {
        kind: "fly",
        to: companionBeside(companionAhead(player, velocity, COMPANION.flight * COMPANION.lead), facing, COMPANION.landing, side, others),
      };
    return {
      kind: "walk",
      to: companionBeside(player, facing, COMPANION.walkUp, side, others),
    };
  }
  return { kind: "wait", face: player };
}

/**
 * Where the player will be in `seconds`, if they keep going as they are.
 * A bird in the air aims there, so that it lands where they will be and
 * not where they were.
 */
function companionAhead(player: Point, velocity: Point, seconds: number): Point {
  return { x: player.x + velocity.x * seconds, z: player.z + velocity.z * seconds };
}

/**
 * A point on walkable ground near `at`: the wanted spot if it is free,
 * otherwise the nearest free point on widening rings. Free means walkable,
 * at least `clear` from `at`, and not within `taken` of anywhere in `avoid`.
 * Falls back to `want`, then `at`, only when nothing within reach is free.
 */
export function companionSpot(at: Point, want: Point, clear: number, avoid: Point[] = []): Point {
  // How far to keep from a place that is already taken: two birds standing
  // closer than this would be inside one another.
  const taken = COMPANION.shoulder;
  const free = (p: Point) =>
    open(p) &&
    Math.hypot(p.x - at.x, p.z - at.z) >= clear &&
    avoid.every((o) => Math.hypot(p.x - o.x, p.z - o.z) >= taken);
  if (free(want)) return want;
  // Around the wanted spot first, then around `at` itself.
  for (const centre of [want, at]) {
    for (let ring = 0.7; ring <= 4.2; ring += 0.7) {
      const count = Math.max(8, Math.round(ring * 10));
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const p = { x: centre.x + Math.cos(a) * ring, z: centre.z + Math.sin(a) * ring };
        if (free(p)) return p;
      }
    }
  }
  return want;
}

/**
 * Where a companion comes to rest: behind the player (opposite the way they
 * face), `out` from them and no closer than `beside`, at the player's left
 * or right heel according to `side`. Behind them, so it never lands in their
 * way; off to one side, so two companions do not stand in one another.
 */
export function companionBeside(
  player: Point,
  facing: number,
  out: number,
  side = 0,
  others: Point[] = [],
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
    COMPANION.beside,
    others,
  );
}

/**
 * Where a companion that has been told to wait stands: its perch, or the
 * nearest walkable ground to it (a perch right on a rock or a path edge).
 */
export function companionPerch(perch: Point): Point {
  return companionSpot(perch, perch, 0);
}
