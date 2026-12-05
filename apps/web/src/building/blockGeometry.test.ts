import { expect, test } from "vitest";
import {
  BufferGeometry,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from "three";
import { libraryGrid, type BlockValue } from "@island/contracts";
import { blockGeometries } from "./blockGeometry";

function area(geometry: BufferGeometry) {
  const p = geometry.getAttribute("position");
  let total = 0;
  for (let i = 0; i < p.count; i += 3) {
    const a = new Vector3().fromBufferAttribute(p, i);
    const ab = new Vector3().fromBufferAttribute(p, i + 1).sub(a);
    const ac = new Vector3().fromBufferAttribute(p, i + 2).sub(a);
    total += ab.cross(ac).length() / 2;
  }
  return total;
}

test("merged chunk mesh draws exposed partial faces and picks the two actual stair treads", () => {
  const cube: BlockValue = {
    definitionId: "island:wood",
    definitionVersion: 1,
    rotation: 0,
  };
  const cells = new Map<string, BlockValue>([
    ["0,0,0", cube],
    ["1,0,0", { ...cube, form: "slab" }],
  ]);
  const drawn = blockGeometries(libraryGrid, [...cells], cells);
  expect(drawn.reduce((sum, m) => sum + area(m.geometry), 0)).toBe(9);
  drawn.forEach((m) => m.geometry.dispose());
  cells.clear();
  for (const rotation of [0, 1, 2, 3] as const) {
    cells.set("0,0,0", { ...cube, form: "stairs", rotation });
    const { geometry } = blockGeometries(libraryGrid, [...cells], cells)[0]!;
    expect(area(geometry)).toBe(5.5);
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    const dx = [0, 1, 0, -1][rotation]!,
      dz = [1, 0, -1, 0][rotation]!;
    for (const direction of [-1, 1]) {
      const x = libraryGrid.origin.x + 0.5 + (direction * dx) / 4;
      const z = libraryGrid.origin.z + 0.5 + (direction * dz) / 4;
      const hit = new Raycaster(
        new Vector3(x, 4, z),
        new Vector3(0, -1, 0),
      ).intersectObject(mesh)[0];
      expect(hit?.point.y).toBe(direction === 1 ? 1 : 0.5);
    }
    geometry.dispose();
    mesh.material.dispose();
  }
});

test("picking an upper door panel follows the same hinge as walking", () => {
  const origin = libraryGrid.origin;
  for (const opened of [false, true]) {
    const cells = new Map<string, BlockValue>();
    for (const [y, door] of (opened
      ? (["lowerOpen", "upperOpen"] as const)
      : (["lowerClosed", "upperClosed"] as const)
    ).entries()) {
      cells.set(`0,${y},0`, {
        definitionId: "island:wood",
        definitionVersion: 1,
        rotation: 0,
        door,
      });
    }
    const meshes = blockGeometries(libraryGrid, [...cells], cells);
    expect(meshes).toHaveLength(1);
    const mesh = new Mesh(meshes[0]!.geometry, new MeshBasicMaterial());
    const hit = new Raycaster(
      new Vector3(origin.x + 0.5, 1.4, origin.z - 1),
      new Vector3(0, 0, 1),
    ).intersectObject(mesh);
    expect(hit.length > 0).toBe(!opened);
    mesh.material.dispose();
    mesh.geometry.dispose();
  }
});
