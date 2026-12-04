/** How far, in pixels, a pointer may travel between press and release for
 *  the release to still count as a click. Turning the camera also ends in a
 *  click on whatever is under the pointer; past this it was a drag. */
export const DRAG_THRESHOLD = 5;

/** Whether a click on the scene was the end of a drag. Every handler for a
 *  click in the scene begins with `if (isDrag(e)) return;`. One place says
 *  how far a drag is, so a change there is a change everywhere. */
export function isDrag(event: { delta: number }): boolean {
  return event.delta > DRAG_THRESHOLD;
}
