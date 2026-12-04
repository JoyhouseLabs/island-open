/**
 * How long a click on a forage thing waits for a second one on the same
 * thing: two in a row pick it up, one on its own opens its card. The first
 * click cannot act at once — its card would cover the scene and take the
 * second click itself. Between what phones allow a double tap (300 ms on
 * Android, 360 ms on iOS), so that children's double clicks are not missed.
 */
export const DOUBLE_CLICK_MS = 350;

/** What an earlier click left behind: which thing, and when. */
export type EarlierClick = { id: string; at: number } | null;

/** True when this click finishes a double-click on the same thing. */
export function isSecondClick(
  earlier: EarlierClick,
  id: string,
  now: number,
): boolean {
  return (
    earlier !== null &&
    earlier.id === id &&
    now - earlier.at <= DOUBLE_CLICK_MS
  );
}
