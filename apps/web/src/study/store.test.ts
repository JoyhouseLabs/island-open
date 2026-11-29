import { describe, expect, it } from "vitest";
import { STUDY_RULES } from "@island/contracts";
import { patAsks, studyMayAsk, type StudyGate } from "./store";

const open: StudyGate = { enabled: true, owner: true, quiet: true };
/** A random source that can be made to give any value. */
const giving = (value: number) => () => value;

describe("whether a pat may bring a question at all", () => {
  it("needs the feature on, an owner, and nothing else in the foreground", () => {
    expect(studyMayAsk(open)).toBe(true);
    for (const off of [
      { enabled: false },
      { owner: false },
      { quiet: false },
      { enabled: false, owner: false, quiet: false },
    ])
      expect(studyMayAsk({ ...open, ...off })).toBe(false);
  });
});

describe("whether this pat is the one that asks", () => {
  it("asks on a low roll and not on a high one", () => {
    expect(patAsks(open, null, giving(0))).toBe(true);
    expect(patAsks(open, null, giving(0.19))).toBe(true);
    expect(patAsks(open, null, giving(0.2))).toBe(false);
    expect(patAsks(open, null, giving(0.999))).toBe(false);
  });
  it("never asks when it may not, whatever the roll", () => {
    for (const gate of [
      { ...open, enabled: false },
      { ...open, owner: false },
      { ...open, quiet: false },
    ])
      for (const roll of [0, 0.1, 0.5, 0.9])
        expect(patAsks(gate, null, giving(roll))).toBe(false);
  });
  it("does not ask again from the same animal inside the cooldown", () => {
    const cooldown = STUDY_RULES.cooldownMs;
    expect(patAsks(open, 0, giving(0))).toBe(false);
    expect(patAsks(open, cooldown - 1, giving(0))).toBe(false);
    // Just past it, it may.
    expect(patAsks(open, cooldown, giving(0))).toBe(true);
    expect(patAsks(open, cooldown * 10, giving(0.1))).toBe(true);
    // A different animal is not held by this one's last question.
    expect(patAsks(open, null, giving(0))).toBe(true);
  });
  it("asks about one pat in five over many pats", () => {
    // A deterministic source spread evenly over [0, 1).
    let n = 0;
    const even = () => ((n = (n * 16807 + 11) % 2147483647) % 1_000_000) / 1_000_000;
    let asked = 0;
    const pats = 100_000;
    for (let i = 0; i < pats; i++) if (patAsks(open, null, even)) asked++;
    const share = asked / pats;
    expect(share).toBeGreaterThan(0.18);
    expect(share).toBeLessThan(0.22);
    expect(share).toBeCloseTo(STUDY_RULES.chance, 2);
  });
});
