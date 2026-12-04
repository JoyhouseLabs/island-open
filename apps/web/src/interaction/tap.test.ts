import { describe, expect, it } from "vitest";
import { DRAG_THRESHOLD, isDrag } from "./tap";

describe("telling a click from a drag", () => {
  it("is a click up to the threshold and a drag past it", () => {
    expect(isDrag({ delta: 0 })).toBe(false);
    expect(isDrag({ delta: DRAG_THRESHOLD })).toBe(false);
    expect(isDrag({ delta: DRAG_THRESHOLD + 0.01 })).toBe(true);
  });
});
