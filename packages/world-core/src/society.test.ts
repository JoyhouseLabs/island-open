import { describe, expect, it } from "vitest";
import { societyCast, societySlot, societySpots } from "@island/contracts";
import { residents } from "./residents.js";
import { aroundHulls, walkSpecs } from "./walk.js";

const island = residents.island!;
const walkable = walkSpecs.island.walkable;

/** The animals' own way of walking on a long trip: towards a point beside
 *  the first house in the way when there is one, else straight at the goal;
 *  sliding along one axis when the diagonal step is blocked; at the pace of
 *  the slowest species hurrying to a discussion. */
function stroll(from: { x: number; z: number }, to: { x: number; z: number }) {
  let { x, z } = from;
  for (let step = 0; step < 3000; step++) {
    if (Math.hypot(to.x - x, to.z - z) < 0.5) return true;
    const goal = aroundHulls({ x, z }, to),
      gx = goal.x - x,
      gz = goal.z - z,
      reach = Math.hypot(gx, gz) || 1,
      pace = 1.3 * 1.8 * 0.05,
      nx = x + (gx / reach) * pace,
      nz = z + (gz / reach) * pace;
    if (walkable(nx, nz)) {
      x = nx;
      z = nz;
    } else if (walkable(nx, z)) x = nx;
    else if (walkable(x, nz)) z = nz;
    else return false;
  }
  return false;
}

describe("the society on the main island", () => {
  it("is made of residents every visitor can see", () => {
    for (const name of societyCast.island!) {
      const resident = island.find((r) => r.name === name);
      expect(resident, name).toBeDefined();
      expect(resident!.unlockId, name).toBeUndefined();
    }
  });

  it("meets and lands on open ground", () => {
    for (const spot of societySpots) {
      expect(walkable(spot.x, spot.z), spot.id).toBe(true);
      expect(walkable(spot.view.x, spot.view.z), `${spot.id} view`).toBe(true);
      for (const count of [2, 3])
        for (let i = 0; i < count; i++) {
          const slot = societySlot(spot.id, i, count);
          expect(walkable(slot.x, slot.z), `${spot.id} slot ${i}`).toBe(true);
        }
    }
  });

  it("can be reached from every member's home without a detour", () => {
    for (const name of societyCast.island!) {
      const home = island.find((r) => r.name === name)!.home;
      const starts = [
        home,
        ...Array.from(
          { length: 8 },
          (_, i) => ({
            x: home.x + Math.cos((i * Math.PI) / 4) * home.r,
            z: home.z + Math.sin((i * Math.PI) / 4) * home.r,
          }),
        ),
      ].filter((p) => walkable(p.x, p.z));
      expect(starts.length, name).toBeGreaterThan(1);
      for (const spot of societySpots)
        for (const count of [2, 3])
          for (let i = 0; i < count; i++) {
            const slot = societySlot(spot.id, i, count);
            for (const start of starts) {
              expect(stroll(start, slot), `${name} → ${spot.id}`).toBe(true);
              expect(stroll(slot, start), `${spot.id} → ${name}`).toBe(true);
            }
          }
    }
  });
});
