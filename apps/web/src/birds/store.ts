import { useSyncExternalStore } from "react";
import {
  BIRD_RULES,
  speciesProfiles,
  wildBirdSpecies,
  type BirdPlay,
  type WildBird,
} from "@island/contracts";
import {
  catchTarget,
  emptyBirdPlay,
  isCaught,
  isWildCatch,
} from "@island/world-core";
import type { Point, WildPose } from "./motion";

/** Who this browser is for catching the island's animals. */
export type BirdRole = "off" | "owner" | "visitor" | "local";

/** One thrown ball, from the player's hand to its result. Times are scene-clock seconds. */
export type BallThrow = {
  /** What it was thrown at: the animal's id in the catch record. */
  target: string;
  caught: boolean;
  /** performance.now() when the server answered. */
  at: number;
  from: { x: number; y: number; z: number };
  /** What the server said; shown when the ball has settled. */
  message: string;
  /** How much of the animal is showing. The ball's animation drives it. */
  birdScale: number;
};

export type BirdNotice = { text: string; tone: "info" | "good" | "warn"; id: number };

/** The fighting bird's charge after a ball bounced off it (see FIGHT in motion.ts). */
export type Fight = {
  start: number;
  from: WildPose;
  /** Where the player stood when it set off; it does not chase. */
  target: Point;
  /** Where it sets the player down, or null when it only bumps them. */
  drop: Point | null;
};

export const wildBirdNames = {
  zapdos: speciesProfiles[wildBirdSpecies.zapdos].label,
  fighter: speciesProfiles[wildBirdSpecies.fighter].label,
} as const satisfies Record<WildBird, string>;

/** The agent id each bird answers to — the same before and after it is caught. */
export const wildBirdAgent = (bird: WildBird) => `island-${wildBirdNames[bird]}`;

/** The id of an animal's live agent: residents are registered as `${scene}-${name}`, and a wild bird, before it is caught, is run by WildBirds under the same id so that catching it changes nothing for a visitor. */
export const catchAgentId = (target: string) =>
  `island-${catchTarget(target)?.resident.name ?? target}`;
export const catchName = (target: string) =>
  catchTarget(target)?.resident.name ?? target;

export { BIRD_RULES, isCaught, isWildCatch };

/** Whether the live agent with this id is a caught animal walking with the player: it has no time for a neighbour's chat. */
export const isCompanionAgent = (agentId: string) =>
  birdRuntime.state.caught.some((target) => catchAgentId(target) === agentId);

/** An animal that has just burst out of a ball runs off a little way first. How long, in seconds, and which way: by agent id. */
export const STARTLE = { seconds: 2.2 } as const;
export type Startle = { x: number; z: number; until: number };
export const startles = new Map<string, Startle>();

/**
 * Everything catching needs between frames. The hook writes the record
 * here; the scene reads it every frame and the HUD re-renders on changes.
 * `poses`, `dodge` and `startles` change every frame without a version
 * bump, so nothing should render from them.
 */
export const birdRuntime = {
  role: "off" as BirdRole,
  state: emptyBirdPlay() as BirdPlay,
  /** The server's clock minus this device's, in ms (0 while playing locally). */
  serverOffset: 0,
  giftReady: false,
  busy: false,
  throw: null as null | BallThrow,
  notice: null as null | BirdNotice,
  /** The fighting bird's charge, or null while it keeps to its track. */
  fight: null as null | Fight,
  poses: { zapdos: null, fighter: null } as Record<WildBird, WildPose | null>,
  /** How hard the fighting bird is swerving right now, 0 … 1. */
  dodge: 0,
  /** Lets a caught animal go, for its details card. Set by the island's ball
   *  control (useBirdPlay); null away from the main island. Resolves to
   *  whether it was done. */
  release: null as null | ((target: string) => Promise<boolean>),
};

let version = 0,
  notices = 0;
const listeners = new Set<() => void>();
const subscribe = (listen: () => void) => {
  listeners.add(listen);
  return () => {
    listeners.delete(listen);
  };
};
/** Records a change and re-renders whoever is showing the animals. */
export function setBirds(patch: Partial<typeof birdRuntime>) {
  Object.assign(birdRuntime, patch);
  version++;
  for (const listen of listeners) listen();
}
export function notifyBirds(text: string, tone: BirdNotice["tone"] = "info") {
  setBirds({ notice: { text, tone, id: ++notices } });
}
export function useBirds() {
  useSyncExternalStore(subscribe, () => version);
  return birdRuntime;
}
