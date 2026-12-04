/**
 * The fish of a pond: where they start, how they swim, and how a tap on the
 * water sends the ones nearby darting away. Pure rules with no clock of their
 * own — the page's frame loop steps them — so a pond shows the same fish on
 * every visit, and the rules can be checked by stepping them.
 */
import { random } from "./random.js";

export const FISH_RULES = {
  /** Fish per pond; the low detail level keeps every other one. */
  count: 6,
  /** Each fish's own cruising speed is drawn from this range, in units a second. */
  cruise: [0.45, 0.75],
  /** Speed while darting from a tap, and how long the dart lasts (seconds). */
  dart: { speed: 3.4, seconds: 1.2 },
  /** A tap on the water this close to a fish scares it. */
  scareRadius: 5,
  /** A fish starts turning back toward the middle this far out; 0 is the centre, 1 the bank. */
  bank: 0.8,
  /** It never gets further out than this. */
  wall: 0.97,
  /** How sharply a fish turns while cruising and while heading back in, in radians a second. */
  turn: { cruise: 0.9, home: 2.2 },
  /** Fish are placed at least this far apart, or a quarter of the pond's narrower half-size. */
  spacing: 3,
} as const;

/** The koi of the ponds, in the order the fish of a pond wear them. */
export const fishColors = [
  "#e8702a",
  "#f3efe4",
  "#d9483b",
  "#e3b23c",
  "#4a6274",
  "#f0b872",
] as const;

/** A pond's water, by its half-sizes. */
export type FishPond = { rx: number; rz: number };

export type PondFish = {
  /** Where it is, from the pond's centre. */
  x: number;
  z: number;
  /** The way it faces: it swims toward (sin, cos) of this angle. */
  heading: number;
  /** The fish is this times as long. */
  size: number;
  /** Which of `fishColors` it wears. */
  color: number;
  /** Its own cruising speed. */
  cruise: number;
  /** Keeps the fish out of step in their weave and their surge and slack. */
  phase: number;
  /** Seconds left of darting away from a tap. */
  darting: number;
};

/** How far out a point is in a pond: 0 at the centre, 1 at the bank. */
export function outness(pond: FishPond, x: number, z: number): number {
  return Math.hypot(x / pond.rx, z / pond.rz);
}

/** The heading that swims from (x, z) toward (tx, tz). */
function toward(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(tx - x, tz - z);
}

/** Turns a heading toward another by no more than `by` radians, the short way round. */
export function turnToward(
  heading: number,
  target: number,
  by: number,
): number {
  const difference = Math.atan2(
    Math.sin(target - heading),
    Math.cos(target - heading),
  );
  return heading + Math.sign(difference) * Math.min(Math.abs(difference), by);
}

/**
 * The fish of one pond, placed by seed: spread over the water, no two close,
 * each facing its own way. A pond too small for them all gets as many as fit.
 */
export function pondFish(
  seed: number,
  pond: FishPond,
  count: number = FISH_RULES.count,
): PondFish[] {
  // Kept apart from the other things a world's seed places.
  const rng = random((seed ^ 0x9e3779b9) >>> 0);
  const spacing = Math.min(FISH_RULES.spacing, Math.min(pond.rx, pond.rz) / 4);
  const fish: PondFish[] = [];
  for (let tries = 0; fish.length < count && tries < 200; tries++) {
    const angle = rng() * Math.PI * 2,
      dist = Math.sqrt(rng()) * FISH_RULES.bank * 0.9,
      x = Math.cos(angle) * dist * pond.rx,
      z = Math.sin(angle) * dist * pond.rz;
    if (fish.some((f) => Math.hypot(f.x - x, f.z - z) < spacing)) continue;
    fish.push({
      x,
      z,
      heading: rng() * Math.PI * 2,
      size: 0.9 + rng() * 0.4,
      color: fish.length % fishColors.length,
      cruise:
        FISH_RULES.cruise[0] +
        rng() * (FISH_RULES.cruise[1] - FISH_RULES.cruise[0]),
      phase: rng() * Math.PI * 2,
      darting: 0,
    });
  }
  return fish;
}

/**
 * A tap on the water at (x, z), from the pond's centre: every fish within
 * `scareRadius` of it turns away and darts. Returns how many were scared.
 * Changes the fish in place.
 */
export function scareFish(fish: PondFish[], x: number, z: number): number {
  let scared = 0;
  for (const f of fish) {
    if (Math.hypot(f.x - x, f.z - z) > FISH_RULES.scareRadius) continue;
    f.heading = toward(x, z, f.x, f.z);
    f.darting = FISH_RULES.dart.seconds;
    scared++;
  }
  return scared;
}

/**
 * Swims every fish forward by `dt` seconds of scene time `now`. A fish weaves
 * lazily and curves back before the bank; one that reaches the wall anyway
 * turns straight home, and a dart ends there. A fish darting from a tap is
 * faster until the dart runs out, and curves back at the bank like the others,
 * so it swings along the bank instead of running into it.
 * Changes the fish in place and returns them.
 */
export function swimFish(
  fish: PondFish[],
  dt: number,
  pond: FishPond,
  now: number,
): PondFish[] {
  // A frame that took long must not throw a fish across the pond.
  const step = Math.min(Math.max(dt, 0), 0.1);
  for (const f of fish) {
    f.heading += Math.sin(now * 0.55 + f.phase) * FISH_RULES.turn.cruise * step;
    const out = outness(pond, f.x, f.z);
    if (out > FISH_RULES.bank) {
      // The further out it is, the harder it turns back.
      const urgency = Math.min(
        1,
        (out - FISH_RULES.bank) / (FISH_RULES.wall - FISH_RULES.bank),
      );
      f.heading = turnToward(
        f.heading,
        toward(f.x, f.z, 0, 0),
        FISH_RULES.turn.home * (0.3 + urgency) * step,
      );
    }
    const speed =
      f.darting > 0
        ? FISH_RULES.dart.speed
        : f.cruise * (1 + Math.sin(now * 1.3 + f.phase) * 0.2);
    const x = f.x + Math.sin(f.heading) * speed * step,
      z = f.z + Math.cos(f.heading) * speed * step;
    if (outness(pond, x, z) < FISH_RULES.wall) {
      f.x = x;
      f.z = z;
    } else {
      f.heading = toward(f.x, f.z, 0, 0);
      f.darting = 0;
    }
    f.darting = Math.max(0, f.darting - step);
  }
  return fish;
}
