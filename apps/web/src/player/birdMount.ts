import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { speciesProfiles, wildBirdSpecies, type WildBird } from "@island/contracts";
import { type RidingStyle } from "@island/world-core";
import { companionMode, setCompanionMode, useCompanionModes } from "../animals/companionsStore";
import { useBirdSession } from "../birds/BirdSession";
import { birdRuntime, isCaught } from "../birds/store";

export function mountStyle(bird: WildBird): RidingStyle {
  return speciesProfiles[wildBirdSpecies[bird]].behavior.mount!;
}

type Rig = { canStart: (style: RidingStyle) => boolean; canvas: HTMLCanvasElement };
let rig: Rig | null = null;
let mounted: WildBird | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(notify => notify());
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
};
export const currentMount = () => mounted;
export function useRideAvailable() {
  return useSyncExternalStore(subscribe, () => rig !== null);
}
export function useRidingBird() {
  return useSyncExternalStore(subscribe, currentMount);
}
export function dismount() {
  if (!mounted) return;
  mounted = null;
  changed();
}
export function mountBird(bird: WildBird): string | null {
  if (!["owner", "local"].includes(birdRuntime.role) || !isCaught(birdRuntime.state, bird))
    return "先在自己的岛上收服这位伙伴。";
  if (!rig) return "到室外开启化身行走，就可以骑上伙伴。";
  if (birdRuntime.busy || birdRuntime.fight || birdRuntime.throw) return "等这次互动结束再骑吧。";
  if (!rig.canStart(mountStyle(bird))) return "先站到一块平稳、开阔的地面上，再试一次。";
  setCompanionMode(bird, "follow");
  mounted = bird;
  changed();
  // Closing the profile restores focus to its menu button. Give directional
  // keys back to the current scene once that layout cleanup has completed.
  const activeRig = rig;
  requestAnimationFrame(() => {
    if (rig !== activeRig || mounted !== bird) return;
    activeRig.canvas.tabIndex = -1;
    activeRig.canvas.focus({ preventScroll: true });
  });
  return null;
}

// Each walking rig owns its ride. Route changes, a paused trial, another
// account, or losing the caught animal all put the player back on foot.
export function useMountRig(scene: string, available: boolean, canStart: Rig["canStart"]) {
  const play = useBirdSession();
  const canvas = useThree(state => state.gl.domElement);
  const check = useRef(canStart);
  check.current = canStart;
  const bird = useRidingBird();
  useCompanionModes();
  const enabled = available && !!play?.ready && scene !== "library" && scene !== "lab";
  useLayoutEffect(() => {
    if (!enabled) return;
    const active = { canvas, canStart: (style: RidingStyle) => check.current(style) };
    rig = active;
    changed();
    return () => {
      if (rig === active) { rig = null; mounted = null; changed(); }
    };
  }, [scene, enabled, canvas]);
  const stillFollowing = !!bird && !!play?.state.caught.includes(bird) && companionMode(bird) === "follow";
  useLayoutEffect(() => { if (bird && !stillFollowing) dismount(); }, [bird, stillFollowing]);
  return enabled && stillFollowing ? bird : null;
}
