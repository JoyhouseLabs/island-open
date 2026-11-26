/** Where the two wild birds are at any moment. Pure functions of the scene
 *  clock, so the host's birds can be reasoned about without a scene and the
 *  rules for the fighting bird's charge live in one place. */
import { wildBirdHomes } from "@island/world-core";

export type WildAction = "perch" | "run" | "fly" | "charge";

/** `height` is above the ground under the bird; `air` is 0 on the ground and 1 fully flying. */
export type WildPose = {
  x: number;
  z: number;
  height: number;
  yaw: number;
  air: number;
  action: WildAction;
};

export type Point = { x: number; z: number };

/** The fighting bird's charge after a ball bounced off it. It flies at the
 *  player once, bumps them, and carries them a few steps before setting them
 *  down. Times are seconds from the start of the charge. */
export const FIGHT = {
  charge: 0.75,
  bump: 1.2,
  bumpTime: 0.2,
  carryTime: 1.6,
  /** How far it carries the player, tried from longest to shortest. */
  carry: [6.5, 5, 3.5, 2, 1.2],
  returnTime: 1.2,
} as const;

/** The fighting bird keeps this much distance from someone walking at it. */
export const DODGE_RANGE = 5;
export const DODGE_PUSH = 2.4;

const TAU = Math.PI * 2;
/** Scene yaw for a heading: every model faces its local +z. */
export const heading = (dx: number, dz: number) => Math.atan2(dx, dz);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};

// ——— The fighting bird: an oval track around 风眠草地 ———

export const FIGHTER_TRACK = {
  x: wildBirdHomes.fighter.x,
  z: wildBirdHomes.fighter.z,
  rx: 14,
  rz: 8,
} as const;
/** Metres a second: faster than a running player, so it can never be caught on foot. */
export const FIGHTER_SPEED = 8;
/** One lap, in seconds. */
export const FIGHTER_LAP =
  (Math.PI *
    (3 * (FIGHTER_TRACK.rx + FIGHTER_TRACK.rz) -
      Math.sqrt(
        (3 * FIGHTER_TRACK.rx + FIGHTER_TRACK.rz) *
          (FIGHTER_TRACK.rx + 3 * FIGHTER_TRACK.rz),
      ))) /
  FIGHTER_SPEED;

/** On the track: running around the ends, flying low along the two long sides. */
export function fighterPose(t: number): WildPose {
  const a = (t / FIGHTER_LAP) * TAU;
  const sin = Math.sin(a),
    cos = Math.cos(a);
  const air = smooth((Math.abs(sin) - 0.3) / 0.35);
  return {
    x: FIGHTER_TRACK.x + cos * FIGHTER_TRACK.rx,
    z: FIGHTER_TRACK.z + sin * FIGHTER_TRACK.rz,
    height: air * 1.5 + Math.sin(t * 3) * 0.1 * air,
    yaw: heading(-sin * FIGHTER_TRACK.rx, cos * FIGHTER_TRACK.rz),
    air: air * 0.9,
    action: air > 0.55 ? "fly" : "run",
  };
}

/** How hard the bird is swerving right now (0 … 1). It eases in and out, so
 *  the swerve never snaps when someone steps towards it. */
export function dodgeTarget(pose: WildPose, player: Point | null): number {
  if (!player) return 0;
  const d = Math.hypot(pose.x - player.x, pose.z - player.z);
  return d >= DODGE_RANGE ? 0 : smooth(1 - d / DODGE_RANGE);
}

/** The swerve itself: straight away from the player. */
export function dodgeOffset(pose: WildPose, player: Point | null, amount: number): Point {
  if (!player || amount <= 0) return { x: 0, z: 0 };
  const dx = pose.x - player.x,
    dz = pose.z - player.z,
    d = Math.hypot(dx, dz);
  if (d < 0.001) return { x: 0, z: 0 };
  return { x: (dx / d) * DODGE_PUSH * amount, z: (dz / d) * DODGE_PUSH * amount };
}

/** Where a carried player may be put down: the first distance along the
 *  heading that is on walkable ground, or null if even the shortest is not. */
export function carryDrop(
  from: Point,
  dir: Point,
  walkable: (x: number, z: number) => boolean,
): Point | null {
  for (const d of FIGHT.carry) {
    const x = from.x + dir.x * d,
      z = from.z + dir.z * d;
    if (walkable(x, z)) return { x, z };
  }
  return null;
}

export function lerpPose(from: WildPose, to: WildPose, u: number): WildPose {
  const e = smooth(u);
  return {
    x: from.x + (to.x - from.x) * e,
    z: from.z + (to.z - from.z) * e,
    height: from.height + (to.height - from.height) * e,
    yaw: from.yaw + Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw)) * e,
    air: from.air + (to.air - from.air) * e,
    action: to.action,
  };
}

// ——— The thrown ball ———

/** Seconds between leaving the player's hand and reaching the bird. */
export const BALL = { fly: 0.6, suck: 0.35, wobble: 1.2, settle: 0.9 } as const;

// ——— Zapdos: the summit, and the sky above it in a thunderstorm ———

/** It circles above the summit; wider and higher while it rests after escaping a ball. */
export const ZAPDOS_CIRCLE = { x: -8, z: -77, r: 7, h: 6.5 } as const;
export const ZAPDOS_AWAY = { r: 15, h: 12 } as const;
export type ZapdosMood = "perch" | "storm" | "away";
/** Perched, it looks towards the mountain gate, where climbers arrive. */
export const ZAPDOS_YAW = heading(8 - wildBirdHomes.zapdos.x, -76 - wildBirdHomes.zapdos.z);

export function zapdosPose(t: number, mood: ZapdosMood): WildPose {
  const home = wildBirdHomes.zapdos;
  if (mood === "perch")
    return { x: home.x, z: home.z, height: 0, yaw: ZAPDOS_YAW, air: 0, action: "perch" };
  const away = mood === "away";
  const r = away ? ZAPDOS_AWAY.r : ZAPDOS_CIRCLE.r,
    h = away ? ZAPDOS_AWAY.h : ZAPDOS_CIRCLE.h;
  const a = t * (away ? 0.38 : 0.5);
  const sin = Math.sin(a),
    cos = Math.cos(a);
  return {
    x: ZAPDOS_CIRCLE.x + cos * r,
    z: ZAPDOS_CIRCLE.z + sin * r,
    height: h + Math.sin(t * 1.7) * 0.5,
    yaw: heading(-sin, cos),
    air: 1,
    action: "fly",
  };
}
