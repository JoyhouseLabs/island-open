import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import * as T from "three";
import type { BuildGrid, Cell } from "@island/contracts";
import { cellMin, hitCell, pointCell } from "@island/world-core";
import { DRAG_THRESHOLD } from "../interaction/tap";
import type { BatchEditor } from "./types";

/** Primary gestures outline a selection. Only the panel's confirmation edits the world. */
export function BatchSelectionLayer({
  batch,
  grid,
  group,
  invalid,
}: {
  batch: BatchEditor;
  grid: BuildGrid;
  group: RefObject<T.Group | null>;
  invalid: boolean;
}) {
  const canvas = useThree((state) => state.gl.domElement);
  const camera = useThree((state) => state.camera);
  const current = useRef(batch);
  useLayoutEffect(() => {
    current.current = batch;
  }, [batch]);
  useEffect(() => {
    const ray = new T.Raycaster(),
      coords = new T.Vector2(),
      plane = new T.Plane(new T.Vector3(0, 1, 0));
    const intersection = new T.Vector3();
    let active: {
      id: number;
      start: Cell;
      downX: number;
      downY: number;
      first: boolean;
    } | null = null;
    const aim = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      coords.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      );
      ray.setFromCamera(coords, camera);
    };
    const endpoint = (start: Cell): Cell | null => {
      plane.constant = -(cellMin(start, grid).y + 0.01);
      if (!ray.ray.intersectPlane(plane, intersection)) return null;
      const p = pointCell(intersection, grid);
      return {
        x: Math.max(-1, Math.min(grid.width, p.x)),
        y: start.y,
        z: Math.max(-1, Math.min(grid.depth, p.z)),
      };
    };
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || !group.current) return;
      e.stopImmediatePropagation();
      aim(e);
      let start = current.current.selection?.start;
      const first = !start;
      if (!start) {
        const surfaces: T.Object3D[] = [];
        group.current.traverse((object) => {
          if (
            object.name === "build-pick-ground" ||
            object.name.startsWith("building:")
          )
            surfaces.push(object);
        });
        const hit = ray.intersectObjects(surfaces, false)[0];
        if (!hit?.face) return;
        start =
          hit.object.name === "build-pick-ground"
            ? pointCell(
                { x: hit.point.x, y: grid.origin.y, z: hit.point.z },
                grid,
              )
            : hitCell(hit.point, hit.face.normal, true, grid);
      }
      const end = first ? start : endpoint(start);
      if (!end) return;
      active = {
        id: e.pointerId,
        start,
        first,
        downX: e.clientX,
        downY: e.clientY,
      };
      canvas.setPointerCapture(e.pointerId);
      current.current.select(start, end);
    };
    const move = (e: PointerEvent) => {
      if (!active || e.pointerId !== active.id) return;
      e.stopImmediatePropagation();
      if (
        active.first &&
        Math.hypot(e.clientX - active.downX, e.clientY - active.downY) <=
          DRAG_THRESHOLD
      )
        return;
      aim(e);
      const end = endpoint(active.start);
      if (end) current.current.select(active.start, end);
    };
    const finish = (e: PointerEvent) => {
      if (!active || e.pointerId !== active.id) return;
      move(e);
      active = null;
      if (canvas.hasPointerCapture(e.pointerId))
        canvas.releasePointerCapture(e.pointerId);
    };
    const cancel = (e: PointerEvent) => {
      if (e.pointerId !== active?.id) return;
      active = null;
      current.current.cancel();
    };
    const swallowClick = (e: MouseEvent) => e.stopImmediatePropagation();
    canvas.addEventListener("pointerdown", down, true);
    canvas.addEventListener("pointermove", move, true);
    canvas.addEventListener("pointerup", finish, true);
    canvas.addEventListener("pointercancel", cancel, true);
    canvas.addEventListener("lostpointercapture", cancel, true);
    canvas.addEventListener("click", swallowClick, true);
    return () => {
      canvas.removeEventListener("pointerdown", down, true);
      canvas.removeEventListener("pointermove", move, true);
      canvas.removeEventListener("pointerup", finish, true);
      canvas.removeEventListener("pointercancel", cancel, true);
      canvas.removeEventListener("lostpointercapture", cancel, true);
      canvas.removeEventListener("click", swallowClick, true);
      if (active && canvas.hasPointerCapture(active.id))
        canvas.releasePointerCapture(active.id);
    };
  }, [canvas, camera, grid, group]);
  if (!batch.bounds) return null;
  const { min, max } = batch.bounds;
  const origin = cellMin(min, grid);
  const size: [number, number, number] = [
    max.x - min.x + 1,
    max.y - min.y + 1,
    max.z - min.z + 1,
  ];
  const color = invalid ? "#c55240" : "#469566";
  return (
    <group
      position={[
        origin.x + size[0] / 2,
        origin.y + size[1] / 2,
        origin.z + size[2] / 2,
      ]}
    >
      <mesh raycast={() => null}>
        <boxGeometry args={size} />
        <meshBasicMaterial
          transparent
          opacity={0.38}
          color={color}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
