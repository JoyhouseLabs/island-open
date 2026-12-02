import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { groundHeight, isWildCatch } from "@island/world-core";
import { playerAgent } from "../animals/registry";
import { beginFight } from "./fight";
import { BALL } from "./motion";
import {
  birdRuntime,
  catchAgentId,
  notifyBirds,
  setBirds,
  STARTLE,
  startles,
  useBirds,
  type BallThrow,
} from "./store";
import { targetHeight, targetPose } from "./targets";

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** A ball: white below, red above, a dark band and a button. The parts differ
 *  in size so that no two of them share a surface. */
function BallMesh() {
  return (
    <group>
      <mesh castShadow>
        <sphereGeometry args={[0.2, 16, 12]} />
        <meshStandardMaterial color="#f4f1e6" roughness={0.55} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.204, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#d9463c" roughness={0.5} side={T.DoubleSide} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.2, 0.028, 8, 24]} />
        <meshStandardMaterial color="#2b2e34" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 0.03, 12]} />
        <meshStandardMaterial color="#f4f1e6" roughness={0.5} />
      </mesh>
    </group>
  );
}

/** A few soft sparks that fly out and fade: the only celebration, and a small one. */
function Sparks() {
  const bits = useRef<(T.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const fx = birdRuntime.throw;
    const since = fx ? (performance.now() - fx.at) / 1000 - (BALL.fly + BALL.suck + BALL.wobble) : -1;
    const u = since / 0.8;
    bits.current.forEach((bit, i) => {
      if (!bit) return;
      bit.visible = u >= 0 && u < 1;
      if (!bit.visible) return;
      const a = (i / 8) * Math.PI * 2 + clock.elapsedTime;
      bit.position.set(Math.cos(a) * u * 1.3, Math.sin(u * Math.PI) * 1.1 + u * 0.3, Math.sin(a) * u * 1.3);
      bit.scale.setScalar(0.09 * (1 - u));
    });
  });
  return (
    <>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <mesh key={i} ref={(el) => { bits.current[i] = el; }} visible={false}>
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#ffe27a" emissive="#f3bd43" emissiveIntensity={0.8} roughness={0.5} />
        </mesh>
      ))}
    </>
  );
}

/**
 * The ball a player has just thrown: it flies to the animal, the animal is
 * drawn into it, it drops and rocks three times, and then it says what the
 * server decided. A caught animal is gone — to the player's side, as soon as
 * the ball has settled; an escaped one is back at once, and the fighting bird
 * answers with its charge, any other animal with a startled run.
 */
export function BallFx() {
  const { throw: fx } = useBirds();
  const root = useRef<T.Group>(null),
    ball = useRef<T.Group>(null);
  const said = useRef<BallThrow | null>(null);
  useFrame(({ clock }) => {
    const g = root.current,
      b = ball.current;
    if (!g || !b || !fx) return;
    const e = (performance.now() - fx.at) / 1000;
    // Where the animal is now: a wild bird on the wing or its track, a resident wherever it stands.
    const at = targetPose(fx.target);
    const tx = at?.x ?? fx.from.x,
      tz = at?.z ?? fx.from.z,
      ground = groundHeight(tx, tz);
    const ty = ground + (at?.height ?? 0) + targetHeight(fx.target);
    const opens = BALL.fly + BALL.suck,
      result = opens + BALL.wobble;
    if (e < BALL.fly) {
      // It aims at the bird as it goes, so a bird on the move is still met.
      const u = e / BALL.fly;
      g.position.set(
        lerp(fx.from.x, tx, u),
        lerp(fx.from.y, ty, u) + 2.6 * 4 * u * (1 - u),
        lerp(fx.from.z, tz, u),
      );
      g.rotation.set(e * 9, e * 5, 0);
    } else if (e < opens) {
      fx.birdScale = 1 - (e - BALL.fly) / BALL.suck;
      g.position.set(tx, ty, tz);
    } else {
      const drop = Math.min(1, (e - opens) / 0.25);
      g.position.set(tx, lerp(ty, ground + 0.21, drop * drop), tz);
      const w = (e - opens) / BALL.wobble;
      g.rotation.set(0, 0, w < 1 ? Math.sin(w * Math.PI * 6) * 0.5 * (1 - w * 0.4) : 0);
    }
    if (e >= result && said.current !== fx) {
      said.current = fx;
      // An escaped bird is back the moment the ball opens; a caught one stays inside.
      fx.birdScale = fx.caught ? 0 : 1;
      notifyBirds(fx.message, fx.caught ? "good" : "warn");
      if (!fx.caught && fx.target === "fighter") beginFight(clock.elapsedTime, false);
      // Any other animal bolts a little way, straight away from the player, before it settles.
      if (!fx.caught && !isWildCatch(fx.target)) {
        const player = playerAgent(),
          here = targetPose(fx.target);
        if (player && here) {
          const dx = here.x - player.x,
            dz = here.z - player.z,
            d = Math.hypot(dx, dz);
          startles.set(catchAgentId(fx.target), {
            x: d > 0.01 ? dx / d : 1,
            z: d > 0.01 ? dz / d : 0,
            until: clock.elapsedTime + STARTLE.seconds,
          });
        }
      }
    }
    const after = e - result;
    if (!fx.caught) {
      // The ball is knocked open: it swells for a blink and is gone.
      b.scale.setScalar(after < 0 ? 1 : 1 + after * 3.5);
      if (after >= 0.15) setBirds({ throw: null });
    } else {
      b.scale.setScalar(after < BALL.settle ? 1 : Math.max(0.001, 1 - (after - BALL.settle) / 0.3));
      if (after >= BALL.settle + 0.3) setBirds({ throw: null });
    }
  });
  if (!fx) return null;
  return (
    <group ref={root}>
      <group ref={ball}>
        <BallMesh />
        {fx.caught && <Sparks />}
      </group>
    </group>
  );
}
