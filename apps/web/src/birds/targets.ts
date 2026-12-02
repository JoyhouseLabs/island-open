/**
 * Where a catchable animal is right now, and whether a ball may be thrown at
 * it from where the player stands. One answer for the ball control, the
 * thrown ball and the play record, so they never disagree.
 */
import { speciesProfiles, type WildBird } from "@island/contracts";
import {
  birdInRange,
  CATCH,
  catchTarget,
  catchTargets,
  isCaught,
  isWildCatch,
} from "@island/world-core";
import { agentById } from "../animals/registry";
import { birdRuntime, catchAgentId } from "./store";

export type TargetPose = { x: number; z: number; height: number };

/** The animal's live position: a wild bird from its pose, anyone else from where the scene last reported it. */
export function targetPose(target: string): TargetPose | null {
  const wild = isWildCatch(target)
    ? birdRuntime.poses[target as WildBird]
    : null;
  if (wild) return { x: wild.x, z: wild.z, height: wild.height };
  const agent = agentById(catchAgentId(target));
  return agent ? { x: agent.x, z: agent.z, height: agent.y ?? 0 } : null;
}

/** How far above its feet a ball meets the animal: a bird in the body, a giraffe a good deal higher. */
export function targetHeight(target: string): number {
  const species = catchTarget(target)?.resident.species ?? "panda";
  const headY = speciesProfiles[species].behavior.headY;
  return isWildCatch(target) ? 0.45 : Math.min(1.6, Math.max(0.45, headY * 0.35));
}

/** Actions an animal reports while it is with the others at a discussion: no ball is thrown at it then. */
const GATHERING = new Set(["walk", "discuss"]);

/**
 * Whether a ball may be thrown at `target` from where the player stands.
 * The server judges the same ground (see `birdInRange`): a wild bird's
 * perch or meadow, a resident's whole range around its home. For a resident
 * the player must also be close to the animal itself, wherever it has
 * wandered to. An animal that is not here, or is off at a discussion, cannot
 * be thrown at.
 */
export function canReach(target: string, player: { x: number; z: number }): boolean {
  if (!birdInRange(target, player) || isCaught(birdRuntime.state, target)) return false;
  if (isWildCatch(target)) return true;
  const agent = agentById(catchAgentId(target));
  if (!agent || GATHERING.has(agent.action ?? "")) return false;
  return Math.hypot(agent.x - player.x, agent.z - player.z) <= CATCH.near;
}

/** Close to the animal, but further from its home than the server allows: said in words, not as "go closer". */
export function beyondHomeRange(target: string, player: { x: number; z: number }): boolean {
  const at = targetPose(target);
  return (
    !isWildCatch(target) &&
    !!at &&
    Math.hypot(at.x - player.x, at.z - player.z) <= CATCH.near &&
    !birdInRange(target, player)
  );
}

/** Every animal a ball may be thrown at right now, nearest first. */
export function inReach(
  player: { x: number; z: number },
  may: (target: string) => boolean = () => true,
): string[] {
  const distance = (target: string) => {
    const at = targetPose(target);
    return at ? Math.hypot(at.x - player.x, at.z - player.z) : Infinity;
  };
  return catchTargets
    .map((t) => t.id)
    .filter((id) => may(id) && canReach(id, player))
    .sort((a, b) => distance(a) - distance(b));
}
