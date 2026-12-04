import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import {
  AnimalAnim,
  Mouth,
  QuadLeg,
  poses,
} from "./shared";

export function PandaMesh({ anim }: { anim: AnimalAnim }) {
  const body = useRef<T.Group>(null),
    head = useRef<T.Group>(null);
  useFrame(({ clock }) => {
    const pose = poses[anim.action];
    if (body.current) {
      body.current.rotation.x +=
        (pose.body - body.current.rotation.x) * 0.12;
      const hop =
        anim.action === "greet" || anim.action === "pet"
          ? Math.abs(Math.sin(anim.phase * 10)) * 0.18
          : anim.moving
            ? Math.abs(Math.sin(anim.phase * 7)) * 0.03
            : 0;
      body.current.position.y = -pose.sink + hop;
    }
    if (head.current)
      head.current.rotation.x +=
        (pose.neck + (anim.action === "sniff" ? Math.sin(anim.phase * 5) * 0.12 : 0) -
          head.current.rotation.x) *
        0.12;
  });
  return (
    <group ref={body}>
      <mesh position={[0, 0.62, 0]} scale={[0.56, 0.44, 0.66]} castShadow>
        <sphereGeometry args={[1, 14, 12]} />
        <meshStandardMaterial color="#f2f0e8" roughness={0.95} />
      </mesh>
      <group ref={head} position={[0, 0.98, 0.4]}>
        <mesh castShadow>
          <sphereGeometry args={[0.3, 14, 12]} />
          <meshStandardMaterial color="#f2f0e8" roughness={0.95} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.21, 0.24, -0.02]} castShadow>
            <sphereGeometry args={[0.1, 10, 8]} />
            <meshStandardMaterial color="#3d4046" roughness={0.95} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.12, 0.05, 0.26]} rotation={[0, 0, s * 0.5]}>
            <boxGeometry args={[0.12, 0.08, 0.02]} />
            <meshStandardMaterial color="#3d4046" roughness={1} />
          </mesh>
        ))}
        <mesh position={[0, -0.06, 0.29]}>
          <sphereGeometry args={[0.05, 8, 8]} />
          <meshStandardMaterial color="#3d4046" roughness={1} />
        </mesh>
        <Mouth anim={anim} position={[0, -0.155, 0.288]} width={0.13} />
      </group>
      <QuadLeg x={-0.24} z={0.3} w={0.17} h={0.42} color="#3d4046" anim={anim} flip={0} />
      <QuadLeg x={0.24} z={0.3} w={0.17} h={0.42} color="#3d4046" anim={anim} flip={1} />
      <QuadLeg x={-0.24} z={-0.28} w={0.18} h={0.42} color="#3d4046" anim={anim} flip={1} />
      <QuadLeg x={0.24} z={-0.28} w={0.18} h={0.42} color="#3d4046" anim={anim} flip={0} />
    </group>
  );
}
