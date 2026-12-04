import { describe, expect, it } from "vitest";
import { DOUBLE_CLICK_MS, isSecondClick } from "./doubleClick";
describe("double-clicking a forage thing", () => {
  it("is a single click when nothing was clicked before", () => {
    expect(isSecondClick(null, "petal-3", 5000)).toBe(false);
  });
  it("is a double-click when the same thing is clicked again within the window, edge included", () => {
    const earlier = { id: "petal-3", at: 5000 };
    expect(isSecondClick(earlier, "petal-3", 5000 + DOUBLE_CLICK_MS)).toBe(true);
    expect(isSecondClick(earlier, "petal-3", 5250)).toBe(true);
  });
  it("is two single clicks once the window has passed", () => {
    expect(isSecondClick({ id: "petal-3", at: 5000 }, "petal-3", 5001 + DOUBLE_CLICK_MS)).toBe(false);
  });
  it("is two single clicks when the second click lands on another thing", () => {
    expect(isSecondClick({ id: "petal-3", at: 5000 }, "petal-4", 5100)).toBe(false);
  });
});
