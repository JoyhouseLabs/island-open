/** The only way another islander may move the player: the fighting bird,
 *  after the player has thrown a ball at it, bumps them and may carry them a
 *  few steps. Nothing is taken, and they are always set down on walkable
 *  ground. The walking rig reads this every frame. */
export const playerRide = {
  /** While set, the player's body is wherever this says, whatever the keys say. */
  held: null as null | { x: number; y: number; z: number; yaw: number },
  /** A single step to take on the next frame, for when there is nothing to watch. */
  place: null as null | { x: number; y: number; z: number },
  /** Scene time until which the fighting bird's company makes the player quicker. */
  boostUntil: -1,
};
