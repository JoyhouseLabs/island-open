import { useEffect, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as T from "three";
import { playerAgent, reportAgent, dropAgent } from "../animals/registry";
import { useReducedMotion } from "../animals/meshes/shared";
import { isDrag } from "../interaction/tap";

const porch: [number, number, number] = [5, 0, 12];
const boardwalkYaw = Math.atan2(-5, 8);
const robe = "#436866";
const lapel = "#a1b4a1";
const belt = "#ad7a47";
const skin = "#e6be9e";
const hair = "#31383b";
const frame = "#5b4334";
const cover = "#99584b";
const paper = "#f4e3ba";
const sides = [-1, 1];
const smile = new T.CatmullRomCurve3([
  new T.Vector3(-0.105, 0.205, 0.399),
  new T.Vector3(0, 0.18, 0.427),
  new T.Vector3(0.105, 0.205, 0.399),
]);

/** The library tutor stands with a book at waist level and greets nearby readers. */
export function TutorMesh({
  position = porch,
  alert = false,
  onClick,
}: {
  position?: [number, number, number];
  alert?: boolean;
  onClick?: () => void;
}) {
  const root = useRef<T.Group>(null);
  const head = useRef<T.Group>(null);
  const eyes = useRef<T.Group>(null);
  const turningArm = useRef<T.Group>(null);
  const page = useRef<T.Group>(null);
  const nearLastFrame = useRef(false);
  const greetingAge = useRef(Infinity);
  const [hover, setHover] = useState(false);
  const reducedMotion = useReducedMotion();
  const [x, , z] = position;

  useEffect(() => {
    reportAgent("tutor", { kind: "tutor", x, z, name: "小墨老师" });
    return () => dropAgent("tutor");
  }, [x, z]);
  useEffect(() => () => {
    if (hover) document.body.style.cursor = "auto";
  }, [hover]);

  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!onClick || isDrag(e)) return;
    e.stopPropagation();
    onClick();
  };

  useFrame(({ clock }, elapsed) => {
    if (!root.current || !head.current || !turningArm.current || !page.current || !eyes.current) return;
    const dt = Math.min(elapsed, 0.1);
    const reduced = reducedMotion.current;
    const player = playerAgent();
    const dx = (player?.x ?? x) - x;
    const dz = (player?.z ?? z) - z;
    const distance = Math.hypot(dx, dz);
    const near = !!player && distance < (nearLastFrame.current ? 6 : 4.6);
    if (near && !nearLastFrame.current) greetingAge.current = 0;
    nearLastFrame.current = near;
    greetingAge.current += dt;

    const facing = near && distance > 0.1 ? Math.atan2(dx, dz) : boardwalkYaw;
    const difference = facing - root.current.rotation.y;
    const step = Math.atan2(Math.sin(difference), Math.cos(difference));
    root.current.rotation.y += reduced ? step : step * (1 - Math.exp(-dt * 4));

    const time = clock.elapsedTime;
    const greeting = near && !reduced && greetingAge.current < 1.7;
    const wave = greeting ? Math.sin(Math.PI * greetingAge.current / 1.7) : 0;
    const turnAt = (time % 10 - 7.7) / 0.85;
    const turning = !reduced && !near && !hover && turnAt > 0 && turnAt < 1;
    const turn = turning ? T.MathUtils.smoothstep(turnAt, 0, 1) : 0;
    const arm = turningArm.current;
    const motion = reduced ? 1 : 1 - Math.exp(-dt * 10);
    arm.rotation.x = T.MathUtils.lerp(arm.rotation.x, -0.97 + 0.28 * wave - 0.19 * Math.sin(Math.PI * turn), motion);
    arm.rotation.z = T.MathUtils.lerp(arm.rotation.z, -0.42 + wave * (2.42 + (greeting ? 0.25 * Math.sin(greetingAge.current * 15) : 0)), motion);

    head.current.rotation.x = T.MathUtils.lerp(
      head.current.rotation.x,
      near || hover ? 0.04 - 0.10 * wave : 0.24 + (reduced ? 0 : Math.sin(time * 1.1) * 0.045),
      motion,
    );
    const blink = Math.max(0, 1 - Math.abs(time % 5.6 - 2.8) / 0.09);
    eyes.current.scale.y = reduced ? 1 : 1 - blink * 0.92;
    page.current.visible = turning;
    page.current.rotation.z = Math.PI * turn;
  });

  return (
    <group name="小墨老师" position={position}>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.5, 22]} />
        <meshStandardMaterial color="#a9895f" roughness={1} />
      </mesh>
      <group
        ref={root}
        rotation={[0, boardwalkYaw, 0]}
        onClick={click}
        onPointerOver={e => {
          if (!onClick) return;
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => setHover(false)}
      >
        {sides.map(side => (
          <mesh key={side} position={[side * 0.28, 0.12, 0.23]} scale={[1, 0.55, 1.5]} castShadow>
            <sphereGeometry args={[0.23, 9, 6]} />
            <meshStandardMaterial color={hair} roughness={1} />
          </mesh>
        ))}
        <mesh position={[0, 0.88, 0]} castShadow>
          <cylinderGeometry args={[0.48, 0.7, 1.36, 10]} />
          <meshStandardMaterial color={robe} roughness={0.92} />
        </mesh>
        <mesh position={[0, 1.7, 0]} castShadow>
          <sphereGeometry args={[0.53, 12, 9]} />
          <meshStandardMaterial color={robe} roughness={0.92} />
        </mesh>
        <mesh position={[0, 1.29, 0]}>
          <cylinderGeometry args={[0.54, 0.56, 0.13, 10]} />
          <meshStandardMaterial color={belt} roughness={0.88} />
        </mesh>
        {sides.map(side => (
          <mesh key={side} position={[side * 0.145, 1.82, 0.48]} rotation={[0, 0, side * -0.55]}>
            <boxGeometry args={[0.12, 0.5, 0.06]} />
            <meshStandardMaterial color={lapel} roughness={0.95} />
          </mesh>
        ))}
        <mesh position={[0, 2.15, 0]}>
          <cylinderGeometry args={[0.17, 0.21, 0.25, 10]} />
          <meshStandardMaterial color={skin} roughness={0.88} />
        </mesh>
        {sides.map(side => (
          <group
            key={side}
            ref={side === 1 ? turningArm : undefined}
            position={[side * 0.46, 1.83, 0.12]}
            rotation={[-0.97, 0, side * -0.42]}
          >
            <mesh position={[0, -0.27, 0]} castShadow>
              <cylinderGeometry args={[0.19, 0.145, 0.53, 8]} />
              <meshStandardMaterial color={robe} roughness={0.9} />
            </mesh>
            <mesh position={[0, -0.49, 0]}>
              <cylinderGeometry args={[0.15, 0.15, 0.09, 8]} />
              <meshStandardMaterial color={lapel} roughness={0.9} />
            </mesh>
            <mesh position={[0, -0.59, 0]} scale={[0.79, 1.12, 0.75]}>
              <sphereGeometry args={[0.123, 9, 7]} />
              <meshStandardMaterial color={skin} roughness={0.88} />
            </mesh>
          </group>
        ))}
        <group position={[0, 1.48, 0.65]} rotation={[0.19, 0, 0]}>
          {sides.map(side => (
            <group key={side} rotation={[0, 0, side * 0.16]}>
              <mesh position={[side * 0.233, -0.029, 0]} castShadow>
                <boxGeometry args={[0.46, 0.059, 0.58]} />
                <meshStandardMaterial color={cover} roughness={0.91} />
              </mesh>
              <mesh position={[side * 0.229, 0.031, 0]}>
                <boxGeometry args={[0.431, 0.055, 0.534]} />
                <meshStandardMaterial color={paper} roughness={0.93} />
              </mesh>
            </group>
          ))}
          <group ref={page} position={[0, 0.11, 0]} visible={false}>
            <mesh position={[0.216, 0, 0]}>
              <boxGeometry args={[0.421, 0.012, 0.515]} />
              <meshStandardMaterial color={paper} roughness={0.94} />
            </mesh>
          </group>
        </group>
        <group ref={head} position={[0, 2.2, 0]}>
          <mesh position={[0, 0.35, 0]} scale={[1, 1.04, 0.91]} castShadow>
            <sphereGeometry args={[0.46, 16, 12]} />
            <meshStandardMaterial color={skin} roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.43, -0.07]} scale={[1, 0.88, 0.99]} castShadow>
            <sphereGeometry args={[0.48, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
            <meshStandardMaterial color={hair} roughness={0.96} />
          </mesh>
          <mesh position={[0, 0.75, -0.17]} scale={[1, 0.96, 1.08]} castShadow>
            <sphereGeometry args={[0.185, 10, 8]} />
            <meshStandardMaterial color={hair} roughness={0.95} />
          </mesh>
          <mesh position={[0.07, 0.737, -0.122]} rotation={[0, -0.26, -0.12]}>
            <boxGeometry args={[0.59, 0.038, 0.044]} />
            <meshStandardMaterial color={belt} roughness={0.87} />
          </mesh>
          {sides.map(side => (
            <group key={side}>
              <mesh position={[side * 0.438, 0.32, 0]} scale={[0.72, 1, 0.67]}>
                <sphereGeometry args={[0.112, 9, 7]} />
                <meshStandardMaterial color={skin} roughness={0.9} />
              </mesh>
              <mesh position={[side * 0.178, 0.4, 0.413]} rotation={[0, side * 0.2, 0]}>
                <torusGeometry args={[0.129, 0.019, 7, 14]} />
                <meshStandardMaterial color={frame} roughness={0.85} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.406, 0.424]}>
            <boxGeometry args={[0.111, 0.03, 0.035]} />
            <meshStandardMaterial color={frame} roughness={0.86} />
          </mesh>
          <group ref={eyes} position={[0, 0.402, 0]}>
            {sides.map(side => (
              <mesh key={side} position={[side * 0.174, 0, 0.4]} scale={[1, 1.38, 0.65]}>
                <sphereGeometry args={[0.04, 9, 7]} />
                <meshStandardMaterial color={hair} roughness={0.93} />
              </mesh>
            ))}
          </group>
          <mesh>
            <tubeGeometry args={[smile, 8, 0.014, 5, false]} />
            <meshStandardMaterial color="#86564a" roughness={0.98} />
          </mesh>
        </group>
        <mesh position={[0, 3.32, 0]} visible={alert || hover}>
          <octahedronGeometry args={[0.13]} />
          <meshStandardMaterial color="#efc674" emissive="#e7ae54" emissiveIntensity={0.65} />
        </mesh>
      </group>
    </group>
  );
}
