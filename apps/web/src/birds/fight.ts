/** The fighting bird's charge (see FIGHT in motion.ts). It never starts on
 *  its own: the player has to throw a ball at the bird and miss first. */
import { groundHeight, walkSpecs } from "@island/world-core";
import { playerAgent } from "../animals/registry";
import { playerRide } from "../player/ride";
import {
  FIGHT,
  carryDrop,
  fighterPose,
  heading,
  lerpPose,
  type Point,
  type WildPose,
} from "./motion";
import { birdRuntime, notifyBirds } from "./store";

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** Puts the player between two points this frame; the rig follows. */
function hold(from: Point, to: Point, u: number, lift: number, yaw: number) {
  const x = lerp(from.x, to.x, u),
    z = lerp(from.z, to.z, u);
  playerRide.held = { x, y: groundHeight(x, z) + lift, z, yaw };
}

/** Sets the player down once and lets go. */
function release(at: Point) {
  playerRide.held = null;
  playerRide.place = { x: at.x, y: groundHeight(at.x, at.z), z: at.z };
}

/**
 * Starts the charge from where the bird is now towards where the player
 * stands. `instant` skips everything there is to watch: with reduced motion
 * the player simply ends up a few steps away, and is told so.
 */
export function beginFight(t: number, instant: boolean) {
  const bird = birdRuntime.poses.fighter,
    player = playerAgent();
  // Somebody else's bird, or nobody walking: nothing to charge at.
  if (!bird || !player || birdRuntime.role === "off") return;
  const dx = player.x - bird.x,
    dz = player.z - bird.z,
    d = Math.hypot(dx, dz) || 1;
  const dir = { x: dx / d, z: dz / d };
  const walkable = (x: number, z: number) => walkSpecs.island.walkable(x, z);
  // A bump the first time; from the second miss in a row on, it carries them too.
  const drop =
    (birdRuntime.state.escapedInRow.fighter ?? 0) >= 2 ? carryDrop(player, dir, walkable) : null;
  if (instant) {
    const step = { x: player.x + dir.x * FIGHT.bump, z: player.z + dir.z * FIGHT.bump };
    release(drop ?? (walkable(step.x, step.z) ? step : player));
    notifyBirds(
      drop
        ? "格斗闪电鸟撞了你一下，把你拎到了几步之外。你没有丢任何东西。"
        : "格斗闪电鸟撞了你一下，把你顶开了一小步。你没有丢任何东西。",
      "warn",
    );
    return;
  }
  birdRuntime.fight = { start: t, from: { ...bird }, target: { x: player.x, z: player.z }, drop };
}

/** Advances the charge and returns where the bird is; null once it is back on its track. */
export function updateFight(t: number): WildPose | null {
  const fight = birdRuntime.fight;
  if (!fight) return null;
  const e = t - fight.start;
  const { target, drop } = fight;
  const dx = target.x - fight.from.x,
    dz = target.z - fight.from.z,
    d = Math.hypot(dx, dz) || 1;
  const dir = { x: dx / d, z: dz / d };
  const facing = heading(dir.x, dir.z);
  if (e < FIGHT.charge) {
    // It stops just short of the player: a bump with the chest, never a peck.
    const to: WildPose = {
      x: target.x - dir.x * 0.5,
      z: target.z - dir.z * 0.5,
      height: 1.1,
      yaw: facing,
      air: 1,
      action: "charge",
    };
    return lerpPose(fight.from, to, e / FIGHT.charge);
  }
  const start = { x: target.x, z: target.z };
  const bumpEnd = { x: start.x + dir.x * FIGHT.bump, z: start.z + dir.z * FIGHT.bump };
  const e2 = e - FIGHT.charge;
  if (e2 < FIGHT.bumpTime) {
    // The player is turned to face the bird and slid a step; their feet stay on the ground.
    hold(start, bumpEnd, e2 / FIGHT.bumpTime, 0, heading(-dir.x, -dir.z));
    return { x: bumpEnd.x, z: bumpEnd.z, height: 1.0, yaw: facing, air: 1, action: "charge" };
  }
  const carried: Point = drop ?? bumpEnd;
  const e3 = e2 - FIGHT.bumpTime;
  if (drop && e3 < FIGHT.carryTime) {
    const u = e3 / FIGHT.carryTime;
    // Lifted a little and swung along; the bird flies just above their head.
    hold(bumpEnd, drop, u, 0.45 * Math.sin(Math.PI * u), facing);
    return {
      x: lerp(bumpEnd.x, drop.x, u),
      z: lerp(bumpEnd.z, drop.z, u),
      height: 1.9,
      yaw: facing,
      air: 1,
      action: "charge",
    };
  }
  playerRide.held = null;
  const e4 = e3 - (drop ? FIGHT.carryTime : 0);
  if (e4 >= FIGHT.returnTime) {
    birdRuntime.fight = null;
    // Said out loud, once it is over: nothing was lost.
    notifyBirds(
      drop ? "它把你放下了，又回去跑步了。你没有丢任何东西。" : "它撞完就回去跑步了。你没有丢任何东西。",
    );
    return null;
  }
  const back = fighterPose(t);
  return lerpPose(
    { x: carried.x, z: carried.z, height: 1.5, yaw: back.yaw, air: 1, action: "fly" },
    back,
    e4 / FIGHT.returnTime,
  );
}

/** Ends a charge at once (scene closed, bird caught meanwhile). */
export function endFight() {
  birdRuntime.fight = null;
  playerRide.held = null;
}
