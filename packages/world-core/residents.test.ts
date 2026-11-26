import { expect, test } from "vitest";
import { residents } from "./src/index.js";
import { walkSpecs } from "./src/index.js";

test("every resident lives and roams on walkable ground", () => {
  for (const [scene, list] of Object.entries(residents)) {
    for (const r of list!) {
      const spec = walkSpecs[scene as keyof typeof walkSpecs];
      expect(spec, `${scene}/${r.name}`).toBeTruthy();
      expect(
        spec.walkable(r.home.x, r.home.z),
        `${scene}/${r.name} home center`,
      ).toBe(true);
      // The whole roam disc must stay inside the scene's own bounds.
      for (const [dx, dz] of [
        [r.home.r, 0],
        [-r.home.r, 0],
        [0, r.home.r],
        [0, -r.home.r],
      ])
        expect(
          spec.walkable(r.home.x + dx!, r.home.z + dz!),
          `${scene}/${r.name} rim ${dx},${dz}`,
        ).toBe(true);
    }
  }
});

test("Pikachu's summit home stays above the foothills and clear of gates and rocks", async () => {
  const { groundHeight, islandRocks } = await import("./src/index.js");
  const pikachu = residents.island!.find(r => r.species === "pikachu")!;
  expect(pikachu).toBeDefined();
  const { x, z, r } = pikachu.home;
  // Includes the initial +/-2-unit jitter as well as the complete roam disc.
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 16) {
    const px = x + Math.cos(angle) * r, pz = z + Math.sin(angle) * r;
    expect(groundHeight(px, pz)).toBeGreaterThan(39);
    expect(walkSpecs.island.walkable(px, pz)).toBe(true);
  }
  for (const gate of walkSpecs.island.gates)
    expect(Math.hypot(x - gate.x, z - gate.z) - r).toBeGreaterThan(gate.radius + 0.5);
  for (const rock of islandRocks())
    expect(Math.hypot(x - rock.x, z - rock.z) - r).toBeGreaterThan(rock.size + 0.6);
});

test("Sylveon's flower-garden home is clear of scene gates and fixed obstacles", async () => {
  const { staticObstacles } = await import("./src/index.js");
  const sylveon = residents.island!.find(r => r.species === "sylveon")!;
  expect(sylveon).toBeDefined();
  const { x, z, r } = sylveon.home;
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 16)
    expect(walkSpecs.island.walkable(x + Math.cos(angle) * r, z + Math.sin(angle) * r)).toBe(true);
  for (const gate of walkSpecs.island.gates)
    expect(Math.hypot(x - gate.x, z - gate.z) - r).toBeGreaterThan(gate.radius + 0.5);
  for (const obstacle of staticObstacles("island")) {
    const distance = obstacle.halfSize
      ? Math.hypot(Math.max(0, Math.abs(x - obstacle.x) - obstacle.halfSize.x), Math.max(0, Math.abs(z - obstacle.z) - obstacle.halfSize.z))
      : Math.hypot(x - obstacle.x, z - obstacle.z) - obstacle.r;
    expect(distance - r).toBeGreaterThan(1.6);
  }
});

test("Leafeon's woodland home south of the bookshop is clear of scene gates and fixed obstacles", async () => {
  const { staticObstacles } = await import("./src/index.js");
  const leafeon = residents.island!.find(r => r.species === "leafeon")!;
  expect(leafeon).toBeDefined();
  const { x, z, r } = leafeon.home;
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 16)
    expect(walkSpecs.island.walkable(x + Math.cos(angle) * r, z + Math.sin(angle) * r)).toBe(true);
  for (const gate of walkSpecs.island.gates)
    expect(Math.hypot(x - gate.x, z - gate.z) - r).toBeGreaterThan(gate.radius + 0.5);
  for (const obstacle of staticObstacles("island")) {
    const distance = obstacle.halfSize
      ? Math.hypot(Math.max(0, Math.abs(x - obstacle.x) - obstacle.halfSize.x), Math.max(0, Math.abs(z - obstacle.z) - obstacle.halfSize.z))
      : Math.hypot(x - obstacle.x, z - obstacle.z) - obstacle.r;
    expect(distance - r).toBeGreaterThan(1.6);
  }
  // Its roam disc does not overlap another companion's.
  for (const other of residents.island!)
    if (other !== leafeon)
      expect(Math.hypot(x - other.home.x, z - other.home.z)).toBeGreaterThan(r + other.home.r);
});

test("Zapdos's summit home stays above the foothills, clear of the gate and rocks, and off Pikachu's ground", async () => {
  const { groundHeight, islandRocks } = await import("./src/index.js");
  const zapdos = residents.island!.find(r => r.species === "zapdos")!;
  expect(zapdos.catchId).toBe("zapdos");
  const { x, z, r } = zapdos.home;
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 16) {
    const px = x + Math.cos(angle) * r, pz = z + Math.sin(angle) * r;
    expect(groundHeight(px, pz)).toBeGreaterThan(39);
    expect(walkSpecs.island.walkable(px, pz)).toBe(true);
  }
  for (const gate of walkSpecs.island.gates)
    expect(Math.hypot(x - gate.x, z - gate.z) - r).toBeGreaterThan(gate.radius + 0.5);
  for (const rock of islandRocks())
    expect(Math.hypot(x - rock.x, z - rock.z) - r).toBeGreaterThan(rock.size + 0.6);
  const pikachu = residents.island!.find(r => r.species === "pikachu")!;
  expect(Math.hypot(x - pikachu.home.x, z - pikachu.home.z)).toBeGreaterThan(r + pikachu.home.r);
});

test("the fighting bird's meadow home is walkable and clear of fixed obstacles and small companions", async () => {
  const { staticObstacles } = await import("./src/index.js");
  const fighter = residents.island!.find(r => r.species === "zapfist")!;
  expect(fighter.catchId).toBe("fighter");
  const { x, z, r } = fighter.home;
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 16)
    expect(walkSpecs.island.walkable(x + Math.cos(angle) * r, z + Math.sin(angle) * r)).toBe(true);
  for (const obstacle of staticObstacles("island")) {
    const distance = obstacle.halfSize
      ? Math.hypot(Math.max(0, Math.abs(x - obstacle.x) - obstacle.halfSize.x), Math.max(0, Math.abs(z - obstacle.z) - obstacle.halfSize.z))
      : Math.hypot(x - obstacle.x, z - obstacle.z) - obstacle.r;
    expect(distance - r).toBeGreaterThan(1.6);
  }
  for (const other of residents.island!)
    if (other !== fighter && other.home.r <= 4)
      expect(Math.hypot(x - other.home.x, z - other.home.z)).toBeGreaterThan(r + other.home.r);
});
