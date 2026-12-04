import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import {
  AnimalAnim,
  Mouth,
  poses,
  useReducedMotion,
} from "./shared";

/** A thin curved leaf following a curve in the local Y–Z plane: a narrow
 *  stalk, serrated edges and a long taper to the tip. Its width spans the
 *  curve's plane and its broad faces look along ±X, so it reads as a leaf
 *  from the side yet stays a solid from any angle. `flat` stands the leaf in
 *  the X–Y plane instead, with its faces looking along ±Z. */
function leafBlade(points: [number, number, number][], width: number, thickness: number, jag = 0.16, flat = false) {
  const steps = 14, curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  // `across` is the thin direction; the leaf's width runs perpendicular to it and to the curve.
  const across = new T.Vector3(flat ? 0 : 1, 0, flat ? 1 : 0), sideways = new T.Vector3();
  const position: number[] = [], indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, p = curve.getPoint(t), tangent = curve.getTangent(t);
    // Stalk, broad shoulders near 40%, then a taper; alternate rings bite in as teeth.
    const outline = Math.min(1, 0.22 + t * 5) * Math.sin(Math.PI * (0.08 + 0.92 * t) ** 0.9) ** 0.7;
    const w = Math.max(0.004, width * outline * (i % 2 ? 1 + jag : 1));
    const th = Math.max(0.004, thickness * outline);
    sideways.crossVectors(across, tangent).normalize();
    position.push(
      p.x + sideways.x * w, p.y + sideways.y * w, p.z + sideways.z * w,
      p.x + across.x * th, p.y + across.y * th, p.z + across.z * th,
      p.x - sideways.x * w, p.y - sideways.y * w, p.z - sideways.z * w,
      p.x - across.x * th, p.y - across.y * th, p.z - across.z * th,
    );
    if (i < steps) for (let k = 0; k < 4; k++) {
      const a = i * 4 + k, b = i * 4 + (k + 1) % 4;
      indices.push(a, b, b + 4, a, b + 4, a + 4);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** One leaf from a shared blade geometry, placed by hand. `quaternion`
 *  replaces `rotation` where a pitch must be fanned around the vertical. */
function Leaf({ geometry, color, position, rotation = [0, 0, 0], quaternion, scale }: {
  geometry: T.BufferGeometry;
  color: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  quaternion?: T.Quaternion;
  scale: [number, number, number];
}) {
  return <mesh geometry={geometry} position={position} scale={scale} {...(quaternion ? { quaternion } : { rotation })} castShadow>
    <meshStandardMaterial color={color} roughness={0.86} />
  </mesh>;
}

/** Pitch a leaf, then turn the pitched leaf around the vertical: in that
 *  order, yawed copies fan out evenly like the leaves of a collar. */
const fan = (pitch: number, yaw: number) =>
  new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0, "YXZ"));

/** Cream coat under green leaves: leaf-capped ears, a curl over the brow,
 *  cheek and chest ruffs, ankle tufts and one broad serrated tail leaf. */
export function LeafeonMesh({ anim }: { anim: AnimalAnim }) {
  const body = useRef<T.Group>(null), head = useRef<T.Group>(null), tail = useRef<T.Group>(null), eyes = useRef<T.Group>(null);
  const legs = useRef<(T.Group | null)[]>([]), ears = useRef<(T.Group | null)[]>([]);
  const cream = "#f4e4b3", brown = "#8b5a2b", green = "#5fb994", pale = "#a3dcc0";
  const parts = useMemo(() => {
    const lathe = (rings: [number, number][]) => new T.LatheGeometry(rings.map(([r, y]) => new T.Vector2(r, y)), 14);
    const stalk: [number, number, number][] = [[0, 0, 0], [0, 0.35, -0.08], [0, 0.8, -0.2], [0, 1.1, -0.16]];
    return {
      ear: lathe([[0.065, 0], [0.17, 0.2], [0.17, 0.47], [0.1, 0.76], [0, 0.98]]),
      // The green cap wraps the upper ear a little proud of the cream, so the two shells never share a face.
      earCap: lathe([[0.15, 0.5], [0.182, 0.52], [0.168, 0.63], [0.13, 0.75], [0.112, 0.79], [0.06, 0.9], [0, 0.995]]),
      blade: leafBlade([[0, 0, 0], [0, 0.5, 0.05], [0, 1, 0.22]], 0.3, 0.05),
      frond: leafBlade([[0, 0, 0], [0.05, 0.5, 0], [0.2, 1, 0]], 0.3, 0.05, 0.1, true),
      curl: leafBlade([[0, 0, 0], [0, 0.34, 0.2], [0, 0.36, 0.5], [0, 0.12, 0.66]], 0.3, 0.05, 0.08),
      tail: leafBlade(stalk, 0.3, 0.045),
      vein: leafBlade(stalk, 0.05, 0.07, 0),
    };
  }, []);
  useEffect(() => () => Object.values(parts).forEach(g => g.dispose()), [parts]);
  const reduced = useReducedMotion();
  useFrame((_, dt) => {
    const t = reduced.current ? 0 : anim.phase, pose = poses[anim.action];
    const happy = anim.action === "pet" || anim.action === "greet";
    const blend = 1 - Math.exp(-Math.min(dt, 0.05) * 9);
    if (body.current) {
      body.current.position.y = -pose.sink * 0.7 + Math.sin(t * 2) * 0.012;
      body.current.rotation.x = T.MathUtils.lerp(body.current.rotation.x, pose.body * 0.25, blend);
    }
    if (head.current) {
      head.current.rotation.x = T.MathUtils.lerp(head.current.rotation.x, pose.neck * 0.6, blend);
      head.current.rotation.z = Math.sin(t * (happy ? 2.5 : 0.8)) * (happy ? 0.08 : 0.025);
    }
    if (tail.current) tail.current.rotation.z = Math.sin(t * (happy ? 4 : 1.6)) * (happy ? 0.24 : 0.1);
    if (eyes.current) eyes.current.scale.y = t % 5.4 > 5.24 ? 0.13 : 1;
    legs.current.forEach((leg, i) => { if (leg) leg.rotation.x = anim.moving ? Math.sin(t * 7 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.4 : 0; });
    ears.current.forEach((ear, i) => { if (ear) ear.rotation.z = (i ? -1 : 1) * (0.37 + Math.sin(t * 1.4 + i) * 0.035); });
  });
  return <group ref={body} name="leafeon-model">
    <mesh position={[0, 0.78, -0.08]} scale={[0.32, 0.35, 0.57]} castShadow>
      <sphereGeometry args={[1, 18, 14]} /><meshStandardMaterial color={cream} roughness={0.9} />
    </mesh>
    <mesh position={[0, 0.95, 0.33]} scale={[0.26, 0.4, 0.29]} castShadow>
      <sphereGeometry args={[1, 16, 12]} /><meshStandardMaterial color={cream} roughness={0.9} />
    </mesh>
    {/* Leaves hang from the front of the neck like a small collar; one tuft sweeps off the nape. */}
    {[-0.9, 0.9].map(yaw => <Leaf key={yaw} geometry={parts.blade} color={green} quaternion={fan(2.55, yaw)}
      position={[Math.sin(yaw) * 0.2, 0.99, 0.33 + Math.cos(yaw) * 0.26]} scale={[0.6, 0.5, 0.6]} />)}
    <Leaf geometry={parts.frond} color={green} position={[0, 0.99, 0.59]} rotation={[2.75, 0, 0]} scale={[0.55, 0.5, 0.55]} />
    <Leaf geometry={parts.blade} color={green} position={[0, 1.06, 0.05]} rotation={[-2, 0, 0]} scale={[0.6, 0.5, 0.6]} />
    <group ref={head} position={[0, 1.32, 0.42]}>
      <mesh scale={[0.36, 0.33, 0.34]} castShadow>
        <sphereGeometry args={[1, 20, 16]} /><meshStandardMaterial color={cream} roughness={0.9} />
      </mesh>
      <group ref={eyes} position={[0, -0.02, 0]}>
        {[-1, 1].map(side => <group key={side} position={[side * 0.16, 0, 0.294]} rotation={[0, side * 0.44, 0]}>
          <mesh scale={[0.1, 0.135, 0.03]}><sphereGeometry args={[1, 16, 12]} /><meshStandardMaterial color="#4a2a10" roughness={0.7} /></mesh>
          <mesh position={[0, 0, 0.022]} scale={[0.08, 0.112, 0.016]}><sphereGeometry args={[1, 16, 12]} /><meshStandardMaterial color="#a35d22" roughness={0.6} /></mesh>
          <mesh position={[-side * 0.022, 0.046, 0.036]} scale={[0.026, 0.042, 0.009]}><sphereGeometry args={[1, 12, 8]} /><meshBasicMaterial color="#fffbe8" /></mesh>
        </group>)}
      </group>
      {/* A flat face: the nose and mouth sit straight on the head, with no raised muzzle. */}
      <mesh position={[0, -0.1, 0.316]} scale={[0.032, 0.02, 0.02]}><sphereGeometry args={[1, 10, 8]} /><meshStandardMaterial color="#4a2a12" /></mesh>
      {/* The mouth lies along the curve of the face, so it stays on the surface as it opens. */}
      <group position={[0, -0.19, 0.273]} rotation={[0.6, 0, 0]}>
        <Mouth anim={anim} position={[0, 0, 0]} width={0.07} color="#6a4424" />
      </group>
      {/* A leaf curls forward over the brow; a second stands up behind it, facing front. */}
      <Leaf geometry={parts.curl} color={green} position={[0, 0.24, 0.1]} rotation={[-0.15, 0, 0]} scale={[0.62, 1, 0.62]} />
      <Leaf geometry={parts.frond} color={green} position={[0, 0.2, 0]} rotation={[-0.45, 0, 0]} scale={[0.5, 0.5, 0.5]} />
      {/* Leaf tufts sweep back below each ear, curling up at the tips. */}
      {[-1, 1].map(side => <Leaf key={side} geometry={parts.blade} color={green} position={[side * 0.27, -0.1, 0.06]} rotation={[-2.2, 0, -side * 0.4]} scale={[0.62, 0.6, 0.62]} />)}
      {[-1, 1].map((side, i) => <group key={side} ref={el => { ears.current[i] = el; }} position={[side * 0.21, 0.22, -0.015]} rotation={[-0.13, 0, -side * 0.37]} scale={[1, 0.9, 0.53]}>
        <mesh geometry={parts.ear} castShadow><meshStandardMaterial color={cream} roughness={0.9} /></mesh>
        <mesh geometry={parts.ear} position={[0, 0.1, 0.156]} scale={[0.5, 0.42, 0.2]}>
          <meshStandardMaterial color={brown} roughness={0.9} />
        </mesh>
        <mesh geometry={parts.earCap} castShadow><meshStandardMaterial color={green} roughness={0.86} /></mesh>
      </group>)}
    </group>
    {([[-0.23, 0.31], [0.23, 0.31], [-0.23, -0.42], [0.23, -0.42]] as const).map(([x, z], i) =>
      <group key={i} ref={el => { legs.current[i] = el; }} position={[x, 0.66, z]}>
        <mesh position={[0, -0.23, 0]} scale={[0.105, 0.3, 0.12]} castShadow>
          <sphereGeometry args={[1, 12, 10]} /><meshStandardMaterial color={cream} roughness={0.9} />
        </mesh>
        <mesh position={[0, -0.46, 0.035]} scale={[0.108, 0.18, 0.14]} castShadow>
          <sphereGeometry args={[1, 12, 10]} /><meshStandardMaterial color={cream} roughness={0.9} />
        </mesh>
        {/* Brown socks reach a third of the way up each leg. */}
        <mesh position={[0, -0.54, 0.045]} scale={[0.112, 0.12, 0.15]} castShadow>
          <sphereGeometry args={[1, 12, 10]} /><meshStandardMaterial color={brown} roughness={0.9} />
        </mesh>
        {i < 2 && <Leaf geometry={parts.blade} color={green} position={[0, -0.34, -0.1]} rotation={[-2.2, 0, 0]} scale={[0.42, 0.4, 0.42]} />}
      </group>)}
    <group ref={tail} position={[0, 0.92, -0.58]} scale={[1.25, 1.35, 1.1]}>
      <mesh geometry={parts.tail}><meshStandardMaterial color={green} roughness={0.86} /></mesh>
      {/* A paler midrib, thicker than the blade, stands proud of both faces. */}
      <mesh geometry={parts.vein}><meshStandardMaterial color={pale} roughness={0.86} /></mesh>
    </group>
  </group>;
}
