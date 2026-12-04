import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import {
  AnimalAnim,
  poses,
  useReducedMotion,
} from "./shared";

type BirdKind = "zapdos" | "zapfist";
/** Follows the user's drawing. Zapdos is yellow with red claws and a red tail
 *  root; the 格斗闪电鸟 is red with a charcoal crest. */
const plumage: Record<
  BirdKind,
  { body: string; belly: string; wing: string; tip: string; crest: string; beak: string; leg: string; foot: string; tail: string; tailRoot: string }
> = {
  zapdos: {
    body: "#f6cf2e", belly: "#ffe478", wing: "#f3c62a", tip: "#30333a", crest: "#f6cf2e",
    beak: "#3a3d44", leg: "#3a3d44", foot: "#d9463c", tail: "#f3c62a", tailRoot: "#d9463c",
  },
  zapfist: {
    body: "#d9463c", belly: "#f29070", wing: "#cd3a32", tip: "#30333a", crest: "#3a3d44",
    beak: "#3a3d44", leg: "#a8322c", foot: "#f6cf2e", tail: "#cd3a32", tailRoot: "#30333a",
  },
};

/** Upright, hawk-like bird with a feathered crest, spiked wings and a hooked
 *  beak. Wings fold along the back on the ground, spread and beat in the air
 *  (AnimalAnim.air). All motion consumes AnimalAnim, like every other species. */
function BirdMesh({ anim, kind }: { anim: AnimalAnim; kind: BirdKind }) {
  const body = useRef<T.Group>(null), head = useRef<T.Group>(null),
    eyes = useRef<T.Group>(null), jaw = useRef<T.Group>(null),
    tail = useRef<T.Group>(null);
  const wings = useRef<(T.Group | null)[]>([]), legs = useRef<(T.Group | null)[]>([]);
  const c = plumage[kind];
  const parts = useMemo(() => {
    const polygon = (points: [number, number][], depth: number) => {
      const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
      shape.closePath();
      const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      g.translate(0, 0, -depth / 2);
      return g;
    };
    const feather = (length: number, width: number): [number, number][] => [
      [0, width / 2], [length * 0.55, width * 0.44], [length, 0], [length * 0.55, -width * 0.44], [0, -width / 2],
    ];
    // Span runs along +x; the leading edge is +y. Five feather points trail behind.
    const edge: [number, number][] = [[2.08, 0], [2.3, -0.24], [1.84, -0.2], [1.98, -0.54], [1.52, -0.37], [1.58, -0.72], [1.16, -0.47], [1.12, -0.8], [0.8, -0.5], [0.62, -0.8], [0.42, -0.44], [0.1, -0.6], [0, -0.3]];
    const lead: [number, number][] = [[0, 0.17], [0.5, 0.22], [1.0, 0.24], [1.5, 0.22], [2.0, 0.2], [2.35, 0.3]];
    const crest = polygon(feather(1, 0.26), 0.05);
    crest.rotateZ(1.25); crest.rotateY(1.0);
    const tailFeather = polygon(feather(1.1, 0.34), 0.04);
    tailFeather.rotateZ(-Math.PI / 2); tailFeather.rotateX(Math.PI / 2);
    return {
      wing: polygon([...lead, ...edge], 0.045),
      // Dark tips stand a little proud of the wing on both faces; never coplanar.
      tips: polygon([[1.5, 0.22], [2.0, 0.2], [2.35, 0.3], ...edge.slice(0, 7)], 0.09),
      crest, tailFeather,
    };
  }, []);
  useEffect(() => () => Object.values(parts).forEach(g => g.dispose()), [parts]);
  const reduced = useReducedMotion();
  useFrame((_, dt) => {
    const t = reduced.current ? 0 : anim.phase;
    const air = anim.air ?? 0;
    const happy = anim.action === "pet" || anim.action === "greet";
    const resting = anim.action === "rest";
    const blend = 1 - Math.exp(-Math.min(dt, 0.05) * 9);
    const run = anim.moving && air < 0.5;
    // Long glides between bursts of flapping while aloft.
    const beat = Math.sin(t * 9) * (0.55 + 0.45 * Math.max(0, Math.sin(t * 0.7)));
    const flap = (0.16 + 0.5 * beat) * air;
    if (body.current) {
      const bob = air > 0 ? Math.sin(t * 3.1) * 0.06 : run ? Math.abs(Math.sin(t * 13)) * 0.06 : Math.sin(t * 2) * 0.012;
      body.current.position.y = T.MathUtils.lerp(body.current.position.y, (resting ? -0.3 : 0) + bob, blend);
      body.current.rotation.x = T.MathUtils.lerp(body.current.rotation.x, air * 0.32 + (resting ? 0.35 : 0), blend);
    }
    if (head.current) {
      head.current.rotation.x = T.MathUtils.lerp(head.current.rotation.x, poses[anim.action].neck * 0.5 - air * 0.32 + (happy ? Math.sin(t * 5) * 0.08 : 0), blend);
      head.current.rotation.z = Math.sin(t * (happy ? 3.2 : 0.8)) * (happy ? 0.12 : 0.03);
    }
    if (jaw.current) jaw.current.rotation.x = anim.mouth * 0.55;
    if (eyes.current) eyes.current.scale.y = t % 4.8 > 4.66 ? 0.12 : 1;
    wings.current.forEach((wing, i) => {
      if (!wing) return;
      const side = i === 0 ? -1 : 1;
      // Folded on the ground: hanging along the body, a little shorter, like a
      // cloak. In the air: full span, level, and beating.
      const lift =
        T.MathUtils.lerp(-1.2, flap + 0.12, air) + (happy ? Math.sin(t * 7 + i) * 0.12 * (0.4 + 0.6 * air) : 0);
      wing.rotation.z = T.MathUtils.lerp(wing.rotation.z, side * lift, blend);
      wing.rotation.y = T.MathUtils.lerp(wing.rotation.y, side * T.MathUtils.lerp(0.45, 0.2, air), blend);
      wing.scale.x = T.MathUtils.lerp(wing.scale.x, T.MathUtils.lerp(0.5, 1, air), blend);
    });
    legs.current.forEach((leg, i) => {
      if (!leg) return;
      const swing = run ? Math.sin(t * 13 + i * Math.PI) * 0.62 : 0;
      // Feet paddle while running and fold up under the tail in the air.
      leg.rotation.x = T.MathUtils.lerp(leg.rotation.x, T.MathUtils.lerp(swing, -1.15, air) + (resting ? 0.5 : 0), blend);
    });
    if (tail.current) {
      tail.current.rotation.x = T.MathUtils.lerp(tail.current.rotation.x, air * -0.25 + (resting ? 0.3 : 0) + Math.sin(t * 2.4) * 0.04, blend);
      tail.current.rotation.y = Math.sin(t * 1.7) * 0.06 * air;
    }
  });
  return <group ref={body} name={`${kind}-model`} scale={kind === "zapdos" ? 1 : 0.84}>
    {/* The torso leans forward; the paler chest sits proud of it. */}
    <mesh position={[0, 1.06, 0]} rotation={[0.22, 0, 0]} scale={[0.44, 0.62, 0.5]} castShadow>
      <sphereGeometry args={[1, 18, 14]} /><meshStandardMaterial color={c.body} roughness={0.88} />
    </mesh>
    <mesh position={[0, 0.98, 0.27]} rotation={[0.22, 0, 0]} scale={[0.3, 0.44, 0.26]} castShadow>
      <sphereGeometry args={[1, 16, 12]} /><meshStandardMaterial color={c.belly} roughness={0.9} />
    </mesh>
    <mesh position={[0, 1.52, 0.2]} rotation={[0.1, 0, 0]} scale={[0.23, 0.32, 0.23]} castShadow>
      <sphereGeometry args={[1, 14, 12]} /><meshStandardMaterial color={c.body} roughness={0.88} />
    </mesh>
    <group ref={head} position={[0, 1.9, 0.3]}>
      <mesh scale={[0.27, 0.27, 0.31]} castShadow>
        <sphereGeometry args={[1, 18, 14]} /><meshStandardMaterial color={c.body} roughness={0.88} />
      </mesh>
      {/* A hooked upper beak, fixed; the shorter lower jaw opens to call. */}
      <mesh position={[0, -0.01, 0.42]} rotation={[Math.PI / 2 - 0.08, 0, 0]} castShadow>
        <coneGeometry args={[0.105, 0.52, 8]} /><meshStandardMaterial color={c.beak} roughness={0.6} />
      </mesh>
      <group ref={jaw} position={[0, -0.075, 0.28]}>
        <mesh position={[0, 0, 0.16]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.07, 0.32, 8]} /><meshStandardMaterial color={c.beak} roughness={0.6} />
        </mesh>
      </group>
      <group ref={eyes}>
        {[-1, 1].map(s => <group key={s} position={[s * 0.165, 0.05, 0.215]} rotation={[0, s * 0.5, 0]}>
          <mesh scale={[0.07, 0.068, 0.03]}>
            <sphereGeometry args={[1, 12, 10]} /><meshStandardMaterial color="#fff6df" roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.004, 0.022]} scale={[0.034, 0.042, 0.012]}>
            <sphereGeometry args={[1, 10, 8]} /><meshStandardMaterial color="#15181d" roughness={0.4} />
          </mesh>
          <mesh position={[s * -0.012, 0.014, 0.031]}>
            <sphereGeometry args={[0.011, 8, 6]} /><meshBasicMaterial color="#ffffff" />
          </mesh>
          {/* A brow tilted towards the beak gives the steady look of the drawing. */}
          <mesh position={[s * -0.012, 0.082, 0.012]} rotation={[0, 0, s * 0.42]}>
            <boxGeometry args={[0.15, 0.034, 0.03]} /><meshStandardMaterial color={c.tip} roughness={0.9} />
          </mesh>
        </group>)}
      </group>
      {/* Four crest feathers, each tilted further back than the one before it. */}
      {([[0.5, 0.2, 0.1, 0], [0.62, 0.23, -0.02, 0.2], [0.55, 0.22, -0.13, 0.42], [0.42, 0.18, -0.22, 0.64]] as [number, number, number, number][]).map(([len, y, z, tilt], i) =>
        <mesh key={i} geometry={parts.crest} position={[0, y, z]} rotation={[tilt, 0, 0]} scale={len} castShadow>
          <meshStandardMaterial color={c.crest} roughness={0.88} side={T.DoubleSide} />
        </mesh>)}
    </group>
    {[-1, 1].map((side, i) => <group key={side} ref={el => { wings.current[i] = el; }} position={[side * 0.34, 1.36, 0.02]}>
      {/* The left wing is the same extrusion mirrored; it is thin, so both faces are drawn. */}
      <mesh geometry={parts.wing} rotation={[Math.PI / 2, 0, 0]} scale={[side, 1, 1]} castShadow>
        <meshStandardMaterial color={c.wing} roughness={0.88} side={T.DoubleSide} />
      </mesh>
      <mesh geometry={parts.tips} rotation={[Math.PI / 2, 0, 0]} scale={[side, 1, 1]}>
        <meshStandardMaterial color={c.tip} roughness={0.88} side={T.DoubleSide} />
      </mesh>
    </group>)}
    {[-1, 1].map((side, i) => <group key={side} ref={el => { legs.current[i] = el; }} position={[side * 0.17, 0.66, 0.03]}>
      <mesh position={[0, -0.08, 0]} scale={[0.115, 0.17, 0.125]} castShadow>
        <sphereGeometry args={[1, 12, 10]} /><meshStandardMaterial color={c.body} roughness={0.88} />
      </mesh>
      <mesh position={[0, -0.33, 0]}>
        <cylinderGeometry args={[0.034, 0.03, 0.42, 8]} /><meshStandardMaterial color={c.leg} roughness={0.7} />
      </mesh>
      {[-0.62, 0, 0.62].map(spread => <group key={spread} position={[0, -0.55, 0.02]} rotation={[0, spread, 0]}>
        <mesh position={[0, 0, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.032, 0.22, 6]} /><meshStandardMaterial color={c.foot} roughness={0.6} />
        </mesh>
      </group>)}
    </group>)}
    <mesh position={[0, 0.78, -0.42]} scale={[0.2, 0.12, 0.14]} castShadow>
      <sphereGeometry args={[1, 12, 8]} /><meshStandardMaterial color={c.tailRoot} roughness={0.88} />
    </mesh>
    <group ref={tail} position={[0, 0.8, -0.46]}>
      {[-0.4, 0, 0.4].map((spread, i) => <mesh key={spread} geometry={parts.tailFeather} rotation={[0, spread, 0]} scale={i === 1 ? 1.12 : 1} castShadow>
        <meshStandardMaterial color={c.tail} roughness={0.88} side={T.DoubleSide} />
      </mesh>)}
    </group>
  </group>;
}
export const ZapdosMesh = ({ anim }: { anim: AnimalAnim }) => <BirdMesh anim={anim} kind="zapdos" />;
export const ZapfistMesh = ({ anim }: { anim: AnimalAnim }) => <BirdMesh anim={anim} kind="zapfist" />;
