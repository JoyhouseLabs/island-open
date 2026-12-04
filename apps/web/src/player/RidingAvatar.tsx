import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { wildBirdSpecies, type WildBird } from "@island/contracts";
import { ridingStyles } from "@island/world-core";
import { AnimalMesh, type AnimalAnim } from "../animals/AnimalMesh";
import { AvatarMesh, type AvatarAnim } from "./AvatarModel";
import type { AvatarConfig } from "./avatar";
import { mountStyle } from "./birdMount";

export function RidingAvatar({ bird, avatar, anim }: { bird: WildBird; avatar: AvatarConfig; anim: AvatarAnim }) {
  const style = ridingStyles[mountStyle(bird)];
  const wings = useRef<AnimalAnim>({ moving: false, phase: 0, mouth: 0, action: "none", air: style.lift ? 1 : 0 });
  const rider = useRef<AvatarAnim>({ moving: false, phase: 0, action: "sit", riding: true });
  useFrame(() => {
    wings.current.phase = rider.current.phase = anim.phase;
    wings.current.moving = anim.moving;
  });
  return <group position-y={style.lift} name="ridden-companion">
    <AnimalMesh species={wildBirdSpecies[bird]} anim={wings.current} />
    <group position={[0, style.seat, -0.22]}><AvatarMesh config={avatar} anim={rider.current} /></group>
  </group>;
}
