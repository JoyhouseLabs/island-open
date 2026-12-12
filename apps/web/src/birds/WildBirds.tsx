import { useEffect, useRef, useState } from "react";
import { isDrag } from "../interaction/tap";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import type * as T from "three";
import { speciesProfiles, wildBirdIds, wildBirdSpecies, type WildBird } from "@island/contracts";
import { groundHeight, isCaught } from "@island/world-core";
import { AnimalMesh, type AnimalAnim } from "../animals/AnimalMesh";
import { animalDetails, animalInspectors } from "../animals/detailsStore";
import { Emote, type EmoteKind } from "../animals/Emote";
import { dropAgent, playerAgent, reportAgent } from "../animals/registry";
import { playVoice } from "../animals/voices";
import { dialogue } from "../dialogue/store";
import { presence } from "../presence/client";
import { endFight, updateFight } from "./fight";
import {
  BALL,
  dodgeOffset,
  dodgeTarget,
  fighterPose,
  heading,
  lerpPose,
  zapdosPose,
  type WildPose,
} from "./motion";
import { birdRuntime, useBirds, wildBirdAgent, wildBirdNames } from "./store";

function lerpAngle(from: number, to: number, t: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;
}

/** Where a bird wants to be this frame, before it eases there. */
function wanted(bird: WildBird, t: number, weather: string, now: number): WildPose {
  const play = birdRuntime.state;
  // A rest follows an escape, and no ball may be thrown meanwhile, but only
  // the bird that got away is the one keeping to the sky.
  const last = play.history[play.history.length - 1];
  const away =
    (play.restUntil[bird] ?? 0) - now > 0 && !!last && !last.caught && last.target === bird;
  if (bird === "zapdos") {
    // After escaping a ball it keeps to the sky for a while; in a thunderstorm it always circles.
    const pose = zapdosPose(t, away ? "away" : weather === "thunder" ? "storm" : "perch");
    // Its last moments of rest glide back down to the perch.
    const rest = (play.restUntil.zapdos ?? 0) - now;
    if (away && rest < 1500) return lerpPose(pose, zapdosPose(t, "perch"), 1 - rest / 1500);
    return pose;
  }
  const fight = updateFight(t);
  if (fight) return fight;
  // Nobody walks up to it: it swerves off its track, away from whoever comes close.
  const track = fighterPose(t);
  const player = playerAgent();
  const want = birdRuntime.throw?.target === "fighter" ? 0 : dodgeTarget(track, player);
  birdRuntime.dodge += (want - birdRuntime.dodge) * 0.12;
  const push = dodgeOffset(track, player, birdRuntime.dodge);
  return { ...track, x: track.x + push.x, z: track.z + push.z };
}

function WildBird({ bird, weather }: { bird: WildBird; weather: string }) {
  const id = wildBirdAgent(bird),
    species = wildBirdSpecies[bird],
    name = wildBirdNames[bird];
  const root = useRef<T.Group>(null),
    model = useRef<T.Group>(null),
    shadow = useRef<T.Mesh>(null);
  const anim = useRef<AnimalAnim>({ phase: 0, moving: false, action: "none", mouth: 0, air: 0 });
  const at = useRef<WildPose | null>(null);
  const voiceMouth = useRef<(() => number) | null>(null);
  const [emoteKind, setEmoteKind] = useState<EmoteKind | null>(null);
  const emoteAge = useRef(99);
  const headY = speciesProfiles[species].behavior.headY;

  useEffect(
    () => () => {
      dropAgent(id);
      birdRuntime.poses[bird] = null;
      // Never leave the player hanging if the scene closes mid-charge.
      if (bird === "fighter") endFight();
    },
    [id, bird],
  );

  const callOut = () => {
    emoteAge.current = 0;
    setEmoteKind("sparkle");
    playVoice(species, at.current?.x ?? 0, at.current?.z ?? 0, (mouth) => {
      voiceMouth.current = mouth;
    });
  };
  const openCard = () =>
    animalDetails.select({ id, name, species, scene: "island", prefer: "grass", pet: callOut });
  // The same card the bird has once it has moved in, so talking to it before
  // and after the catch is one conversation.
  useEffect(() => {
    animalInspectors.set(id, openCard);
    return () => {
      animalInspectors.delete(id);
    };
    // openCard only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, name, species]);
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (isDrag(e)) return;
    e.stopPropagation();
    callOut();
    openCard();
  };

  useFrame(({ clock }, rawDt) => {
    const group = root.current,
      body = model.current;
    if (!group || !body) return;
    const dt = Math.min(rawDt, 0.05),
      t = clock.elapsedTime,
      run = birdRuntime;
    anim.current.mouth = voiceMouth.current?.() ?? 0;
    emoteAge.current += dt;
    const fx = run.throw;
    const mine = !!fx && fx.target === bird;
    // From the moment the ball reaches it until the ball has said its word, the bird holds still.
    const inBall = mine && (performance.now() - fx.at) / 1000 >= BALL.fly;
    const player = playerAgent();
    const talking = dialogue.talkingWith(id);
    if (!inBall && !talking) {
      const pose = wanted(bird, t, weather, Date.now() + run.serverOffset);
      const cur = at.current;
      // Zapdos drifts; the fighting bird is too quick to lag behind its own track.
      const k = cur ? 1 - Math.exp(-dt * (bird === "zapdos" ? 4 : 16)) : 1;
      at.current = cur
        ? {
            x: cur.x + (pose.x - cur.x) * k,
            z: cur.z + (pose.z - cur.z) * k,
            height: cur.height + (pose.height - cur.height) * k,
            yaw: lerpAngle(cur.yaw, pose.yaw, k),
            air: cur.air + (pose.air - cur.air) * k,
            action: pose.action,
          }
        : pose;
    }
    const p = at.current;
    if (!p) return;
    let yaw = p.yaw;
    // While being talked to it stays put and turns to listen, even in the air.
    if (talking && player) {
      yaw = lerpAngle(p.yaw, heading(player.x - p.x, player.z - p.z), 1 - Math.exp(-dt * 6));
      p.yaw = yaw;
    }
    const ground = groundHeight(p.x, p.z);
    group.position.set(p.x, ground + p.height, p.z);
    group.rotation.y = yaw;
    const scale = mine ? Math.max(0.001, fx.birdScale) : 1;
    body.scale.setScalar(scale);
    body.visible = scale > 0.01;
    // The shadow stays on the ground under a bird in the air, smaller and fainter the higher it is.
    if (shadow.current) {
      shadow.current.position.y = -p.height + 0.04;
      const far = 1 / (1 + p.height * 0.12);
      shadow.current.scale.setScalar(far);
      (shadow.current.material as T.MeshBasicMaterial).opacity = 0.28 * far;
    }
    anim.current.phase += dt * (bird === "zapdos" ? 1 : 1.35);
    anim.current.moving = p.action === "run";
    anim.current.air = p.air;
    // Perched, it now and then looks about with a little bob.
    anim.current.action =
      p.action === "perch" && !talking && t % 11 < 1.4 ? "greet" : "none";
    run.poses[bird] = p;
    reportAgent(id, {
      kind: species,
      x: p.x,
      z: p.z,
      y: p.height,
      yaw,
      action: p.action,
      name,
    });
  });

  return (
    <group ref={root} userData={{companionResident:id}} onClick={onClick}>
      <group ref={model}>
        <AnimalMesh species={species} anim={anim.current} />
        {emoteKind && <Emote kind={emoteKind} ageRef={emoteAge} y={headY} />}
      </group>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <circleGeometry args={[0.9, 20]} />
        <meshBasicMaterial
          color={speciesProfiles[species].behavior.shadow ?? "#c9b184"}
          transparent
          opacity={0.28}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/**
 * The two wild birds of the main island, until they are caught. Only the
 * owner's browser (or an island nobody is signed into) moves them; visitors
 * watch them arrive with the host's other animals, so the same two birds are
 * in the same place for everybody. A bird stays until its ball has finished,
 * even once the record says it is caught.
 */
export function WildBirds({ weather }: { weather: string }) {
  const birds = useBirds();
  const [remote, setRemote] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setRemote(presence.agentsFresh()), 700);
    return () => clearInterval(timer);
  }, []);
  if ((birds.role !== "owner" && birds.role !== "local") || remote) return null;
  const fx = birds.throw;
  return (
    <>
      {wildBirdIds
        .filter((b) => !isCaught(birds.state, b) || fx?.target === b)
        .map((b) => (
          <WildBird key={b} bird={b} weather={weather} />
        ))}
    </>
  );
}
