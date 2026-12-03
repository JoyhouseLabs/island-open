import { useSyncExternalStore } from "react";

/**
 * Whether each caught animal walks with the player or waits where it used to
 * live. One that has just been caught walks with them: that is what the ball
 * promised. The choice is kept per island on this device, so it survives a
 * reload — it is a comfort, not a save, and is never sent to the server.
 * It is remembered by the animal's id in the catch record, so it still holds
 * if the animal is let go and caught again.
 */
export type CompanionMode = "follow" | "home";

const modes = new Map<string, CompanionMode>();
let scope = "";
let version = 0;
const listeners = new Set<() => void>();

const key = (target: string) => `island-companions.v1:${scope}:${target}`;

function read(target: string): CompanionMode {
  if (modes.has(target)) return modes.get(target)!;
  let mode: CompanionMode = "follow";
  try {
    const stored = scope ? localStorage.getItem(key(target)) : null;
    if (stored === "home" || stored === "follow") mode = stored;
  } catch {
    // Storage unavailable: the default stands for this session.
  }
  modes.set(target, mode);
  return mode;
}
function write(target: string, mode: CompanionMode) {
  modes.set(target, mode);
  try {
    if (scope) localStorage.setItem(key(target), mode);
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

export function companionMode(target: string): CompanionMode {
  return read(target);
}
export function setCompanionMode(target: string, mode: CompanionMode) {
  write(target, mode);
}
export function useCompanionMode(target: string): CompanionMode {
  useCompanionModes();
  return read(target);
}

export function useCompanionModes() {
  useSyncExternalStore(subscribe, () => version);
}
const subscribe = (listen: () => void) => {
  listeners.add(listen);
  return () => {
    listeners.delete(listen);
  };
};
