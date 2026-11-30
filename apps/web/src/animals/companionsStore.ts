import { useSyncExternalStore } from "react";
import type { WildBird } from "@island/contracts";

/**
 * Whether each caught bird walks with the player or waits by its old perch.
 * A bird that has just been caught walks with them: that is what the ball
 * promised. The choice is kept per island on this device, so it survives a
 * reload — it is a comfort, not a save, and is never sent to the server.
 */
export type CompanionMode = "follow" | "home";

const modes = new Map<WildBird, CompanionMode>();
let scope = "";
let version = 0;
const listeners = new Set<() => void>();

const key = (bird: WildBird) => `island-companions.v1:${scope}:${bird}`;

function read(bird: WildBird): CompanionMode {
  if (modes.has(bird)) return modes.get(bird)!;
  let mode: CompanionMode = "follow";
  try {
    const stored = scope ? localStorage.getItem(key(bird)) : null;
    if (stored === "home" || stored === "follow") mode = stored;
  } catch {
    // Storage unavailable: the default stands for this session.
  }
  modes.set(bird, mode);
  return mode;
}
function write(bird: WildBird, mode: CompanionMode) {
  modes.set(bird, mode);
  try {
    if (scope) localStorage.setItem(key(bird), mode);
  } catch {
    // Not saved: the choice lasts until the page is closed.
  }
  version++;
  for (const listen of listeners) listen();
}

/** The island the choices belong to. Changing it starts from what was stored for the new one. */
export function bindCompanions(next: string) {
  if (next === scope) return;
  scope = next;
  modes.clear();
  version++;
  for (const listen of listeners) listen();
}

export function companionMode(bird: WildBird): CompanionMode {
  return read(bird);
}
export function setCompanionMode(bird: WildBird, mode: CompanionMode) {
  write(bird, mode);
}
export function useCompanionMode(bird: WildBird): CompanionMode {
  useSyncExternalStore(subscribe, () => version);
  return read(bird);
}
const subscribe = (listen: () => void) => {
  listeners.add(listen);
  return () => {
    listeners.delete(listen);
  };
};
