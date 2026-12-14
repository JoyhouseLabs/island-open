import { dismount, mountStyle, useMountRig } from "./birdMount";
import { RidingAvatar } from "./RidingAvatar";
import type { RidingStyle } from "@island/world-core";
import { menus } from "../navigation/store";
import { topInputLayer } from "../navigation/inputLayers";
import { study } from "../study/store";
import { animalDetails } from "../animals/detailsStore";
import { creationSeatPrompt } from "./creationSeatPrompt";
import { learningTravel } from "../learning/travel";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { playerRide } from "./ride";
import * as T from "three";
import {
  buildingDiagnostics as probe,
  measuringBuilding,
} from "../building/diagnostics";
import { buildGridForScene, playerBody } from "@island/contracts";
import type {
  IslandEntity,
  PlaceConfig,
  SubSceneId,
  WorldSnapshot,
} from "@island/contracts";
import {
  approachCreationSeat,
  benchGeometry,
  bodyBlocked,
  bodyBox,
  COMPANION, ridingSpace, ridingStyles,
  creationCollisionBoxes,
  creationObstacles,
  creationSeats,
  deviceBox,
  furnitureObstacles,
  landingY,
  mantleBoost,
  moveBody,
  entityCollisionBoxes,
  type Obstacle,
  readCells,
  safeBody,
  supportY,
  pushOut,
  voxelBoxes,
  walkObstacles,
} from "@island/world-core";
import { specFor } from "../places/specs";
import { AvatarMesh, type AvatarAnim } from "./AvatarModel";
import {
  moveBus,
  cameraMode,
  useFirstPerson,
  playerIntent,
  WALK_SPEED,
  type AvatarConfig,
} from "./avatar";
import { gatePrompt } from "./gatePrompt";
import { gateLabel, sceneTransition } from "./SceneTransition";
import { playerAction } from "./actions";
import { reportAgent, dropAgent, nearestAgent } from "../animals/registry";
import { emitGrowth } from "../progress/store";
import { proximity } from "../dialogue/proximity";
import { presence } from "../presence/client";
import { CarriedCompanions } from "../animals/CarriedCompanions";

export { WALK_SPEED } from "./avatar";
const SPRINT_MULT = 1.7;
const GRAVITY = -22;
const JUMP_V = 7.2;
const PLAYER_R = playerBody.radius;
const NO_EXTRA_OBSTACLES: Obstacle[] = [];
const walkKeys = new Set([
  "w",
  "a",
  "s",
  "d",
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright",
  "shift",
]);

function lerpAngle(from: number, to: number, t: number) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return from + d * t;
}

/**
 * The walkable resident: WASD or tap-to-move inside one scene, a follow
 * camera, and gates that carry the walk between island and rooms.
 */
export function PlayerRig({
  scene,
  avatar,
  entities,
  place,
  walkSpec,
  onGate,
  world,
  extraObstacles = NO_EXTRA_OBSTACLES,
  paused = false,
}: {
  /** Built-in scene, or "place-<id>" for a published place. */
  scene: "island" | SubSceneId | (string & {});
  avatar: AvatarConfig;
  world?: WorldSnapshot;
  extraObstacles?: Obstacle[];
  paused?: boolean;
  entities: IslandEntity[];
  /** Present when the scene is a published place (props collide too). */
  place?: PlaceConfig;
  walkSpec?: ReturnType<typeof specFor>;
  onGate: (dest: "island" | SubSceneId) => void;
}) {
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const spec = walkSpec ?? specFor(scene);
  const obstacles = useMemo<Obstacle[]>(
    () => [
      ...extraObstacles,
      ...creationObstacles(world?.creations ?? []),
      ...furnitureObstacles(world?.furniture ?? []),
      ...walkObstacles(
        scene,
        walkSpec && place ? [] : entities.filter(
          (e) => !world?.entityPlacements?.some((p) => p.entityId === e.id),
        ),
        place,
      ),
    ],
    [
      scene,
      entities,
      place,
      walkSpec,
      world?.entityPlacements,
      world?.furniture,
      world?.creations,
      extraObstacles,
    ],
  );
  const grid = buildGridForScene(scene);
  const cells = useMemo(
    () => readCells(world?.construction),
    [world?.construction],
  );
  const customBoxes = useMemo(
    () => creationCollisionBoxes(world?.creations ?? []),
    [world?.creations],
  );
  const customSeats = useMemo(
    () => creationSeats(world?.creations ?? []),
    [world?.creations],
  );
  const customTops = useMemo(
    () =>
      customBoxes.map((b) => ({
        x: (b.min.x + b.max.x) / 2,
        z: (b.min.z + b.max.z) / 2,
        r: 0,
        halfSize: { x: (b.max.x - b.min.x) / 2, z: (b.max.z - b.min.z) / 2 },
        standY: b.max.y,
      })),
    [customBoxes],
  );
  const boxes = useMemo(
    () => [
      ...customBoxes,
      ...(world?.devices ?? []).flatMap((d) => {
        const b = deviceBox(d);
        return b ? [b] : [];
      }),
      ...(world?.entityPlacements ?? []).flatMap((p) => {
        const e = entities.find((e) => e.id === p.entityId);
        return e ? entityCollisionBoxes(e, p.y) : [];
      }),
    ],
    [customBoxes, world?.devices, world?.entityPlacements, entities],
  );
  const companionTerrain = {
    height: spec.height,
    walkable: (x: number, z: number) => {
      if (!spec.walkable(x, z)) return false;
      const y = spec.height(x, z);
      const pushed = pushOut(x, z, y, obstacles, PLAYER_R);
      if (Math.hypot(pushed.x - x, pushed.z - z) > 0.001) return false;
      return !bodyBlocked({ x, y, z }, cells, boxes, grid);
    },
  };
  const raisedSeats = useMemo(
    () =>
      (world?.entityPlacements ?? []).flatMap((p) => {
        const e = entities.find(
          (e) => e.id === p.entityId && e.kind === "bench",
        );
        return e ? [{ x: e.x, z: e.z, standY: p.y + benchGeometry.seatY }] : [];
      }),
    [world?.entityPlacements, entities],
  );
  const group = useRef<T.Group>(null),
    marker = useRef<T.Mesh>(null),
    gateRing = useRef<T.Mesh>(null);
  const camera = useThree((s) => s.camera),
    gl = useThree((s) => s.gl),
    controls = useThree((s) => s.controls) as
      | (T.EventDispatcher & {
          target: T.Vector3;
          update: () => void;
          enabled?: boolean;
        })
      | null;
  const firstPerson = useFirstPerson();
  // The prompt chip and the Space key share this entry point.
  gatePrompt.onEnter = () => {
    const near = gatePrompt.near;
    if (!near || proximity.speaker) return;
    emitGrowth({ type: "walk.gate_crossed", detail: String(near.dest) });
    sceneTransition.go(gateLabel(near.dest), () => onGate(near.dest));
  };
  const pos = useRef(
      new T.Vector3(
        spec.spawn.x,
        spec.height(spec.spawn.x, spec.spawn.z),
        spec.spawn.z,
      ),
    ),
    yaw = useRef(Math.PI),
    target = useRef<{ x: number; z: number } | null>(null),
    keys = useRef(new Set<string>()),
    anim = useRef<AvatarAnim>({ phase: 0, moving: false }),
    vy = useRef(0),
    grounded = useRef(true),
    wantJump = useRef(false),
    mantled = useRef(false),
    pose = useRef<{ kind: "wave" | "spin"; until: number } | null>(null),
    sitting = useRef(false),
    customSitting = useRef<ReturnType<typeof creationSeats>[number] | null>(
      null,
    ),
    fpYaw = useRef(Math.PI),
    fpPitch = useRef(-0.04);
  const rideClear = (style: RidingStyle, x: number, z: number) => ridingSpace(style, x, z, (px, pz) => {
    const y = spec.height(px, pz);
    return companionTerrain.walkable(px, pz) && !bodyBlocked({ x: px, y: y + ridingStyles[style].lift + 1, z: pz }, cells, boxes, grid);
  });
  const bird = useMountRig(scene, !paused, style => grounded.current && !sitting.current &&
    Math.abs(pos.current.y - spec.height(pos.current.x, pos.current.z)) < 0.45 && rideClear(style, pos.current.x, pos.current.z));
  const ride = bird && ridingStyles[mountStyle(bird)];
  const scratch = useMemo(
    () => ({
      dir: new T.Vector3(),
      fwd: new T.Vector3(),
      right: new T.Vector3(),
      up: new T.Vector3(0, 1, 0),
      desired: new T.Vector3(),
      prevTarget: new T.Vector3(),
      delta: new T.Vector3(),
      introDir: new T.Vector3(),
      eye: new T.Euler(0, 0, 0, "YXZ"),
    }),
    [],
  );
  const intro = useRef({ start: -1, from: 0 });
  useEffect(() => {
    const back = learningTravel.pending;
    if (back?.scene === scene && back.worldId === learningTravel.worldId) {
      if (back.position) {
        const p = safeBody(
          {
            x: back.position.x,
            y: spec.height(back.position.x, back.position.z),
            z: back.position.z,
          },
          cells,
          boxes, grid,
        );
        pos.current.set(p.x, p.y, p.z);
        yaw.current = back.position.yaw;
        fpYaw.current = yaw.current;
        controls?.target.set(p.x, p.y + 1.3, p.z);
      }
      learningTravel.pending = null;
    }
    return () => {
      if (learningTravel.current?.scene === scene)
        learningTravel.current = null;
    };
  }, [scene]);

  useEffect(() => {
    if (
      customSitting.current &&
      !customSeats.some(
        (s) =>
          s.id === customSitting.current!.id &&
          s.x === customSitting.current!.x &&
          s.z === customSitting.current!.z &&
          s.standY === customSitting.current!.standY &&
          s.yaw === customSitting.current!.yaw,
      )
    ) {
      customSitting.current = null;
      sitting.current = false;
    }
    const p = safeBody(pos.current, cells, boxes, grid);
    pos.current.set(p.x, p.y, p.z);
  }, [cells, boxes, customSeats]);
  useEffect(() => {
    const reset = () => {
      dismount();
      pos.current.set(
        spec.spawn.x,
        spec.height(spec.spawn.x, spec.spawn.z),
        spec.spawn.z,
      );
      target.current = null;
      vy.current = 0;
    };
    window.addEventListener("island-safe-entry", reset);
    return () => window.removeEventListener("island-safe-entry", reset);
  }, [spec]);
  // 「去看看」 on the discussion feed sets the avatar down beside the meeting
  // spot, on the nearest free ground like a safe re-entry, and turns it
  // towards what is going on there.
  useEffect(() => {
    const visit = (e: Event) => {
      const at = (e as CustomEvent<{ x: number; z: number; faceX?: number; faceZ?: number }>).detail;
      if (!at) return;
      dismount();
      const p = safeBody(
        { x: at.x, y: spec.height(at.x, at.z), z: at.z },
        cells,
        boxes, grid,
      );
      pos.current.set(p.x, p.y, p.z);
      target.current = null;
      vy.current = 0;
      if (at.faceX !== undefined && at.faceZ !== undefined && controls) {
        // Turn to it, and put the follow camera behind the avatar so the
        // gathering is in the middle of the view, not off behind the feed.
        const cam = camera.position,
          back = new T.Vector3(p.x - at.faceX, 0, p.z - at.faceZ);
        yaw.current = Math.atan2(at.faceX - p.x, at.faceZ - p.z);
        fpYaw.current = yaw.current;
        if (back.lengthSq() > 0.01) {
          const lift = cam.y - controls.target.y;
          back.setLength(
            Math.hypot(cam.x - controls.target.x, cam.z - controls.target.z),
          );
          cam.set(p.x + back.x, p.y + 1.3 + lift, p.z + back.z);
        }
      }
      controls?.target.set(p.x, p.y + 1.3, p.z);
    };
    window.addEventListener("island-society-visit", visit);
    return () => window.removeEventListener("island-society-visit", visit);
  }, [spec, cells, boxes, controls, camera]);

  // First person: entering syncs the view with where the avatar faces;
  // leaving re-centres the orbit controls on the player so the follow
  // camera resumes gracefully.
  useEffect(() => {
    if (firstPerson) {
      fpYaw.current = yaw.current;
      fpPitch.current = -0.04;
    } else if (controls?.target) {
      controls.target.set(pos.current.x, pos.current.y + 1.3, pos.current.z);
      if (controls.enabled === false) controls.enabled = true;
    }
  }, [firstPerson, controls]);

  // Drag anywhere on the canvas to look around while in first person
  // (the orbit controls are disabled, so the drag is all ours).
  useEffect(() => {
    if (!firstPerson) return;
    const el = gl.domElement;
    let dragging = false,
      lastX = 0,
      lastY = 0;
    const down = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      fpYaw.current -= (e.clientX - lastX) * 0.0045;
      fpPitch.current = T.MathUtils.clamp(
        fpPitch.current - (e.clientY - lastY) * 0.0035,
        -0.7,
        0.6,
      );
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const up = () => {
      dragging = false;
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (controls && controls.enabled === false) controls.enabled = true;
    };
  }, [firstPerson, gl, controls]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (menus.panel || study.card || pausedRef.current || animalDetails.selected) return;
      if ((e.target as HTMLElement)?.closest("button,select,[contenteditable=true]")) return;
      const el = document.activeElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      const k = e.key.toLowerCase();
      if (walkKeys.has(k)) {
        keys.current.add(k);
        if (e.key.startsWith("Arrow")) e.preventDefault();
        return;
      }
      // Space jumps — unless someone nearby wants to talk (TalkPrompt wins).
      if (k === " ") {
        if (!e.repeat) wantJump.current = true;
        return;
      }
      if (k === "1") playerAction.trigger("wave");
      else if (k === "2") playerAction.trigger("sit");
      else if (k === "3") playerAction.trigger("spin");
      else if (k === "v" && !e.repeat && playerIntent.active)
        cameraMode.toggle();
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const clear = () => keys.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      creationSeatPrompt.report(null);
      dropAgent("player");
      playerRide.boostUntil = -1;
      proximity.setSpeaker(null);
      // One final standing frame: visitors keep seeing the avatar at rest
      // instead of it blinking out when walk mode toggles off.
      presence.pose(pos.current.x, pos.current.z, yaw.current, false);
    };
  }, []);

  useFrame(({ clock }, rawDt) => {
    if (!group.current) return;
    if (menus.panel || study.card || pausedRef.current) {
      keys.current.clear(); target.current = null; wantJump.current = false; moveBus.take();
      return;
    }
    const dt = Math.min(rawDt, 0.05);
    const frameStart = { x: pos.current.x, y: pos.current.y, z: pos.current.z };

    // Carried a few steps by the fighting bird (the player threw a ball at it
    // and missed): the body goes where the bird says, whatever the keys say.
    const held = playerRide.held;
    if (held) {
      dismount();
      keys.current.clear(); target.current = null; wantJump.current = false; moveBus.take();
      pos.current.set(held.x, held.y, held.z);
      yaw.current = held.yaw;
      vy.current = 0;
      grounded.current = false;
      anim.current.moving = false;
      anim.current.airborne = true;
      anim.current.phase += dt;
      group.current.position.copy(pos.current);
      group.current.rotation.y = yaw.current;
      reportAgent("player", { kind: "player", x: pos.current.x, z: pos.current.z, yaw: yaw.current });
      presence.pose(pos.current.x, pos.current.z, yaw.current, true);
      return;
    }
    // One step waiting from a charge that was not animated (reduced motion).
    if (playerRide.place) {
      pos.current.set(playerRide.place.x, playerRide.place.y, playerRide.place.z);
      playerRide.place = null;
      vy.current = 0;
      grounded.current = true;
    }

    const clicked = moveBus.take();
    if (clicked && spec.walkable(clicked.x, clicked.z))
      target.current = clicked;

    // Gates never teleport on their own: standing in a doorway only shows
    // the entry prompt (and Space steps through, handled further down).
    let gateNear: (typeof spec.gates)[number] | null = null;
    for (const gate of spec.gates)
      if (
        Math.hypot(pos.current.x - gate.x, pos.current.z - gate.z) < gate.radius
      ) {
        gateNear = gate;
        break;
      }

    if (animalDetails.selected) {
      keys.current.clear();
      target.current = null;
      wantJump.current = false;
    }

    // Keyboard direction is relative to where the camera looks.
    let vx = 0,
      vz = 0;
    const k = keys.current;
    const kx =
      (k.has("d") || k.has("arrowright") ? 1 : 0) -
      (k.has("a") || k.has("arrowleft") ? 1 : 0);
    const kz =
      (k.has("s") || k.has("arrowdown") ? 1 : 0) -
      (k.has("w") || k.has("arrowup") ? 1 : 0);
    if (kx || kz) {
      target.current = null;
      camera.getWorldDirection(scratch.fwd);
      scratch.fwd.y = 0;
      scratch.fwd.normalize();
      // fwd x up points to the camera's screen-right.
      scratch.right.crossVectors(scratch.fwd, scratch.up);
      scratch.dir
        .set(0, 0, 0)
        .addScaledVector(scratch.fwd, -kz)
        .addScaledVector(scratch.right, kx);
      scratch.dir.normalize();
      vx = scratch.dir.x;
      vz = scratch.dir.z;
    } else if (target.current) {
      const dx = target.current.x - pos.current.x,
        dz = target.current.z - pos.current.z,
        dist = Math.hypot(dx, dz);
      if (dist < 0.3) {
        target.current = null;
      } else {
        vx = dx / dist;
        vz = dz / dist;
      }
    }

    const nearbySeat = customSeats
      .filter(
        (s) => Math.hypot(s.x - pos.current.x, s.z - pos.current.z) <= 2.5,
      )
      .sort(
        (a, b) =>
          Math.hypot(a.x - pos.current.x, a.z - pos.current.z) -
          Math.hypot(b.x - pos.current.x, b.z - pos.current.z),
      )[0];
    const seatApproach = nearbySeat
      ? approachCreationSeat(pos.current, nearbySeat, cells, boxes, obstacles, grid)
      : null;
    creationSeatPrompt.report(
      customSitting.current && sitting.current
        ? "sitting"
        : nearbySeat
          ? seatApproach
            ? "ready"
            : "blocked"
          : null,
    );
    // Actions from the bus: panel buttons, number keys, the mobile jump.
    let explicitJump = false;
    for (;;) {
      const action = playerAction.take();
      if (!action) break;
      if (animalDetails.selected || (bird && (action === "sit" || action === "jump"))) continue;
      if (action === "jump") {
        wantJump.current = true;
        explicitJump = true;
      } else if (action === "sit") {
        if (sitting.current) {
          sitting.current = false;
          customSitting.current = null;
        } else if (nearbySeat) {
          if (seatApproach) {
            pos.current.set(seatApproach.x, seatApproach.y, seatApproach.z);
            Object.assign(frameStart, seatApproach);
            target.current = null;
            vx = 0;
            vz = 0;
            sitting.current = true;
            customSitting.current = nearbySeat;
            grounded.current = true;
            vy.current = 0;
            yaw.current = nearbySeat.yaw;
          }
        } else {
          const seat = raisedSeats.find(
            (s) =>
              Math.hypot(s.x - pos.current.x, s.z - pos.current.z) < 1.8 &&
              pos.current.z >= s.z &&
              Math.abs(s.standY - pos.current.y) <= 1.8,
          );
          if (seat) {
            // Lift then approach, checking both segments; never sit through a
            // wall, a backrest or a low ceiling, or teleport up a tall platform.
            const lift = moveBody(
              pos.current,
              { x: 0, y: seat.standY - pos.current.y, z: 0 },
              cells,
              boxes, grid,
            );
            const approach = moveBody(
              lift.position,
              {
                x: seat.x - lift.position.x,
                y: 0,
                z: seat.z - lift.position.z,
              },
              cells,
              boxes, grid,
            );
            if (
              Math.abs(approach.position.x - seat.x) < 0.01 &&
              Math.abs(approach.position.z - seat.z) < 0.01 &&
              Math.abs(approach.position.y - seat.standY) < 0.01
            ) {
              pos.current.set(seat.x, seat.standY, seat.z);
              Object.assign(frameStart, approach.position);
              target.current = null;
              sitting.current = true;
              grounded.current = true;
              vy.current = 0;
              yaw.current = 0;
            }
            continue;
          }
          // Sit on the nearest bench when one is close enough.
          let best: Obstacle | null = null,
            bestD = Infinity;
          for (const o of obstacles)
            if (o.standY !== undefined) {
              const d = Math.hypot(o.x - pos.current.x, o.z - pos.current.z);
              if (d < 1.8 && d < bestD) {
                best = o;
                bestD = d;
              }
            }
          if (best) {
            pos.current.x = best.x;
            pos.current.z = best.z;
            pos.current.y = best.standY ?? 0.45;
          }
          sitting.current = true;
          grounded.current = true;
          vy.current = 0;
        }
      } else
        pose.current = {
          kind: action,
          until: clock.elapsedTime + (action === "wave" ? 2.4 : 1.6),
        };
    }
    // Any move input stands you back up.
    if (sitting.current && (kx || kz || target.current || wantJump.current)) {
      sitting.current = false;
      customSitting.current = null;
    }
    if (sitting.current) {
      vx = 0;
      vz = 0;
      target.current = null;
    }

    // Walking beside the fighting bird, once it has moved in, is a little quicker.
    const speed =
      WALK_SPEED *
      (ride?.speed ?? ((k.has("shift") ? SPRINT_MULT : 1) *
        (clock.elapsedTime < playerRide.boostUntil ? COMPANION.greetingSpeed : 1)));
    let moved = false;
    if (vx || vz) {
      const prevX = pos.current.x,
        prevZ = pos.current.z;
      const nx = pos.current.x + vx * speed * dt,
        nz = pos.current.z + vz * speed * dt;
      const passable = bird ? (x: number, z: number) => rideClear(mountStyle(bird), x, z) : spec.walkable;
      if (passable(nx, nz)) {
        pos.current.x = nx;
        pos.current.z = nz;
        moved = true;
      } else if (passable(nx, pos.current.z)) {
        pos.current.x = nx;
        moved = true;
      } else if (passable(pos.current.x, nz)) {
        pos.current.z = nz;
        moved = true;
      } else target.current = null;
      if (moved) {
        // Push out of solid things; standable tops stop blocking once the
        // player is at their surface, so a fall can land on a bench.
        const pushed = pushOut(
          pos.current.x,
          pos.current.z,
          pos.current.y,
          obstacles,
          PLAYER_R,
        );
        pos.current.x = pushed.x;
        pos.current.z = pushed.z;
        if (!spec.walkable(pos.current.x, pos.current.z)) {
          pos.current.x = prevX;
          pos.current.z = prevZ;
        }
        yaw.current = lerpAngle(
          yaw.current,
          Math.atan2(vx, vz),
          1 - Math.exp(-dt * 12),
        );
      }
    }
    if (!moved) target.current = null;

    // Vertical: jump, gravity, standing on things, and a climb assist.
    const landAt = () =>
      supportY(
        pos.current.x,
        pos.current.z,
        spec.height(pos.current.x, pos.current.z),
        obstacles,
        pos.current.y,
      );
    if (wantJump.current) {
      wantJump.current = false;
      // Standing in a doorway: Space steps through it (a conversation
      // partner nearby still takes priority). gatePrompt.enter() counts
      // the deed and runs the veil transition, same as the chip.
      if (!explicitJump && gateNear && !proximity.speaker) {
        gatePrompt.enter();
      } else if (
        !bird && grounded.current &&
        (explicitJump || !proximity.speaker) &&
        !sitting.current
      ) {
        vy.current = JUMP_V;
        grounded.current = false;
        mantled.current = false;
      }
    }
    const foot = bodyBox(pos.current);
    foot.min.y = pos.current.y - 0.2;
    foot.max.y = pos.current.y + 0.05;
    const tops = voxelBoxes(cells, foot, grid)
      .concat(boxes)
      .filter(
        (b) =>
          b.max.y <= pos.current.y + 0.05 &&
          b.max.x > foot.min.x &&
          b.min.x < foot.max.x &&
          b.max.z > foot.min.z &&
          b.min.z < foot.max.z,
      );
    const ground = Math.max(landAt(), ...tops.map((b) => b.max.y));
    if (grounded.current) {
      mantled.current = false;
      if (ground < pos.current.y - 0.25) {
        // Walked off an edge: let gravity take over.
        grounded.current = false;
        // Climb assistance belongs to an intentional jump, not a step off.
        mantled.current = true;
        vy.current = 0;
      } else pos.current.y = ground;
    }
    if (!grounded.current) {
      // Almost reaching a crate or platform edge gives one helping push.
      const boost = mantleBoost(
        vy.current,
        pos.current.x,
        pos.current.z,
        pos.current.y,
        [...obstacles, ...customTops],
        mantled.current,
      );
      vy.current = boost.vy;
      mantled.current = boost.mantled;
      const previousFeetY = pos.current.y;
      vy.current += GRAVITY * dt;
      pos.current.y += vy.current * dt;
      // Land on the actual top, using the same footprint as standing.
      const land = landingY(
        pos.current.x,
        pos.current.z,
        spec.height(pos.current.x, pos.current.z),
        obstacles,
        pos.current.y,
        previousFeetY,
      );
      if (vy.current <= 0 && pos.current.y <= land) {
        pos.current.y = land;
        vy.current = 0;
        grounded.current = true;
      }
    }

    const motion = moveBody(
      frameStart,
      {
        x: pos.current.x - frameStart.x,
        y: pos.current.y - frameStart.y,
        z: pos.current.z - frameStart.z,
      },
      cells,
      boxes, grid, grounded.current && !bird && !sitting.current,
    );
    if (motion.blocked.y) {
      if (pos.current.y < frameStart.y) grounded.current = true;
      vy.current = 0;
    }
    pos.current.set(motion.position.x, motion.position.y, motion.position.z);
    if (measuringBuilding)
      probe.player = {
        x: pos.current.x,
        y: pos.current.y,
        z: pos.current.z,
        sitting: sitting.current,
        seat: customSitting.current?.id ?? null,
      };
    anim.current.creationSeat = !!customSitting.current && sitting.current;
    anim.current.moving = moved && !sitting.current;
    anim.current.airborne = !grounded.current;
    anim.current.phase += dt * (moved ? (k.has("shift") ? 2 : 1.2) : 1);
    if (pose.current && clock.elapsedTime > pose.current.until)
      pose.current = null;
    anim.current.action = sitting.current
      ? "sit"
      : (pose.current?.kind ?? undefined);
    group.current.position.copy(pos.current);
    learningTravel.current = {
      scene,
      x: pos.current.x,
      z: pos.current.z,
      yaw: yaw.current,
    };
    group.current.rotation.y = yaw.current;
    reportAgent("player", {
      kind: "player",
      x: pos.current.x,
      z: pos.current.z,
      y: pos.current.y,
      // Which way the player faces, for a companion that comes to rest behind them.
      yaw: yaw.current,
    });
    // Same-room players ride along whenever walking is on (the presence
    // singleton drops the update when nobody is connected).
    presence.pose(pos.current.x, pos.current.z, yaw.current, moved);
    // The island is a big place with a big fox — talk range widens there.
    const near = nearestAgent(
      pos.current.x,
      pos.current.z,
      scene === "island" ? 7 : 4.6,
      "player",
    );
    proximity.setSpeaker(near);

    if (marker.current) {
      marker.current.visible = !!target.current;
      if (target.current) {
        marker.current.position.set(
          target.current.x,
          spec.height(target.current.x, target.current.z) + 0.15,
          target.current.z,
        );
        marker.current.rotation.z += dt * 2;
      }
    }

    // Camera: first person rides the avatar's eyes; otherwise the follow
    // rig drags the orbit target along with the resident.
    if (firstPerson) {
      group.current.visible = false;
      if (controls && controls.enabled !== false) controls.enabled = false;
      camera.position.set(pos.current.x, pos.current.y + 1.55 + (ride ? ride.lift + ride.seat : 0), pos.current.z);
      scratch.eye.set(fpPitch.current, fpYaw.current, 0);
      camera.quaternion.setFromEuler(scratch.eye);
    } else if (controls?.target) {
      group.current.visible = true;
      if (controls && controls.enabled !== true) controls.enabled = true;
      scratch.desired.set(pos.current.x, pos.current.y + 1.3 + (ride ? ride.lift + ride.seat : 0), pos.current.z);
      scratch.prevTarget.copy(controls.target);
      controls.target.lerp(scratch.desired, 1 - Math.exp(-dt * 5));
      camera.position.add(
        scratch.delta.copy(controls.target).sub(scratch.prevTarget),
      );
      // Starting to walk eases the camera in from overview to shoulder view.
      const min =
        (controls as unknown as { minDistance?: number }).minDistance ?? 8;
      const want = Math.max(14, min);
      if (intro.current.start < 0) {
        intro.current.start = clock.elapsedTime;
        intro.current.from = camera.position.distanceTo(controls.target);
      }
      const k = Math.min(1, (clock.elapsedTime - intro.current.start) / 1.1);
      if (k < 1 && intro.current.from > want * 1.05) {
        const eased = 1 - Math.pow(1 - k, 3);
        const dist = intro.current.from + (want - intro.current.from) * eased;
        scratch.introDir.copy(camera.position).sub(controls.target);
        const len = scratch.introDir.length() || 1;
        camera.position
          .copy(controls.target)
          .addScaledVector(scratch.introDir.multiplyScalar(dist / len), 1);
      }
      controls.update();
    }

    // Report the doorway and mark it with a soft spinning ring.
    gatePrompt.report(
      gateNear
        ? {
            dest: gateNear.dest,
            label: gateLabel(gateNear.dest),
            x: gateNear.x,
            z: gateNear.z,
          }
        : null,
    );
    if (gateRing.current) {
      gateRing.current.visible = !!gateNear;
      if (gateNear) {
        gateRing.current.position.set(
          gateNear.x,
          spec.height(gateNear.x, gateNear.z) + 0.12,
          gateNear.z,
        );
        gateRing.current.rotation.z += dt * 1.6;
      }
    }
  });

  return (
    <>
      {scene !== "island" && <CarriedCompanions scene={scene} entities={entities} terrain={companionTerrain} speed={WALK_SPEED} />}
      <group ref={group}>
        {/* A tap on one's own avatar opens its growth profile. Nothing else
            takes the tap: not the ground under it, and nothing while a menu,
            a question or a profile already holds the foreground. */}
        <group
          onClick={(e) => {
            e.stopPropagation();
            if (topInputLayer() || menus.panel || study.card || animalDetails.selected) return;
            menus.open("growth");
          }}
        >
          {bird ? <RidingAvatar bird={bird} avatar={avatar} anim={anim.current} /> : <AvatarMesh config={avatar} anim={anim.current} />}
        </group>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <circleGeometry args={[0.55, 20]} />
          <meshBasicMaterial
            color={avatar.accent}
            transparent
            opacity={0.35}
            depthWrite={false}
          />
        </mesh>
      </group>
      <mesh ref={marker} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.5, 0.65, 24]} />
        <meshBasicMaterial
          color="#f2ead0"
          transparent
          opacity={0.8}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={gateRing} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[1.1, 1.35, 28]} />
        <meshBasicMaterial
          color="#e9c86a"
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}
