import { useLayoutEffect, useMemo, useRef } from "react";
import {
  Canvas,
  useFrame,
  useThree,
  type ThreeEvent,
} from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as T from "three";
import { playerBody, type Cell, type PackPreview } from "@island/contracts";
import type { CompiledPackSpace, PackSpot } from "@island/world-core";
import { isDrag } from "../interaction/tap";

export type Walk = { to: PackSpot; path: Cell[] };
type Props = {
  scene: PackPreview["scenes"][number];
  world: CompiledPackSpace;
  spot: PackSpot;
  walk?: Walk;
  move: (to?: PackSpot) => void;
  arrive: (to: PackSpot) => void;
  reset: number;
  children?: React.ReactNode;
  low?: boolean;
};

function Camera({ reset, size }: Pick<Props, "reset"> & { size: number }) {
  const { camera, size: viewport, invalidate } = useThree();
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const zoom = Math.min(
    viewport.width / (size * 0.86),
    viewport.height / (size * 0.64),
  );
  useLayoutEffect(() => {
    camera.position.set(11, 19, 37);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    controls.current?.target.set(0, 1.6, 0);
    controls.current?.update();
    invalidate();
  }, [camera, zoom, reset, invalidate]);
  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      minZoom={zoom * 0.6}
      maxZoom={zoom * 3}
      maxPolarAngle={1.43}
      minPolarAngle={0.24}
    />
  );
}

type Instance = [
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
];
function Batch({
  items,
  kind = "box",
  fade = false,
  pick,
}: {
  items: Instance[];
  kind?: "box" | "cone" | "flower";
  fade?: boolean;
  pick?: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const ref = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new T.Matrix4();
    items.forEach(([x, y, z, w, h, d, color], i) => {
      mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z));
      mesh.setColorAt(i, new T.Color(color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, items.length]}
      castShadow={!fade}
      receiveShadow
      onClick={pick}
    >
      {kind === "cone" ? (
        <coneGeometry args={[1, 1, 7]} />
      ) : kind === "flower" ? (
        <dodecahedronGeometry args={[1]} />
      ) : (
        <boxGeometry />
      )}
      <meshStandardMaterial
        flatShading
        transparent={fade}
        opacity={fade ? 0.065 : 1}
        depthWrite={!fade}
      />
    </instancedMesh>
  );
}

// Decorative foliage stays outside the walkable board. Ground flecks have no volume.
function Border({
  size,
  world,
  color,
}: {
  size: number;
  world: CompiledPackSpace;
  color: string;
}) {
  const { trunks, leaves, flecks, path } = useMemo(() => {
    const trunks: Instance[] = [],
      leaves: Instance[] = [],
      flecks: Instance[] = [],
      path: Instance[] = [];
    // Scenery continues under the trees, outside the playable edge.
    trunks.push([0, -0.63, 0, size + 6, 1.2, size + 6, color]);
    const groundStops = world.stops.filter((s) => s.spot.surface === "ground");
    const trail = new Set<string>();
    for (let i = 1; i < groundStops.length; i++) {
      const points = world.route(
        groundStops[i - 1]!.spot,
        groundStops[i]!.spot,
      )!;
      for (const p of points) {
        if (p.y !== 0 || p.x % 1 === 0 || p.z % 1 === 0) continue;
        const x = Math.floor(p.x) + 0.5,
          z = Math.floor(p.z) + 0.5;
        const key = x + "," + z;
        if (trail.has(key)) continue;
        trail.add(key);
        path.push([
          x,
          0.015,
          z,
          0.91,
          0.03,
          0.91,
          (x + z) % 2 ? "#e4c893" : "#e7d2a4",
        ]);
      }
    }
    const half = size / 2;
    for (let i = 0; i < 40; i++) {
      const x = i < 20 ? (i - 10) * 1.65 : (i % 2 ? -1 : 1) * (half + 1.5);
      const z =
        i < 20
          ? -half - 1.6 + (i % 3) * 0.35
          : Math.floor((i - 20) / 2) * 2.8 - half;
      const height = 3.5 + ((i * 31) % 7) * 0.57;
      trunks.push([x, height * 0.17, z, 0.48, height * 0.34, 0.48, "#855838"]);
      for (let l = 0; l < 3; l++) {
        const r = height * (0.32 - l * 0.057);
        leaves.push([
          x,
          height * (0.42 + l * 0.19),
          z,
          r,
          height * 0.54,
          r,
          ["#286b56", "#449362", "#84b962"][l]!,
        ]);
      }
    }
    for (let i = 1; i < 420; i++) {
      const x = Math.sin(i * 73.56) * half * 0.98,
        z = Math.cos(i * 5.92) * half * 0.98;
      if (trail.has(Math.floor(x) + 0.5 + "," + (Math.floor(z) + 0.5)))
        continue;
      if (i % 7 === 0) {
        flecks.push([x, 0.043, z, 0.43, 0.05, 0.23, "#92bb56"]);
        for (let j = -1; j <= 1; j++)
          flecks.push([
            x + 0.17 * j,
            0.12 + 0.06 * (1 - Math.abs(j)),
            z + 0.1 * j,
            0.095,
            0.09,
            0.09,
            i % 3 === 0 ? "#ffa681" : "#fff9b5",
          ]);
        continue;
      }
      const r = i % 4 === 0 ? 0.085 : 0.19;
      flecks.push([
        x,
        0.023,
        z,
        r,
        0.02,
        r * 0.62,
        i % 4 === 0
          ? i % 3 === 0
            ? "#fffdec"
            : "#ffcf56"
          : i % 2
            ? "#8bbb64"
            : "#c9df8c",
      ]);
    }
    return { trunks, leaves, flecks, path };
  }, [size, world, color]);
  return (
    <>
      <Batch items={path} />
      <Batch items={trunks} />
      <Batch items={leaves} kind="cone" />
      <Batch items={flecks} kind="flower" />
    </>
  );
}

function Structures({
  world,
  spot,
  move,
}: Pick<Props, "world" | "spot" | "move">) {
  const groups = useMemo(() => {
    const overhead = new Set(
      world.solids
        .filter(
          ({ min, max }) =>
            min.y >= spot.y + playerBody.height &&
            spot.x > min.x &&
            spot.x < max.x &&
            spot.z > min.z &&
            spot.z < max.z,
        )
        .map((s) => s.surface),
    );
    const groups = [false, true].map((fade) => ({
      fade,
      items: [] as Instance[],
      ids: [] as string[],
    }));
    for (const { min, max, kind, surface } of world.solids) {
      const group =
        groups[
          overhead.has(surface) &&
          Math.abs(min.x + 0.5 - spot.x) <= 1.5 &&
          Math.abs(min.z + 0.5 - spot.z) <= 1.5
            ? 1
            : 0
        ]!;
      const x = (min.x + max.x) / 2,
        y = (min.y + max.y) / 2,
        z = (min.z + max.z) / 2;
      const w = max.x - min.x,
        h = max.y - min.y,
        d = max.z - min.z;
      const stone = kind === "pillar";
      const alternate = (min.x + min.z) % 2 === 0;
      const frame = stone ? "#8b796d" : max.y > 4 ? "#953f32" : "#935231";
      const top = stone
        ? "#cec4a5"
        : max.y > 4
          ? alternate
            ? "#d76848"
            : "#e07850"
          : alternate
            ? "#ecae60"
            : "#f5c278";
      group.items.push(
        [x, y - 0.08, z, w - 0.008, h - 0.16, d - 0.008, frame],
        [x, max.y - 0.08, z, w - 0.024, 0.16, d - 0.024, top],
      );
      group.ids.push(surface, surface);
    }
    return groups;
  }, [world, spot]);
  return (
    <>
      {groups.map(({ items, ids, fade }) => (
        <Batch
          key={String(fade)}
          fade={fade}
          items={items}
          pick={
            fade
              ? undefined
              : (e) => {
                  if (isDrag(e)) return;
                  e.stopPropagation();
                  move(world.at(e.point.x, e.point.z, ids[e.instanceId!]!));
                }
          }
        />
      ))}
    </>
  );
}

function Walker({
  spot,
  walk,
  arrive,
}: Pick<Props, "spot" | "walk" | "arrive">) {
  const root = useRef<T.Group>(null);
  const left = useRef<T.Mesh>(null),
    right = useRef<T.Mesh>(null);
  const progress = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    progress.current = 0;
    root.current!.position.set(spot.x, spot.y, spot.z);
    left.current!.position.z = right.current!.position.z = 0;
    invalidate();
  }, [spot, walk, invalidate]);
  useFrame((_, dt) => {
    if (!walk) return;
    const { path, to } = walk;
    if (progress.current >= path.length - 1) return;
    const p = (progress.current = Math.min(
      path.length - 1,
      progress.current + Math.min(dt, 0.09) * 48,
    ));
    const a = path[Math.floor(p)]!,
      b = path[Math.min(path.length - 1, Math.floor(p) + 1)]!,
      t = p % 1;
    const avatar = root.current!;
    avatar.position.set(
      a.x + (b.x - a.x) * t,
      a.y + (b.y - a.y) * t,
      a.z + (b.z - a.z) * t,
    );
    if (a.x !== b.x || a.z !== b.z)
      avatar.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    left.current!.position.z = Math.sin(p * 0.53) * 0.13;
    right.current!.position.z = -left.current!.position.z;
    if (p === path.length - 1) arrive(to);
    else invalidate();
  });
  return (
    <group ref={root}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.06}>
        <ringGeometry args={[0.57, 0.65, 40]} />
        <meshBasicMaterial color="#fff6b3" />
      </mesh>
      {[-1, 1].map((sign) => (
        <mesh
          key={sign}
          ref={sign === 1 ? left : right}
          position={[sign * 0.16, 0.18, 0]}
          castShadow
        >
          <capsuleGeometry args={[0.12, 0.12, 4, 8]} />
          <meshStandardMaterial color="#244259" />
        </mesh>
      ))}
      <mesh position-y={0.59} castShadow>
        <cylinderGeometry args={[0.27, 0.36, 0.59, 10]} />
        <meshStandardMaterial color="#e85830" />
      </mesh>
      <mesh position={[0, 0.62, -0.3]} castShadow>
        <boxGeometry args={[0.44, 0.46, 0.22]} />
        <meshStandardMaterial color="#167375" />
      </mesh>
      <mesh position-y={1.13} castShadow>
        <sphereGeometry args={[0.385, 16, 12]} />
        <meshStandardMaterial color="#ffdaa3" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.132, 1.105, 0.358]}>
          <sphereGeometry args={[0.043, 8, 6]} />
          <meshBasicMaterial color="#382a28" />
        </mesh>
      ))}
      <mesh position-y={1.38} castShadow>
        <cylinderGeometry args={[0.55, 0.57, 0.079, 18]} />
        <meshStandardMaterial color="#ffbe31" />
      </mesh>
      <mesh position-y={1.53} castShadow>
        <cylinderGeometry args={[0.29, 0.38, 0.28, 16]} />
        <meshStandardMaterial color="#ffd751" />
      </mesh>
      <mesh position-y={1.47}>
        <cylinderGeometry args={[0.37, 0.39, 0.09, 16]} />
        <meshStandardMaterial color="#ae4927" />
      </mesh>
    </group>
  );
}

export default function Grove(props: Props) {
  const { scene, world, spot, move, reset } = props;
  const size = scene.ground.size;
  return (
    <Canvas
      orthographic
      shadows={!props.low}
      frameloop="demand"
      dpr={props.low ? 1 : [1, 1.7]}
      camera={{ position: [11, 19, 37], near: 0.1, far: 140 }}
    >
      <color attach="background" args={[scene.sky.day]} />
      <Camera size={size} reset={reset} />
      <hemisphereLight args={["#fff9ed", "#ffdfc0", 1.6]} />
      <directionalLight
        position={[-10, 20, 9]}
        intensity={2}
        castShadow
        shadow-mapSize={[1536, 1536]}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-normalBias={0.025}
      />
      <mesh
        receiveShadow
        position-y={-0.52}
        onClick={(e) => {
          if (isDrag(e)) return;
          e.stopPropagation();
          move(world.at(e.point.x, e.point.z, "ground"));
        }}
      >
        <boxGeometry args={[size, 1.04, size]} />
        <meshStandardMaterial color={scene.ground.color} />
      </mesh>
      <Border size={size} world={world} color={scene.ground.color} />
      <Structures {...props} />
      {world.stops.map(({ id, spot: p }) =>
        p === spot ? null : (
          <group
            key={id}
            position={[p.x, p.y + 0.05, p.z]}
            onClick={(e) => {
              if (isDrag(e)) return;
              e.stopPropagation();
              move(p);
            }}
          >
            <mesh rotation-x={-Math.PI / 2}>
              <ringGeometry args={[0.32, 0.45, 32]} />
              <meshBasicMaterial color="#ffffed" />
            </mesh>
            <mesh position-y={0.56} castShadow>
              <octahedronGeometry args={[0.29]} />
              <meshStandardMaterial
                color={p.y ? "#ff8833" : "#00ac98"}
                flatShading
              />
            </mesh>
          </group>
        ),
      )}
      <Walker {...props} />
      {props.children}
    </Canvas>
  );
}
