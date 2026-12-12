import { describe, expect, it } from "vitest";
import {
  BoxGeometry,
  Group,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Vector2,
} from "three";
import { flowerBeds } from "@island/world-core";
import { reportAgent, dropAgent } from "../animals/registry";
import { facingResident, viewArea } from "./IslandViewSensor";

describe("game view observation", () => {
  it("uses the rendered bed dimensions and a wider exit boundary", () => {
    const { x, z, w } = flowerBeds[0]!;
    expect(viewArea(x, z)).toBe("flowerbed");
    expect(viewArea(x + w / 2 + 2, z, "flowerbed")).toBe("flowerbed");
    expect(viewArea(x + w / 2 + 3, z, "flowerbed")).not.toBe("flowerbed");
  });
  it("turning a stationary camera changes the subject; an opaque wall blocks it", () => {
    const root = new Group(),
      camera = new PerspectiveCamera(50, 1, 0.1, 100);
    const residents = ["a", "b"].map((id, i) => {
      const mesh = new Mesh(new BoxGeometry(1, 1, 1));
      mesh.userData.companionResident = id;
      mesh.position.set(i * 4, 0, -5);
      root.add(mesh);
      reportAgent(id, { x: i * 4, z: -5, kind: "fox", name: id });
      return mesh;
    });
    const wall = new Mesh(new BoxGeometry(1, 1, 1));
    wall.position.set(2, 0, -2.5);
    root.add(wall);
    root.updateMatrixWorld(true);
    const ray = new Raycaster();
    try {
      ray.setFromCamera(new Vector2(), camera);
      expect(facingResident(residents, ray)?.id).toBe("a");
      camera.lookAt(4, 0, -5);
      camera.updateMatrixWorld();
      ray.setFromCamera(new Vector2(), camera);
      expect(facingResident(residents, ray)?.id).toBe("b");
      expect(facingResident([...residents, wall], ray)).toBeNull();
    } finally {
      dropAgent("a");
      dropAgent("b");
    }
  });
});
