import { describe, expect, it } from "vitest";
import {
  BIRD_RULES,
  birdActionSchema,
  birdPlaySchema,
  birdRequestSchema,
  birdResponseSchema,
  wildBirdIds,
  wildBirdSpecies,
} from "./birds.js";
import { SPECIES, speciesProfiles } from "./species.js";

const actionId = "0f1e2d3c-4b5a-4968-8777-66554433aabb";
const play = {
  version: 1,
  revision: 0,
  balls: 3,
  caught: { zapdos: false, fighter: false },
  throws: { zapdos: 0, fighter: 0 },
  escapedInRow: { zapdos: 0, fighter: 0 },
  restUntil: 0,
  giftDay: null,
  history: [],
};

describe("wild birds", () => {
  it("each stands for a registered companion species with its own voice", () => {
    expect(wildBirdIds).toEqual(["zapdos", "fighter"]);
    for (const bird of wildBirdIds) {
      const species = wildBirdSpecies[bird];
      expect(SPECIES).toContain(species);
      const profile = speciesProfiles[species];
      expect(profile.ecology.naturalBirth).toBe(false);
      expect(profile.ecology.encounters).toBe(false);
      expect(profile.unlockId).toBeUndefined();
      expect(profile.voice).toBe(`voice-${species}`);
      expect(profile.voiceBeats?.length).toBeGreaterThan(0);
    }
  });

  it("keeps every chance and limit inside sensible bounds", () => {
    expect(BIRD_RULES.startBalls).toBeLessThan(BIRD_RULES.maxBalls);
    for (const bird of wildBirdIds) {
      expect(BIRD_RULES.chance[bird]).toBeGreaterThan(0);
      expect(BIRD_RULES.chance[bird]).toBeLessThan(1);
      expect(BIRD_RULES.stormChance).toBeGreaterThan(BIRD_RULES.chance.zapdos);
      expect(BIRD_RULES.stormChance).toBeLessThan(1);
      expect(BIRD_RULES.pity[bird]).toBeGreaterThan(1);
      expect(BIRD_RULES.restMs[bird]).toBeGreaterThan(0);
    }
  });

  it("accepts exactly the two actions", () => {
    expect(birdActionSchema.safeParse({ op: "gift" }).success).toBe(true);
    expect(birdActionSchema.safeParse({ op: "throw", bird: "fighter" }).success).toBe(true);
    for (const bad of [
      { op: "throw", bird: "pikachu" },
      { op: "throw" },
      { op: "gift", bird: "zapdos" },
      { op: "release", bird: "zapdos" },
    ])
      expect(birdActionSchema.safeParse(bad).success).toBe(false);
  });

  it("a request names its action, the record it was built against, and nothing else", () => {
    const request = { actionId, expectedRevision: 4, action: { op: "throw", bird: "zapdos" } };
    expect(birdRequestSchema.safeParse(request).success).toBe(true);
    for (const bad of [
      { ...request, extra: 1 },
      { actionId, action: request.action },
      { actionId, expectedRevision: -1, action: request.action },
      { actionId: "bird-1", expectedRevision: 4, action: request.action },
    ])
      expect(birdRequestSchema.safeParse(bad).success).toBe(false);
  });

  it("a stored record is complete and never over the ball cap", () => {
    expect(birdPlaySchema.safeParse(play).success).toBe(true);
    expect(birdPlaySchema.safeParse({ ...play, balls: BIRD_RULES.maxBalls }).success).toBe(true);
    for (const bad of [
      { ...play, balls: BIRD_RULES.maxBalls + 1 },
      { ...play, balls: -1 },
      { ...play, version: 2 },
      { ...play, giftDay: "yesterday" },
      { ...play, stars: 99 },
      { ...play, caught: { zapdos: false } },
      { ...play, history: Array.from({ length: 21 }, () => ({ at: 1, bird: "fighter", caught: false })) },
    ])
      expect(birdPlaySchema.safeParse(bad).success).toBe(false);
  });

  it("a reply always says whether today's free ball is waiting", () => {
    const reply = { state: play, serverTime: 1, message: "领到了。", giftReady: false };
    expect(birdResponseSchema.safeParse(reply).success).toBe(true);
    expect(
      birdResponseSchema.safeParse({
        ...reply,
        replayed: true,
        outcome: { bird: "zapdos", caught: true, roll: 0.05, chance: 0.1, guaranteed: false },
      }).success,
    ).toBe(true);
    expect(birdResponseSchema.safeParse({ state: play, serverTime: 1, message: "领到了。" }).success).toBe(false);
  });
});
