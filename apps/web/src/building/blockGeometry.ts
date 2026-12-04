import * as T from "three";
import type { BuildGrid, BlockValue } from "@island/contracts";
import { cellMin, cellKey, parseCell, blockTop } from "@island/world-core";
const faceData = [
  {
    n: [1, 0, 0],
    v: [
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
      [1, 0, 1],
    ],
  },
  {
    n: [-1, 0, 0],
    v: [
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
      [0, 0, 0],
    ],
  },
  {
    n: [0, 1, 0],
    v: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  {
    n: [0, -1, 0],
    v: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  },
  {
    n: [0, 0, 1],
    v: [
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
      [0, 0, 1],
    ],
  },
  {
    n: [0, 0, -1],
    v: [
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
    ],
  },
];
export function blockGeometries(
  grid: BuildGrid,
  entries: [string, BlockValue][],
  all: Map<string, BlockValue>,
) {
  const groups = new Map<
    string,
    { pos: number[]; uv: number[]; color: number[] }
  >();
  const corner: [number, number][] = [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0],
  ];
  for (const [k, v] of entries) {
    const c = parseCell(k),
      min = cellMin(c, grid);
    const key = `${v.definitionId}:${c.y >= 4 ? "high" : "low"}`;
    let group = groups.get(key);
    if (!group) {
      group = { pos: [], uv: [], color: [] };
      groups.set(key, group);
    }
    const data = group;
    for (const f of faceData) {
      const [dx, dy, dz] = f.n as [number, number, number];
      const neighbor = all.get(
        cellKey({ x: c.x + dx, y: c.y + dy, z: c.z + dz }),
      );
      const hidesFace =
        neighbor &&
        (neighbor.definitionId !== "island:glass" ||
          v.definitionId === "island:glass");
      const shade = dy === 1 ? 1 : dy === -1 ? 0.65 : dx ? 0.86 : 0.94;
      const vertex0 = f.v[0]!,
        vertexV = f.v[1]!,
        vertexU = f.v[3]!;
      const emit = (x: number, y: number, z: number, size: number) => {
        for (const index of [0, 1, 2, 0, 2, 3]) {
          const p = f.v[index]!,
            t = corner[index]!;
          data.pos.push(
            min.x + x + size * p[0]!,
            min.y + y + size * p[1]!,
            min.z + z + size * p[2]!,
          );
          if (size === 1) data.uv.push(t[0], t[1]);
          else {
            const px = x + size * p[0]! - vertex0[0]!,
              py = y + size * p[1]! - vertex0[1]!,
              pz = z + size * p[2]! - vertex0[2]!;
            // Preserve the original full-face texture coordinates at cut edges.
            data.uv.push(
              px * (vertexU[0]! - vertex0[0]!) +
                py * (vertexU[1]! - vertex0[1]!) +
                pz * (vertexU[2]! - vertex0[2]!),
              px * (vertexV[0]! - vertex0[0]!) +
                py * (vertexV[1]! - vertex0[1]!) +
                pz * (vertexV[2]! - vertex0[2]!),
            );
          }
          data.color.push(shade, shade, shade);
        }
      };
      if (!v.form && !neighbor?.form) {
        if (!hidesFace) emit(0, 0, 0, 1);
        continue;
      }
      // Subdivide only at shaped boundaries. Each exposed half-face is emitted once.
      for (const x of [0.25, 0.75])
        for (const z of [0.25, 0.75]) {
          const top = blockTop(v, x, z);
          for (const y of [0.25, 0.75]) {
            if (y >= top) continue;
            const nx = x + dx / 2,
              ny = y + dy / 2,
              nz = z + dz / 2;
            const inside =
              nx > 0 && nx < 1 && ny > 0 && ny < 1 && nz > 0 && nz < 1;
            if (inside && ny < blockTop(v, nx, nz)) continue;
            if (
              !inside &&
              neighbor &&
              hidesFace &&
              ny - dy < blockTop(neighbor, nx - dx, nz - dz)
            )
              continue;
            emit(x - 0.25, y - 0.25, z - 0.25, 0.5);
          }
        }
    }
  }
  return [...groups].map(([key, data]) => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(data.pos, 3),
    );
    geometry.setAttribute("uv", new T.Float32BufferAttribute(data.uv, 2));
    geometry.setAttribute("color", new T.Float32BufferAttribute(data.color, 3));
    geometry.computeVertexNormals();
    return { key, geometry };
  });
}
