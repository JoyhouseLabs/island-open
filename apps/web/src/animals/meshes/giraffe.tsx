import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import {
  AnimalAnim,
  Mouth,
  QuadLeg,
  poses,
} from "./shared";

export function GiraffeMesh({ anim }: { anim: AnimalAnim }) {
  const body = useRef<T.Group>(null),
    neck = useRef<T.Group>(null);
  useFrame(() => {
    const pose = poses[anim.action];
    if (body.current) {
      const hop =
        anim.action === "greet" || anim.action === "pet"
          ? Math.abs(Math.sin(anim.phase * 9)) * 0.12
          : anim.moving
            ? Math.abs(Math.sin(anim.phase * 6)) * 0.02
            : 0;
      body.current.position.y = -pose.sink + hop;
      body.current.rotation.x += (pose.body - body.current.rotation.x) * 0.1;
    }
    if (neck.current)
      neck.current.rotation.x +=
        (0.35 + pose.neck - neck.current.rotation.x) * 0.08;
  });
  return (
    <group ref={body}>
      <mesh position={[0, 1.85, 0]} castShadow>
        <boxGeometry args={[0.52, 0.62, 1.15]} />
        <meshStandardMaterial color="#d9b56a" roughness={0.95} />
      </mesh>
      {(
        [
          [0.27, 1.8, 0.25],
          [0.27, 1.95, -0.2],
          [-0.27, 1.78, -0.05],
          [0.2, 2.12, 0.05],
        ] as [number, number, number][]
      ).map(([x, y, z], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[0, i, 0.3]}>
          <boxGeometry args={[0.06, 0.2, 0.24]} />
          <meshStandardMaterial color="#a97f3e" roughness={1} />
        </mesh>
      ))}
      <group ref={neck} position={[0, 2.05, 0.48]} rotation={[0.35, 0, 0]}>
        <mesh position={[0, 0.6, 0]} castShadow>
          <boxGeometry args={[0.24, 1.35, 0.26]} />
          <meshStandardMaterial color="#d9b56a" roughness={0.95} />
        </mesh>
        <group position={[0, 1.35, 0.03]}>
          <mesh castShadow>
            <boxGeometry args={[0.24, 0.24, 0.42]} />
            <meshStandardMaterial color="#d9b56a" roughness={0.95} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh position={[s * 0.07, 0.2, 0]}>
                <cylinderGeometry args={[0.02, 0.02, 0.14, 6]} />
                <meshStandardMaterial color="#8a6a3a" roughness={1} />
              </mesh>
              <mesh position={[s * 0.07, 0.29, 0]}>
                <sphereGeometry args={[0.035, 8, 6]} />
                <meshStandardMaterial color="#6b4f2a" roughness={1} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, -0.04, 0.24]}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshStandardMaterial color="#6b4f2a" roughness={1} />
          </mesh>
          <Mouth anim={anim} position={[0, -0.11, 0.23]} width={0.1} color="#6b4f2a" />
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.16, 0.06, -0.06]} rotation={[0, 0, s * 0.6]}>
              <boxGeometry args={[0.14, 0.04, 0.1]} />
              <meshStandardMaterial color="#c9a355" roughness={1} />
            </mesh>
          ))}
        </group>
      </group>
      <QuadLeg x={-0.17} z={0.4} w={0.13} h={1.55} color="#c9a355" anim={anim} flip={0} />
      <QuadLeg x={0.17} z={0.4} w={0.13} h={1.55} color="#c9a355" anim={anim} flip={1} />
      <QuadLeg x={-0.17} z={-0.42} w={0.14} h={1.55} color="#c9a355" anim={anim} flip={1} />
      <QuadLeg x={0.17} z={-0.42} w={0.14} h={1.55} color="#c9a355" anim={anim} flip={0} />
      <mesh position={[0, 1.95, -0.62]} rotation={[0.5, 0, 0]}>
        <boxGeometry args={[0.06, 0.5, 0.06]} />
        <meshStandardMaterial color="#c9a355" roughness={1} />
      </mesh>
    </group>
  );
}
