import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import {
  FISH_RULES,
  fishColors,
  type FishPond,
  pondFish,
  type PondFish,
  scareFish,
  swimFish,
} from "@island/world-core";

/**
 * A tap on the water: where, from the pond's centre; when, on the scene
 * clock; and which tap it is, so the fish can tell a new one from one they
 * have already answered.
 */
export type PondTap = { x: number; z: number; at: number; n: number };
export type PondTaps = { current: PondTap | null };

/** Notes a tap on the water for the fish, and whatever else answers it. */
export function noteTap(taps: PondTaps, x: number, z: number, at: number) {
  taps.current = { x, z, at, n: (taps.current?.n ?? 0) + 1 };
}

/** A flat fin, drawn as an outline. */
function fin(points: [number, number][]) {
  const shape = new T.Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  return new T.ShapeGeometry(shape);
}
// The fish looks toward +z. Each fin is turned flat or upright on it below.
const tailFin = fin([
  [0, 0],
  [-0.2, 0.4],
  [0, 0.28],
  [0.2, 0.4],
]); // +y runs to the tail's end
const backFin = fin([
  [-0.2, 0],
  [0.12, 0],
  [-0.14, 0.2],
]); // +x forward, +y up
const sideFin = fin([
  [0, 0],
  [0.24, 0.1],
  [0.2, -0.08],
]); // +x outward, +y forward

/**
 * The koi of one pond. The water is drawn opaque, so the fish swim right at
 * its surface and show as backs, fins and tails. They weave about, turn back
 * at the bank, and dart away when the water is tapped near them. Decorations
 * only: not residents, nothing to click, the same on every visit.
 */
export default function PondFish({
  seed,
  pond,
  level,
  low,
  taps,
  variant = 0,
}: {
  seed: number;
  pond: FishPond;
  /** Tells the ponds of one world apart, so their fish are not placed alike. */
  variant?: number;
  /** How high the water is; the fish swim right at it. */
  level: number;
  low: boolean;
  /** Taps on this pond: each new one sends the fish near it darting. */
  taps: PondTaps;
}) {
  // The low detail level keeps every other fish, so it keeps every other colour.
  const fish = useMemo(
    () => pondFish(seed + variant, pond).filter((_, i) => !low || i % 2 === 0),
    [seed, variant, pond.rx, pond.rz, low],
  );
  const groups = useRef<(T.Group | null)[]>([]);
  const tails = useRef<(T.Group | null)[]>([]);
  const answered = useRef(0);
  const reduced = useRef(false);
  const clock = useThree((s) => s.clock);
  useEffect(() => {
    // With a reduced-motion preference the fish still swim, but do not wag.
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reduced.current = preference.matches;
    };
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);
  useFrame((_, dt) => {
    const tap = taps.current;
    if (tap && tap.n !== answered.current) {
      answered.current = tap.n;
      scareFish(fish, tap.x, tap.z);
    }
    const now = clock.elapsedTime;
    swimFish(fish, dt, pond, now);
    fish.forEach((f, i) => {
      const group = groups.current[i];
      if (!group) return;
      group.position.set(
        f.x,
        level + (reduced.current ? 0 : Math.sin(now * 1.1 + f.phase) * 0.012),
        f.z,
      );
      const beat = f.darting > 0 ? 15 : 5.5;
      group.rotation.y =
        f.heading +
        (reduced.current ? 0 : Math.sin(now * beat + f.phase) * 0.08);
      group.scale.setScalar(f.size);
      const tail = tails.current[i];
      if (tail)
        tail.rotation.y = reduced.current
          ? 0
          : Math.sin(now * beat + f.phase - 0.7) * 0.5;
    });
  });
  return (
    <>
      {fish.map((f, i) => {
        const color = fishColors[f.color % fishColors.length]!;
        return (
          <group
            key={i}
            name="pond-fish"
            ref={(g) => {
              groups.current[i] = g;
            }}
          >
            {/* The body sits half under the water; only its back shows. */}
            <mesh position={[0, -0.025, 0]} scale={[0.19, 0.085, 0.42]}>
              <sphereGeometry args={[1, 8, 6]} />
              <meshStandardMaterial color={color} flatShading roughness={0.6} />
            </mesh>
            // The tail swings on a pivot at the back of the body.
            <group
              position={[0, 0.035, -0.38]}
              ref={(g) => {
                tails.current[i] = g;
              }}
            >
              <mesh geometry={tailFin} rotation={[-Math.PI / 2, 0, 0]}>
                <meshStandardMaterial
                  color={color}
                  flatShading
                  roughness={0.7}
                  side={T.DoubleSide}
                />
              </mesh>
            </group>
            <mesh
              geometry={backFin}
              rotation={[0, -Math.PI / 2, 0]}
              position={[0, 0.03, 0.02]}
            >
              <meshStandardMaterial
                color={color}
                flatShading
                roughness={0.7}
                side={T.DoubleSide}
              />
            </mesh>
            {[-1, 1].map((side) => (
              <group
                key={side}
                position={[side * 0.15, 0.035, 0.14]}
                rotation={[0, side * 0.45, 0]}
                scale={[side, 1, 1]}
              >
                <mesh geometry={sideFin} rotation={[-Math.PI / 2, 0, 0]}>
                  <meshStandardMaterial
                    color={color}
                    flatShading
                    roughness={0.7}
                    side={T.DoubleSide}
                  />
                </mesh>
              </group>
            ))}
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * 0.075, 0.035, 0.24]}>
                <sphereGeometry args={[0.025, 6, 5]} />
                <meshStandardMaterial color="#22262b" roughness={0.5} />
              </mesh>
            ))}
          </group>
        );
      })}
    </>
  );
}
