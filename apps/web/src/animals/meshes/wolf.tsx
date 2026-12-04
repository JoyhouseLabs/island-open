import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import {
  AnimalAnim,
  Mouth,
  QuadLeg,
  poses,
} from "./shared";

export function WolfMesh({ anim }: { anim: AnimalAnim }) {
  const body = useRef<T.Group>(null),
    head = useRef<T.Group>(null),
    tail = useRef<T.Group>(null);
  useFrame(({ clock }) => {
    const pose = poses[anim.action];
    if (body.current) {
      const hop =
        anim.action === "greet" || anim.action === "pet"
          ? Math.abs(Math.sin(anim.phase * 10)) * 0.16
          : anim.moving
            ? Math.abs(Math.sin(anim.phase * 8)) * 0.035
            : 0;
      body.current.position.y = -pose.sink + hop;
      body.current.rotation.x += (pose.body - body.current.rotation.x) * 0.12;
    }
    if (head.current)
      head.current.rotation.x +=
        (pose.neck + (anim.action === "sniff" ? Math.sin(anim.phase * 5) * 0.14 : 0) -
          head.current.rotation.x) *
        0.12;
    if (tail.current)
      tail.current.rotation.y = Math.sin(anim.phase * 3.4) * 0.35;
  });
  return (
    <group ref={body}>
      <mesh position={[0, 0.72, 0]} scale={[0.42, 0.4, 0.72]} castShadow>
        <sphereGeometry args={[1, 14, 12]} />
        <meshStandardMaterial color="#8d939e" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.66, 0.4]} scale={[0.3, 0.28, 0.3]}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial color="#d7dade" roughness={0.95} />
      </mesh>
      <group ref={head} position={[0, 1.02, 0.56]}>
        <mesh castShadow>
          <boxGeometry args={[0.32, 0.28, 0.34]} />
          <meshStandardMaterial color="#8d939e" roughness={0.95} />
        </mesh>
        <mesh position={[0, -0.03, 0.22]}>
          <boxGeometry args={[0.16, 0.12, 0.12]} />
          <meshStandardMaterial color="#d7dade" roughness={0.95} />
        </mesh>
        <Mouth anim={anim} position={[0, -0.075, 0.283]} width={0.09} color="#4a3f37" />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.1, 0.21, 0]} rotation={[0, 0, s * 0.2]} castShadow>
            <coneGeometry args={[0.08, 0.2, 4]} />
            <meshStandardMaterial color="#7c828d" roughness={0.95} />
          </mesh>
        ))}
        <mesh position={[0, 0.02, 0.19]} scale={[0.13, 0.035, 0.02]}>
          <planeGeometry />
          <meshStandardMaterial
            color="#d9a15e"
            emissive="#d9a15e"
            emissiveIntensity={1.4}
          />
        </mesh>
      </group>
      <group ref={tail} position={[0, 0.86, -0.62]}>
        <mesh rotation={[0.7, 0, 0]} castShadow>
          <coneGeometry args={[0.16, 0.62, 7]} />
          <meshStandardMaterial color="#7c828d" roughness={0.95} />
        </mesh>
      </group>
      <QuadLeg x={-0.18} z={0.34} w={0.13} h={0.5} color="#7c828d" anim={anim} flip={0} />
      <QuadLeg x={0.18} z={0.34} w={0.13} h={0.5} color="#7c828d" anim={anim} flip={1} />
      <QuadLeg x={-0.18} z={-0.3} w={0.14} h={0.5} color="#7c828d" anim={anim} flip={1} />
      <QuadLeg x={0.18} z={-0.3} w={0.14} h={0.5} color="#7c828d" anim={anim} flip={0} />
    </group>
  );
}
