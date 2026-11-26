import { describe, expect, test } from "vitest";
import { wildBirdHomes } from "@island/world-core";
import {
  BALL,
  DODGE_PUSH,
  FIGHT,
  FIGHTER_LAP,
  FIGHTER_SPEED,
  FIGHTER_TRACK,
  ZAPDOS_CIRCLE,
  ZAPDOS_YAW,
  carryDrop,
  dodgeOffset,
  dodgeTarget,
  fighterPose,
  heading,
  lerpPose,
  zapdosPose,
} from "../birds/motion";

const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe("the fighting bird's track", () => {
  test("one lap takes about as long as it says it does", () => {
    // "绕草地跑一圈我只要八秒" — eight seconds is its line in the species registry.
    expect(FIGHTER_LAP).toBeGreaterThan(8);
    expect(FIGHTER_LAP).toBeLessThan(9.5);
  });

  test("it stays on the oval around 风眠草地 and faces the way it is going", () => {
    const step = 1 / 240;
    for (let t = 0; t < 30; t += 0.37) {
      const pose = fighterPose(t);
      // On the oval: the normalised radius is 1.
      close((pose.x - FIGHTER_TRACK.x) ** 2 / FIGHTER_TRACK.rx ** 2 + (pose.z - FIGHTER_TRACK.z) ** 2 / FIGHTER_TRACK.rz ** 2, 1);
      expect(pose.air).toBeGreaterThanOrEqual(0);
      expect(pose.air).toBeLessThanOrEqual(0.9);
      expect(["run", "fly"]).toContain(pose.action);
      expect(pose.height).toBeGreaterThanOrEqual(-1e-9);
      expect(pose.height).toBeLessThanOrEqual(1.6);
      // Facing its velocity.
      const next = fighterPose(t + step);
      const moved = heading(next.x - pose.x, next.z - pose.z);
      close(Math.atan2(Math.sin(moved - pose.yaw), Math.cos(moved - pose.yaw)), 0, 5e-3);
      // Its speed is an average: quicker along the long sides than round the
      // ends, but never more than half again as fast, so there are no jumps.
      expect(Math.hypot(next.x - pose.x, next.z - pose.z) / step).toBeLessThanOrEqual(FIGHTER_SPEED * 1.3);
    }
  });

  test("it runs around the ends and flies low along the long sides", () => {
    // At the end of the oval (x extreme) it is on the ground; mid-side (z extreme) it is in the air.
    let running = 0,
      flying = 0;
    for (let t = 0; t < FIGHTER_LAP; t += 0.05) {
      const pose = fighterPose(t);
      if (pose.action === "run") {
        running++;
        expect(pose.air).toBeLessThanOrEqual(0.55);
      } else {
        flying++;
        // It leaves the ground gradually: low as it takes off, higher along the side.
        expect(pose.air).toBeGreaterThan(0.5);
        expect(pose.height).toBeGreaterThan(0.8);
      }
    }
    expect(running).toBeGreaterThan(10);
    expect(flying).toBeGreaterThan(10);
  });
});

describe("keeping its distance", () => {
  const pose = fighterPose(0);

  test("it only swerves for someone close, most of all when they are on top of it", () => {
    expect(dodgeTarget(pose, null)).toBe(0);
    expect(dodgeTarget(pose, { x: pose.x + 50, z: pose.z })).toBe(0);
    expect(dodgeTarget(pose, { x: pose.x, z: pose.z })).toBe(1);
    const near = dodgeTarget(pose, { x: pose.x + 2, z: pose.z });
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(1);
  });

  test("the swerve goes straight away from them", () => {
    const player = { x: pose.x + 3, z: pose.z + 4 };
    const push = dodgeOffset(pose, player, 1);
    expect(Math.hypot(push.x, push.z)).toBeCloseTo(DODGE_PUSH, 6);
    // Away: the offset points the same way as bird-minus-player.
    expect(push.x * -3 + push.z * -4).toBeGreaterThan(0);
    expect(dodgeOffset(pose, player, 0)).toEqual({ x: 0, z: 0 });
    expect(dodgeOffset(pose, null, 1)).toEqual({ x: 0, z: 0 });
  });

  test("a carried player is put down on ground that can be stood on, as far out as that allows", () => {
    const from = { x: 20, z: 69 };
    const dir = { x: 1, z: 0 };
    const all = carryDrop(from, dir, () => true);
    expect(all).toEqual({ x: 20 + FIGHT.carry[0], z: 69 });
    // The first 5 units are water or a wall: it settles for the next distance that is fine.
    const some = carryDrop(from, dir, (x) => x < 24.5 || x > 27);
    expect(some).toEqual({ x: 20 + FIGHT.carry[2], z: 69 });
    expect(carryDrop(from, dir, () => false)).toBeNull();
  });
});

describe("Zapdos", () => {
  test("perched on the summit, looking the way climbers arrive", () => {
    const pose = zapdosPose(12.3, "perch");
    expect(pose).toEqual({
      x: wildBirdHomes.zapdos.x,
      z: wildBirdHomes.zapdos.z,
      height: 0,
      yaw: ZAPDOS_YAW,
      air: 0,
      action: "perch",
    });
    // The gate is in front of it.
    expect(Math.sin(ZAPDOS_YAW) * 18 + Math.cos(ZAPDOS_YAW) * 3).toBeGreaterThan(18);
  });

  test("in a thunderstorm it circles above the summit, facing its path", () => {
    for (let t = 0; t < 40; t += 0.41) {
      const pose = zapdosPose(t, "storm");
      expect(Math.hypot(pose.x - ZAPDOS_CIRCLE.x, pose.z - ZAPDOS_CIRCLE.z)).toBeCloseTo(ZAPDOS_CIRCLE.r, 6);
      expect(pose.height).toBeGreaterThan(ZAPDOS_CIRCLE.h - 0.51);
      expect(pose.height).toBeLessThan(ZAPDOS_CIRCLE.h + 0.51);
      expect(pose).toMatchObject({ air: 1, action: "fly" });
      const next = zapdosPose(t + 1 / 240, "storm");
      const moved = heading(next.x - pose.x, next.z - pose.z);
      close(Math.atan2(Math.sin(moved - pose.yaw), Math.cos(moved - pose.yaw)), 0, 5e-3);
    }
  });

  test("after escaping a ball it keeps wider and higher", () => {
    const away = zapdosPose(3, "away");
    expect(Math.hypot(away.x - ZAPDOS_CIRCLE.x, away.z - ZAPDOS_CIRCLE.z)).toBeCloseTo(15, 6);
    expect(away.height).toBeGreaterThan(11);
  });
});

describe("easing between places", () => {
  test("a pose slides to another, turning the short way round", () => {
    const from = { x: 0, z: 0, height: 0, yaw: Math.PI - 0.1, air: 0, action: "perch" as const };
    const to = { x: 10, z: -4, height: 6, yaw: -Math.PI + 0.1, air: 1, action: "fly" as const };
    expect(lerpPose(from, to, 0)).toEqual({ ...from, action: "fly" });
    const end = lerpPose(from, to, 1);
    expect({ ...end, yaw: 0 }).toEqual({ ...to, yaw: 0 });
    close(Math.atan2(Math.sin(end.yaw - to.yaw), Math.cos(end.yaw - to.yaw)), 0);
    const mid = lerpPose(from, to, 0.5);
    expect(mid.x).toBe(5);
    expect(mid.z).toBe(-2);
    expect(mid.height).toBe(3);
    expect(mid.air).toBe(0.5);
    // Half a turn by the short way: not through zero.
    expect(Math.abs(Math.atan2(Math.sin(mid.yaw), Math.cos(mid.yaw)))).toBeGreaterThan(3);
  });

  test("the ball takes a moment to arrive, then a moment to say its word", () => {
    expect(BALL.fly).toBeGreaterThan(0.3);
    expect(BALL.wobble).toBeGreaterThan(0.6);
    expect(BALL.fly + BALL.suck + BALL.wobble + BALL.settle).toBeLessThan(4);
  });
});
