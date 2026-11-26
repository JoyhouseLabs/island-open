import { useSyncExternalStore } from "react";
import {
  speciesProfiles,
  wildBirdSpecies,
  type BirdPlay,
  type WildBird,
} from "@island/contracts";
import { emptyBirdPlay } from "@island/world-core";
import type { Point, WildPose } from "./motion";

/** Who this browser is for the wild birds. */
export type BirdRole = "off" | "owner" | "visitor" | "local";

/** One thrown ball, from the player's hand to its result. Times are scene-clock seconds. */
export type BallThrow = {
  bird: WildBird;
  caught: boolean;
  /** performance.now() when the server answered. */
  at: number;
  from: { x: number; y: number; z: number };
  /** What the server said; shown when the ball has settled. */
  message: string;
  /** How much of the bird is showing. The ball's animation drives it. */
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

/**
 * Everything the wild birds need between frames. The hook writes the record
 * here; the scene reads it every frame and the HUD re-renders on changes.
 * `poses` and `dodge` change every frame without a version bump, so nothing
 * should render from them.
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
/** Records a change and re-renders whoever is showing the birds. */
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
