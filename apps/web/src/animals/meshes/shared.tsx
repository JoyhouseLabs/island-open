import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";

// What every animal's mesh is built from: the pose it is asked for, a mouth,
// legs, the pose table, and the player's wish for less motion. One species
// per file next to this one; `../AnimalMesh.tsx` says which species is drawn
// with which.

export type AnimalAction =
  | "none"
  | "sniff"
  | "rest"
  | "browse"
  | "drink"
  | "greet"
  | "pet";
export type AnimalAnim = {
  phase: number;
  moving: boolean;
  action: AnimalAction;
  /** 0 closed … 1 fully open; the animal drives it while calling out. */
  mouth: number;
  /** 0 on the ground … 1 fully aloft. Only the birds read it: wings spread and beat, legs tuck. */
  air?: number;
};

/** A little dark mouth line below the nose that opens while the animal
 *  calls. Closed it reads as a quiet smile. */
export function Mouth({
  anim,
  position,
  width = 0.12,
  color = "#3d4046",
}: {
  anim: AnimalAnim;
  position: [number, number, number];
  width?: number;
  color?: string;
}) {
  const mesh = useRef<T.Mesh>(null);
  useFrame(() => {
    if (!mesh.current) return;
    const open = anim.mouth;
    mesh.current.scale.set(1 - open * 0.25, 1 + open * 3.2, 1);
  });
  return (
    <mesh ref={mesh} position={position}>
      <boxGeometry args={[width, 0.022, 0.02]} />
      <meshStandardMaterial color={color} roughness={1} />
    </mesh>
  );
}

/** A leg that swings around its hip; used four times per animal. */
export function QuadLeg({
  x,
  z,
  w,
  h,
  color,
  anim,
  flip,
}: {
  x: number;
  z: number;
  w: number;
  h: number;
  color: string;
  anim: AnimalAnim;
  flip: number;
}) {
  const pivot = useRef<T.Group>(null);
  useFrame(() => {
    if (!pivot.current) return;
    const swing = anim.moving ? Math.sin(anim.phase * 7 + flip * Math.PI) * 0.5 : 0;
    pivot.current.rotation.x = swing;
  });
  return (
    <group ref={pivot} position={[x, h, z]}>
      <mesh position={[0, -h / 2, 0]} castShadow>
        <boxGeometry args={[w, h, w]} />
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
    </group>
  );
}

/** Pose targets per action; poses lerp so actions blend gently. */
export const poses: Record<
  AnimalAction,
  { neck: number; body: number; sink: number }
> = {
  none: { neck: 0, body: 0, sink: 0 },
  sniff: { neck: 0.55, body: 0.12, sink: 0.04 },
  rest: { neck: 0.2, body: -0.55, sink: 0.16 },
  browse: { neck: -0.55, body: 0.05, sink: 0 },
  drink: { neck: 1.15, body: 0.18, sink: 0.05 },
  greet: { neck: -0.15, body: 0, sink: 0 },
  pet: { neck: -0.25, body: 0, sink: 0 },
};

/** Whether the player asked for less motion, kept up to date while the
 *  animal is on screen. Read `current` in a frame; nothing wags when it is
 *  set. One listener for every animal instead of one per species. */
export function useReducedMotion() {
  const reduced = useRef(false);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reduced.current = preference.matches;
    };
    sync();
    preference.addEventListener("change", sync);
    return () => {
      preference.removeEventListener("change", sync);
    };
  }, []);
  return reduced;
}
