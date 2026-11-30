import { animalInspectors } from "./detailsStore";
import { consumeResidentRest, restDestinations, greetings } from "./mindState";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";

import type { SubSceneId, IslandEntity, WildBird } from "@island/contracts";
import { speciesProfiles, wildBirdIds } from "@island/contracts";
import {
  COMPANION,
  companionSpeed,
  companionStep,
  companionBeside,
  companionPerch,
  pond,
  pondShape,
  random,
  aroundHulls,
  isCompanion,
  residents,
  type Interest,
  type Resident,
} from "@island/world-core";
import { specFor } from "../places/specs";
import { AnimalMesh, type AnimalAction, type AnimalAnim } from "./AnimalMesh";
import { Emote, type EmoteKind } from "./Emote";
import { nearbyAgents, playerAgent, reportAgent, dropAgent, agentById } from "./registry";
import { activeEncounter } from "./ecologyStore";
import { playVoice } from "./voices";
import { emitGrowth } from "../progress/store";
import { dialogue } from "../dialogue/store";
import { societySlotFor } from "../society/runtime";
import { animalDetails } from "./detailsStore";
import { study } from "../study/store";
import { companionMode } from "./companionsStore";
import { playerRide } from "../player/ride";
import { WALK_SPEED } from "../player/Player";

const actionFor = (prefer: Interest, species: Resident["species"]): AnimalAction => {
  const { behavior } = speciesProfiles[species];
  if (prefer === "bench") return "rest";
  if (prefer === "water") return "drink";
  if (behavior.browse && prefer === behavior.browse) return "browse";
  return "sniff";
};
const emoteFor: Record<AnimalAction, EmoteKind> = {
  none: "sparkle",
  sniff: "sparkle",
  rest: "zzz",
  browse: "note",
  drink: "drop",
  greet: "heart",
  pet: "heart",
};

function lerpAngle(from: number, to: number, t: number) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return from + d * t;
}

type Mode =
  | "idle"
  | "walk"
  | "act"
  | "greet"
  | "follow"
  | "chat"
  | "play"
  | "discuss";
const chatEmotes = ["heart", "sparkle", "note"] as const;

/**
 * One resident animal: wanders its home, seeks out flowers, trees, benches
 * or water, greets other animals and the player, and can be petted.
 */
export function Animal({
  id,
  resident,
  scene,
  entities,
}: {
  id: string;
  resident: Resident;
  /** Built-in scene, or "place-<id>" for a published place. */
  scene: "island" | SubSceneId | (string & {});
  entities: IslandEntity[];
}) {
  const spec = specFor(scene);
  const root = useRef<any>(null);
  const [emoteKind, setEmoteKind] = useState<EmoteKind | null>(null);
  const emoteAge = useRef(0);
  const rng = useMemo(() => random(hash(resident.name + scene)), [resident.name, scene]);
  const st = useRef({
    x: resident.home.x + (rng() - 0.5) * 4,
    z: resident.home.z + (rng() - 0.5) * 4,
    y: 0,
    yaw: rng() * Math.PI * 2,
    phase: rng() * 10,
    mode: "idle" as Mode,
    until: 1 + rng() * 2,
    target: null as { x: number; z: number } | null,
    meetWith: null as { x: number; z: number } | null,
    /** The companion this one is chatting or playing with, by agent id. */
    partnerId: null as string | null,
    action: "none" as AnimalAction,
    /** The ecology encounter this animal is following, if the current
     *  ten-minute slot scheduled one for it. */
    ecoBehavior: null as "meet" | "chase" | "hide" | null,
    lastMeet: -30,
    lastPlayer: -30,
    followUntil: -1,
    petUntil: -1,
    voiceNext: 0,
    pauseUntil: -1,
    /** The discussion this animal is hurrying to or taking part in. */
    gatherId: null as string | null,
    /** Seconds spent unable to move towards it; a blocked path gives up. */
    stuckFor: 0,
    /** Walking somewhere far (home from a discussion): go around the houses. */
    trip: false,
    /** A companion flying to the player or back to its perch: from where, to where, and how far along (0…1). */
    flight: null as null | { from: { x: number; z: number }; to: { x: number; z: number }; at: number },
    /** Seconds a companion has been unable to move towards where it wants to be. */
    held: 0,
    /** A companion that has not yet been placed for this visit to the scene. */
    placed: !resident.catchId,
    /** Where the player was last frame, and when: a companion reads their speed from it. */
    seen: null as null | { x: number; z: number; t: number },
    /** Whether a companion was walking towards the player last frame (see companionStep). */
    trotting: false,
  });
  const anim = useRef<AnimalAnim>({ phase: 0, moving: false, action: "none", mouth: 0 });

  useEffect(() => () => dropAgent(id), [id]);

  const showEmote = (kind: EmoteKind) => {
    emoteAge.current = 0;
    setEmoteKind(kind);
  };

  const pickTarget = () => {
    const s = st.current;
    // Water dwellers walk to the pond rim; others visit a favourite object.
    // The main island's pond sits east with a wide unwalkable shore margin,
    // so its rim target is scaled past that margin; the pond scene's basin
    // is pondShape itself.
    if (resident.prefer === "water") {
      const pool =
        scene === "island"
          ? { x: pond.x, z: pond.z, rx: pond.rx + 6.4, rz: pond.rz + 6.4 }
          : pondShape;
      const dx = s.x - pool.x,
        dz = s.z - pool.z,
        k = 1 / Math.hypot(dx / (pool.rx + 1.4), dz / (pool.rz + 1.4));
      return { x: pool.x + dx * k, z: pool.z + dz * k };
    }
    const kind =
      resident.prefer === "flower" || resident.prefer === "grass"
        ? "flower"
        : resident.prefer;
    const near = entities.filter(
      (e) =>
        e.kind === kind &&
        Math.hypot(e.x - resident.home.x, e.z - resident.home.z) <
          resident.home.r + 14,
    );
    if (near.length) {
      const pick = near[Math.floor(rng() * near.length)]!;
      const d = Math.hypot(pick.x - resident.home.x, pick.z - resident.home.z) || 1;
      return {
        x: pick.x + ((resident.home.x - pick.x) / d) * 1.4,
        z: pick.z + ((resident.home.z - pick.z) / d) * 1.4,
      };
    }
    for (let i = 0; i < 6; i++) {
      const a = rng() * Math.PI * 2,
        r = rng() * resident.home.r;
      const x = resident.home.x + Math.cos(a) * r,
        z = resident.home.z + Math.sin(a) * r;
      if (spec.walkable(x, z)) return { x, z };
    }
    return { x: resident.home.x, z: resident.home.z };
  };

  const voiceMouth = useRef<(() => number) | null>(null);
  const callVoice = (hold = false) => {
    playVoice(resident.species, st.current.x, st.current.z, (mouth, duration) => {
      voiceMouth.current = mouth;
      if (hold) petFlag.current = Math.max(petFlag.current, duration);
    });
  };

  const petAnimal = () => {
    petFlag.current = 1.8;
    showEmote("heart");
    callVoice(true);
    emitGrowth({ type: "animal.petted", detail: resident.name });
  };
  const openCard = () =>
    animalDetails.select({
      id,
      name: resident.name,
      species: resident.species,
      scene,
      prefer: resident.prefer,
      pet: petAnimal,
      ...(resident.catchId ? { companion: resident.catchId } : {}),
    });
  const pet = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 5) return;
    e.stopPropagation();
    petAnimal();
    // Now and then a pat brings a question instead of the details card: the
    // animal was patted all the same, and the question takes the card's place.
    if (study.pat({ animalId: id, name: resident.name, species: resident.species }, openCard)) return;
    openCard();
  };
  useEffect(() => {
    animalInspectors.set(id, openCard);
    return () => { animalInspectors.delete(id); };
  });
  const petFlag = useRef(0);

  /**
   * One frame of a caught bird's life, once nothing above in the frame
   * (talk, a discussion, an invited rest) has claimed it. Returns true when
   * the bird has been placed and reported, and the frame is over for it.
   *
   * Following: a bird within reach waits; one further off walks to a spot
   * beside the player; one that is far behind, or hemmed in by rocks and
   * trees for a moment, flies the rest of the way. Home: it keeps to its
   * perch until told to follow again.
   */
  const companionFrame = (dt: number, t: number): boolean => {
    const s = st.current;
    const bird = resident.catchId!;
    const player = playerAgent();
    // Its species' speed is its own amble about the island; walking with the
    // player it keeps their pace.
    const speed = companionSpeed(WALK_SPEED);
    // Each bird keeps to one of the player's heels, by its place in the list
    // of them: the first to the left, the next to the right. Fixed, so two
    // companions never trade places as they walk.
    const side = ((wildBirdIds.indexOf(bird) % 2) * 2 - 1) as -1 | 1;
    /** Where the other caught birds of this scene are, so this one does not
     *  stand in them. They are registered under `${scene}-${name}`. */
    const flock = () =>
      (residents.island ?? [])
        .filter((other) => other.catchId && other.catchId !== bird)
        .map((other) => agentById(`${scene}-${other.name}`))
        .filter((at): at is NonNullable<typeof at> => !!at);
    const perch = companionPerch(resident.home);
    const atHome = companionMode(bird) === "home" || !player;
    s.target = null;
    s.meetWith = null;
    s.partnerId = null;
    s.ecoBehavior = null;
    s.followUntil = -1;

    /** Take off for `to`, from where it stands. It is in the air from this
     *  frame: wings out and rising, so there is no frame of standing still
     *  between the last step and the first. */
    const fly = (to: { x: number; z: number }) => {
      s.flight = { from: { x: s.x, z: s.z }, to, at: 0 };
      s.target = null;
      s.held = 0;
      air = 1;
      moving = true;
      facing = [to.x - s.x, to.z - s.z];
      lift = LIFT_OFF;
    };
    /** Walk one step towards `goal`, around the houses when far. Sets
     *  `moving` and `facing`.
     *
     *  `held` is how long the ground has been in the way (see below). How
     *  near the bird is to the player is no guide to that: one trotting at
     *  their heels gains on them slowly and by fits and starts, exactly as
     *  one circling a rock does. */
    const walk = (goal: { x: number; z: number }, trip: boolean): void => {
      const g = trip ? aroundHulls({ x: s.x, z: s.z }, goal) : goal;
      const gx = g.x - s.x,
        gz = g.z - s.z,
        reach = Math.hypot(gx, gz) || 1,
        step = Math.min(reach, speed * dt);
      const nx = s.x + (gx / reach) * step,
        nz = s.z + (gz / reach) * step,
        ox = s.x,
        oz = s.z;
      // The same slide along an obstacle the wander uses. A step only
      // possible by sliding means something stands in the bird's way.
      if (spec.walkable(nx, nz)) {
        s.x = nx;
        s.z = nz;
        s.held = 0;
      } else {
        if (spec.walkable(nx, s.z)) s.x = nx;
        else if (spec.walkable(s.x, nz)) s.z = nz;
        s.held += dt;
      }
      facing = [gx, gz];
      moving = s.x !== ox || s.z !== oz;
    };
    /** A hello when the bird reaches the player's side again: a call, a heart,
     *  and — from the fighting bird only — a few seconds' spring in the
     *  player's step. It is a greeting, not a spell: it does not repeat while
     *  the two of them simply walk along together. */
    const greet = (player: { x: number; z: number }) => {
      if (t < s.lastPlayer + COMPANION.greetEvery) return;
      s.lastPlayer = t;
      showEmote("heart");
      callVoice();
      if (bird === "fighter") playerRide.boostUntil = t + 6;
    };
    // Moving a wing-beat takes the first moment of a flight; it rises from the
    // frame it takes off, and lands where it aimed.
    const LIFT = 1.5,
      LIFT_OFF = 0.25;
    let moving = false,
      facing: [number, number] | null = null,
      air = 0,
      lift = 0;

    // A companion that walks with the player is beside them from the first
    // frame they are both in the scene — coming back from another scene, or
    // in the moment its ball settles and it moves in. Nobody sees it travel:
    // the scene is still fading in. (A bird told to wait starts at its perch,
    // which is where `home` already put it.)
    if (!s.placed && player && !atHome) {
      const spot = companionBeside(player, player.yaw ?? 0, COMPANION.landing, side, flock());
      s.x = spot.x;
      s.z = spot.z;
      s.y = spec.height(s.x, s.z);
      s.yaw = player.yaw ?? 0;
      s.lastPlayer = t - 20;
    }
    s.placed = true;

    // In flight: ease along a low arc to where it is going and land.
    if (s.flight) {
      const f = s.flight;
      f.at = Math.min(1, f.at + dt / COMPANION.flight);
      const k = f.at * f.at * (3 - 2 * f.at);
      s.x = f.from.x + (f.to.x - f.from.x) * k;
      s.z = f.from.z + (f.to.z - f.from.z) * k;
      lift = Math.sin(f.at * Math.PI) * LIFT;
      facing = [f.to.x - s.x, f.to.z - s.z];
      moving = true;
      air = 1;
      if (f.at >= 1) {
        s.x = f.to.x;
        s.z = f.to.z;
        s.flight = null;
        s.held = 0;
        // Landed beside the player: that is the moment it says hello.
        if (!atHome && player) greet(player);
      }
    } else if (atHome) {
      const dHome = Math.hypot(perch.x - s.x, perch.z - s.z);
      if (dHome > 0.6) {
        // Walk home; a bird that was left far behind gets there by air.
        if (dHome > COMPANION.homeFlightFrom) fly(perch);
        else walk(perch, true);
      } else if (player && Math.hypot(player.x - s.x, player.z - s.z) < 12) {
        // Waiting by its perch: face the player while they are within sight of it.
        facing = [player.x - s.x, player.z - s.z];
      }
    } else if (player) {
      // How fast the player is going over the ground, from where they were
      // last frame: a bird that takes off aims for where they will be.
      let vel = { x: 0, z: 0 };
      if (s.seen && t > s.seen.t && t - s.seen.t < 0.2)
        vel = {
          x: (player.x - s.seen.x) / (t - s.seen.t),
          z: (player.z - s.seen.z) / (t - s.seen.t),
        };
      s.seen = { x: player.x, z: player.z, t };
      const step = companionStep(s, player, s.held, player.yaw ?? 0, vel, s.trotting, side, flock());
      s.trotting = step.kind === "walk";
      if (step.kind === "fly") fly(step.to);
      else if (step.kind === "walk") {
        const dist = Math.hypot(player.x - s.x, player.z - s.z);
        walk(step.to, dist > 18);
      } else if (step.face) facing = [step.face.x - s.x, step.face.z - s.z];
    }

    if (facing) s.yaw = lerpAngle(s.yaw, Math.atan2(facing[0], facing[1]), 1 - Math.exp(-dt * 8));
    s.phase += dt * (moving ? 1.35 : 1);
    anim.current.phase = s.phase;
    anim.current.moving = moving;
    anim.current.action = "none";
    // In flight the wings are fully out; hurrying along the ground they never
    // quite fold — the same as the old perch-to-perch wander.
    anim.current.air = air || (moving ? 0.3 : 0);
    s.action = "none";
    s.mode = moving ? "follow" : "idle";
    const ground = spec.height(s.x, s.z);
    s.y += (ground - s.y) * Math.min(1, dt * 10);
    if (root.current) {
      root.current.position.set(s.x, s.y + lift, s.z);
      root.current.rotation.y = s.yaw;
    }
    emoteAge.current += dt;
    reportAgent(id, {
      kind: resident.species,
      x: s.x,
      z: s.z,
      name: resident.name,
      yaw: s.yaw,
      action: air ? "fly" : moving ? "run" : "none",
      ...(air ? { y: lift } : {}),
    });
    return true;
  };

  useFrame(({ clock }, rawDt) => {
    const s = st.current,
      dt = Math.min(rawDt, 0.05),
      t = clock.elapsedTime;
    // Sample the audio clock even during petting or dialogue.
    anim.current.mouth = voiceMouth.current?.() ?? 0;
    const speed =
      (s.mode === "play" ? 1.6 : 1) * speciesProfiles[resident.species].behavior.speed;

    // While this animal is the one being talked to, it stands still,
    // faces the player and listens; the walk resumes afterwards.
    if (dialogue.talkingWith(id)) {
      s.target = null;
      s.meetWith = null;
      s.followUntil = -1;
      const p = playerAgent();
      if (p) {
        const want = Math.atan2(p.x - s.x, p.z - s.z);
        s.yaw = lerpAngle(s.yaw, want, 1 - Math.exp(-dt * 6));
      }
      s.phase += dt;
      anim.current.moving = false;
      anim.current.action = "none";
      const ground = spec.height(s.x, s.z);
      s.y += (ground - s.y) * Math.min(1, dt * 10);
      if (root.current) {
        root.current.position.set(s.x, s.y, s.z);
        root.current.rotation.y = s.yaw;
      }
      emoteAge.current += dt;
      reportAgent(id, {
        kind: resident.species,
        x: s.x,
        z: s.z,
        name: resident.name,
        yaw: s.yaw,
        action: s.action,
      });
      return;
    }

    const greetUntil = greetings.get(id);
    if (greetUntil) {
      greetings.delete(id);
      if (greetUntil > Date.now()) { petFlag.current = 1.8; showEmote("heart"); callVoice(true); }
    }

    // A society discussion gathers its members at a meeting spot until it
    // ends. It outranks resting, wandering and encounters, but not the player:
    // being talked to or petted still comes first.
    const gathering = societySlotFor(id);
    if (!gathering && s.gatherId) {
      // Over: back to one's own business — home first, around the houses.
      s.gatherId = null;
      s.stuckFor = 0;
      s.target = pickTarget();
      s.mode = "walk";
      s.trip =
        Math.hypot(s.target.x - s.x, s.target.z - s.z) > resident.home.r + 2;
    }
    if (gathering && !petFlag.current) {
      s.gatherId = gathering.id;
      s.followUntil = -1;
      s.ecoBehavior = null;
      s.partnerId = null;
      s.meetWith = null;
      s.target = null;
      s.action = "none";
      const dist = Math.hypot(gathering.x - s.x, gathering.z - s.z);
      // Hurrying to join in is brisker than the usual wander and goes around
      // the houses; a path that stays blocked gives up and listens from there.
      const walking = dist > 0.5 && s.stuckFor < 3;
      if (walking) {
        const goal = aroundHulls({ x: s.x, z: s.z }, { x: gathering.x, z: gathering.z }),
          gx = goal.x - s.x,
          gz = goal.z - s.z,
          reach = Math.hypot(gx, gz) || 1,
          ox = s.x,
          oz = s.z,
          step = Math.min(dist, speed * 1.8 * dt),
          nx = s.x + (gx / reach) * step,
          nz = s.z + (gz / reach) * step;
        if (spec.walkable(nx, nz)) {
          s.x = nx;
          s.z = nz;
        } else if (spec.walkable(nx, s.z)) s.x = nx;
        else if (spec.walkable(s.x, nz)) s.z = nz;
        s.stuckFor = s.x === ox && s.z === oz ? s.stuckFor + dt : 0;
        s.yaw = lerpAngle(s.yaw, Math.atan2(gx, gz), 1 - Math.exp(-dt * 6));
      } else {
        s.yaw = lerpAngle(
          s.yaw,
          Math.atan2(gathering.cx - s.x, gathering.cz - s.z),
          1 - Math.exp(-dt * 6),
        );
        if (gathering.speaking && t >= s.voiceNext) {
          s.voiceNext = t + 2.4;
          callVoice();
        }
      }
      s.mode = walking ? "walk" : "discuss";
      s.phase += dt;
      anim.current.phase = s.phase;
      anim.current.moving = walking;
      anim.current.action = "none";
      const ground = spec.height(s.x, s.z);
      s.y += (ground - s.y) * Math.min(1, dt * 10);
      if (root.current) {
        root.current.position.set(s.x, s.y, s.z);
        root.current.rotation.y = s.yaw;
      }
      emoteAge.current += dt;
      reportAgent(id, {
        kind: resident.species,
        x: s.x,
        z: s.z,
        name: resident.name,
        yaw: s.yaw,
        action: walking ? "walk" : "discuss",
      });
      return;
    }

    const restAt = restDestinations.get(id);
    if (restAt && restAt.until > Date.now() && !petFlag.current) {
      const dx = restAt.x - s.x, dz = restAt.z - s.z, dist = Math.hypot(dx, dz);
      const walking = dist > 0.3;
      if (walking) {
        const nx = s.x + dx / dist * Math.min(dist, speed * dt), nz = s.z + dz / dist * Math.min(dist, speed * dt);
        if (spec.walkable(nx, nz)) { s.x = nx; s.z = nz; }
        s.yaw = lerpAngle(s.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 6));
      }
      s.phase += dt; anim.current.phase = s.phase;
      anim.current.moving = walking; anim.current.action = walking ? "none" : "rest";
      s.target = null; s.mode = "idle"; s.until = t + 2;
      if (root.current) { root.current.position.set(s.x, spec.height(s.x,s.z), s.z); root.current.rotation.y = s.yaw; }
      reportAgent(id, { kind: resident.species, x: s.x, z: s.z, name: resident.name, yaw: s.yaw, action: anim.current.action });
      return;
    } else if (restAt) restDestinations.delete(id);

    // A caught bird walks with the player. It yields only to what is above:
    // being talked to, a discussion, or a rest someone invited it to.
    if (isCompanion(resident)) {
      if (companionFrame(dt, t)) return;
    } else if (consumeResidentRest(id)) {
      s.mode = "act";
      s.action = "rest";
      s.until = t + 8;
      s.target = null;
      s.followUntil = -1;
      s.meetWith = null;
      s.lastPlayer = t;
      showEmote("zzz");
    }
    let moving = false;
    let faceX: number | null = null,
      faceZ: number | null = null;

    // Petting overrides everything for a moment of joy.
    if (petFlag.current > 0) {
      petFlag.current -= dt;
      s.action = "pet";
      anim.current.action = "pet";
      const p = playerAgent();
      if (p) {
        faceX = p.x - s.x;
        faceZ = p.z - s.z;
      }
    } else {
      if (s.action === "pet") s.action = "none";
      const player = playerAgent();
      const distPlayer = player
        ? Math.hypot(player.x - s.x, player.z - s.z)
        : Infinity;
      // Now and then, a resident near the player greets them, and about half
      // the time tags along for a little while. (A caught bird walks with the
      // player for good, and never reaches this.)
      if (player && distPlayer < 5 && t > s.lastPlayer + 14) {
        s.lastPlayer = t;
        showEmote("heart");
        if (rng() < 0.5) callVoice();
        if (rng() < 0.5) s.followUntil = t + 9;
      }
      if (s.followUntil > t && player) {
        if (distPlayer > 11) s.followUntil = -1;
        if (distPlayer > 3.2) {
          s.mode = "follow";
          s.target = { x: player.x, z: player.z };
          faceX = player.x;
          faceZ = player.z;
        }
      }
      // The ecology slot plan comes first: a scheduled encounter walks both
      // animals to the same spot for a chat, a chase or a hide-and-nap.
      const eco = activeEncounter(id);
      if (eco && (s.mode === "idle" || s.mode === "walk") && t > s.lastMeet + 12) {
        s.lastMeet = t;
        s.ecoBehavior = eco.behavior;
        s.partnerId = eco.behavior === "hide" ? null : eco.partnerId;
        if (eco.behavior === "hide") {
          // Nap behind the nearest tree to the meeting point.
          let best: { x: number; z: number; d: number } | null = null;
          for (const e of entities)
            if (e.kind === "tree") {
              const d = Math.hypot(e.x - eco.at.x, e.z - eco.at.z);
              if (!best || d < best.d) best = { x: e.x, z: e.z, d };
            }
          s.meetWith = null;
          s.target = best
            ? { x: best.x + 1.1, z: best.z + 1.1 }
            : eco.at;
        } else {
          s.meetWith = eco.at;
          s.target = eco.at;
        }
        s.mode = "walk";
      }

      // Seek out a fellow resident for a little meeting.
      if (
        !eco &&
        (s.mode === "idle" || s.mode === "walk") &&
        t > s.lastMeet + 24
      ) {
        const other = nearbyAgents(s.x, s.z, 7, id).find(
          (a) => a.kind !== "player",
        );
        if (other) {
          s.lastMeet = t;
          s.mode = "walk";
          s.meetWith = { x: other.x, z: other.z };
          s.partnerId = other.id;
          s.target = {
            x: (s.x + other.x) / 2,
            z: (s.z + other.z) / 2,
          };
        }
      }

      if (s.mode === "idle" && t > s.until) {
        s.target = pickTarget();
        s.meetWith = null;
        s.mode = "walk";
      }

      if (s.target && s.mode !== "idle" && s.mode !== "act" && s.mode !== "greet") {
        const dist = Math.hypot(s.target.x - s.x, s.target.z - s.z);
        // A trip back from afar goes around the houses; around home the old
        // slide along a wall is enough.
        const goal = s.trip ? aroundHulls({ x: s.x, z: s.z }, s.target) : s.target;
        const gx = goal.x - s.x,
          gz = goal.z - s.z,
          reach = Math.hypot(gx, gz) || 1;
        const arrive = s.meetWith ? 2.6 : 0.7;
        if (dist < arrive) {
          s.trip = false;
          if (s.meetWith) {
            // Meeting a friend becomes a little face-to-face chat.
            s.mode = "chat";
            s.until = t + 4 + rng() * 2;
            s.action = "greet";
            // Staggered per animal, so two voices naturally alternate.
            s.voiceNext = t + 0.2 + rng() * 0.9;
            showEmote("heart");
            emitGrowth({ type: "animal.greeted" });
            faceX = s.meetWith.x;
            faceZ = s.meetWith.z;
          } else {
            s.mode = "act";
            s.until = t + (s.ecoBehavior === "hide" ? 9 : 2.6 + rng() * 2.4);
            s.action =
              s.ecoBehavior === "hide"
                ? "rest"
                : actionFor(resident.prefer, resident.species);
            showEmote(emoteFor[s.action]);
            s.meetWith = null;
          }
          s.target = null;
        } else {
          const nx = s.x + (gx / reach) * speed * dt,
            nz = s.z + (gz / reach) * speed * dt;
          if (spec.walkable(nx, nz)) {
            s.x = nx;
            s.z = nz;
            moving = true;
            s.stuckFor = 0;
          } else if (spec.walkable(nx, s.x)) {
            s.x = nx;
            moving = true;
            s.stuckFor = 0;
          } else if (spec.walkable(s.x, nz)) {
            s.z = nz;
            moving = true;
            s.stuckFor = 0;
          } else if (!s.trip || (s.stuckFor += dt) > 3) {
            // A trip may need a moment to find its way; a wander gives up at once.
            s.target = null;
            s.trip = false;
          }
          faceX = gx;
          faceZ = gz;
        }
      }

      if (s.mode === "greet" && t > s.until) {
        s.action = "none";
        s.mode = "idle";
        s.until = t + 2 + rng() * 3;
        s.meetWith = null;
      }
      if (s.mode === "chat") {
        // Stand face to face and trade little calls and emotes.
        faceX = s.meetWith?.x ?? null;
        faceZ = s.meetWith?.z ?? null;
        if (t >= s.voiceNext) {
          s.voiceNext = t + 1.3 + rng() * 0.8;
          callVoice();
          showEmote(chatEmotes[Math.floor(rng() * chatEmotes.length)]!);
        }
        if (t > s.until) {
          if (s.partnerId && (s.ecoBehavior === "chase" || rng() < 0.35)) {
            // Sometimes a chat turns into a game of chase; the ecology plan
            // can schedule it directly.
            s.mode = "play";
            s.until = t + 6 + rng() * 2;
            s.voiceNext = t + 0.3;
            s.target = null;
            s.meetWith = null;
          } else {
            s.action = "none";
            s.mode = "idle";
            s.until = t + 2 + rng() * 3;
            s.meetWith = null;
            s.partnerId = null;
            s.ecoBehavior = null;
          }
        }
      }
      if (s.mode === "play") {
        const partner = s.partnerId ? agentById(s.partnerId) : null;
        if (partner) {
          faceX = partner.x;
          faceZ = partner.z;
          const gap = Math.hypot(partner.x - s.x, partner.z - s.z);
          if (gap > 1.4 && t > s.pauseUntil) s.target = { x: partner.x, z: partner.z };
          else {
            s.target = null;
            if (gap <= 1.4) s.pauseUntil = t + 0.6;
          }
          if (t >= s.voiceNext) {
            s.voiceNext = t + 1.4 + rng() * 0.6;
            callVoice();
            showEmote("sparkle");
          }
        } else {
          s.mode = "idle";
          s.until = t + 1;
        }
        if (t > s.until) {
          s.action = "none";
          s.mode = "idle";
          s.until = t + 2 + rng() * 3;
          s.target = null;
          s.partnerId = null;
          s.ecoBehavior = null;
        }
      }
      if (s.mode === "act" && t > s.until) {
        s.action = "none";
        s.mode = "idle";
        s.until = t + 2 + rng() * 4;
        s.ecoBehavior = null;
      }
      if (s.mode === "follow" && (!s.target || s.followUntil < t)) {
        s.mode = "idle";
        s.until = t + 1;
      }
      anim.current.action = s.action;

    }

    if (faceX !== null && faceZ !== null)
      s.yaw = lerpAngle(s.yaw, Math.atan2(faceX, faceZ), 1 - Math.exp(-dt * 6));
    s.phase += dt * (moving ? 1.3 : 1);
    anim.current.phase = s.phase;
    anim.current.moving = moving;
    // The two birds never quite fold their wings while they hurry somewhere.
    if (resident.catchId) anim.current.air = moving ? 0.3 : 0;

    const ground = spec.height(s.x, s.z);
    s.y += (ground - s.y) * Math.min(1, dt * 10);
    if (root.current) {
      root.current.position.set(s.x, s.y, s.z);
      root.current.rotation.y = s.yaw;
    }
    emoteAge.current += dt;
    reportAgent(id, {
        kind: resident.species,
        x: s.x,
        z: s.z,
        name: resident.name,
        yaw: s.yaw,
        action: s.action,
      });
  });

  const headY = speciesProfiles[resident.species].behavior.headY;
  return (
    <group ref={root} onClick={pet}>
      <AnimalMesh species={resident.species} anim={anim.current} />
      {emoteKind && <Emote kind={emoteKind} ageRef={emoteAge} y={headY} />}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <circleGeometry args={[0.7, 20]} />
        <meshBasicMaterial
          color={speciesProfiles[resident.species].behavior.shadow ?? "#c9b184"}
          transparent
          opacity={0.28}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
