import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { CompiledPackSpace, PackSpot, Species } from "@island/world-core";
import { AnimalMesh, type AnimalAnim } from "../animals/AnimalMesh";
import { useCaughtTeam } from "../animals/useCaughtTeam";
import type { Walk } from "./Grove";

type Props = { world: CompiledPackSpace; spot: PackSpot; walk?: Walk };
export default function SpaceTeam({ world, spot, walk }: Props) {
  const team = useCaughtTeam().filter((m) => m.mode === "follow");
  const from = useMemo(
    () => world.formation(spot, team.length),
    [world, spot, team.length],
  );
  const to = useMemo(
    () => (walk ? world.formation(walk.to, team.length) : from),
    [world, from, walk, team.length],
  );
  return team.map(
    (member, i) =>
      from[i] &&
      to[i] && (
        <Follower
          key={member.id}
          species={member.resident.species}
          world={world}
          spot={from[i]}
          target={to[i]}
          walk={walk}
        />
      ),
  );
}
function Follower({
  world,
  spot,
  walk,
  species,
  target,
}: Props & { species: Species; target: PackSpot }) {
  const root = useRef<Group>(null);
  const anim = useRef<AnimalAnim>({
    phase: 0,
    moving: false,
    action: "none",
    mouth: 0,
  });
  const path = useMemo(
    () => (walk ? world.route(spot, target) : undefined),
    [world, spot, target, walk],
  );
  const progress = useRef(0);
  useLayoutEffect(() => {
    root.current!.position.copy(spot);
    progress.current = 0;
    anim.current.moving = false;
  }, [spot, walk]);
  useFrame((_, dt) => {
    if (!path || !walk || path.length < 2) return;
    progress.current += Math.min(dt, 0.09) * 48;
    const pct = Math.min(
      1,
      progress.current / Math.max(1, walk.path.length - 1),
    );
    const idx = pct * (path.length - 1);
    const a = path[Math.floor(idx)]!,
      b = path[Math.ceil(idx)]!;
    const model = root.current!;
    model.position.copy(a).lerp(b, idx % 1);
    if (a.x !== b.x || a.z !== b.z)
      model.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    anim.current.phase += dt * 7;
    anim.current.moving = pct < 1;
  });
  return (
    <group ref={root} scale={0.42}>
      <AnimalMesh species={species} anim={anim.current} />
    </group>
  );
}
