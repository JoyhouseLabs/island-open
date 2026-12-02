import { describe, expect, it } from "vitest";
import {
  anyBirdPlaySchema,
  BIRD_RULES,
  birdActionSchema,
  birdPlaySchema,
  birdPlayV1Schema,
  birdRequestSchema,
  birdResponseSchema,
  wildBirdIds,
  wildBirdSpecies,
} from "./birds.js";
import { SPECIES, speciesProfiles } from "./species.js";

const actionId = "0f1e2d3c-4b5a-4968-8777-66554433aabb";
const play = {
  version: 2,
  revision: 0,
  balls: 3,
  caught: [],
  throws: {},
  escapedInRow: {},
  restUntil: {},
  giftDay: null,
  history: [],
};
/** A record written while only the two birds could be caught. */
const old = {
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

describe("catching the island's animals", () => {
  it("each wild bird stands for a registered companion species with its own voice", () => {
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
    expect(BIRD_RULES.party).toBeGreaterThanOrEqual(2);
    expect(BIRD_RULES.party).toBeLessThanOrEqual(8);
    for (const bird of wildBirdIds) {
      expect(BIRD_RULES.chance[bird]).toBeGreaterThan(0);
      expect(BIRD_RULES.chance[bird]).toBeLessThan(1);
      expect(BIRD_RULES.stormChance).toBeGreaterThan(BIRD_RULES.chance.zapdos);
      expect(BIRD_RULES.stormChance).toBeLessThan(1);
      expect(BIRD_RULES.pity[bird]).toBeGreaterThan(1);
      expect(BIRD_RULES.restMs[bird]).toBeGreaterThan(0);
    }
    // A resident is easier than either bird, and sooner forgiven.
    expect(BIRD_RULES.chance.resident).toBeGreaterThan(BIRD_RULES.chance.fighter);
    expect(BIRD_RULES.pity.resident).toBeLessThan(BIRD_RULES.pity.fighter);
    expect(BIRD_RULES.restMs.resident).toBeLessThanOrEqual(BIRD_RULES.restMs.fighter);
  });

  it("accepts a gift, a throw and a release at any animal, and nothing else", () => {
    expect(birdActionSchema.safeParse({ op: "gift" }).success).toBe(true);
    expect(birdActionSchema.safeParse({ op: "throw", target: "fighter" }).success).toBe(true);
    expect(birdActionSchema.safeParse({ op: "throw", target: "tuantuan" }).success).toBe(true);
    expect(birdActionSchema.safeParse({ op: "release", target: "leafeon" }).success).toBe(true);
    for (const bad of [
      { op: "throw", bird: "fighter" },
      { op: "throw" },
      { op: "throw", target: "皮卡丘" },
      { op: "throw", target: "FIGHTER" },
      { op: "throw", target: "" },
      { op: "throw", target: "a".repeat(25) },
      { op: "gift", target: "zapdos" },
      { op: "trade", target: "zapdos" },
    ])
      expect(birdActionSchema.safeParse(bad).success).toBe(false);
  });

  it("a request names its action, the record it was built against, and nothing else", () => {
    const request = { actionId, expectedRevision: 4, action: { op: "throw", target: "zapdos" } };
    expect(birdRequestSchema.safeParse(request).success).toBe(true);
    for (const bad of [
      { ...request, extra: 1 },
      { actionId, action: request.action },
      { actionId, expectedRevision: -1, action: request.action },
      { actionId, expectedRevision: 1.5, action: request.action },
      { actionId: "bird-1", expectedRevision: 4, action: request.action },
      { actionId, expectedRevision: 4, action: { op: "throw", bird: "zapdos" } },
    ])
      expect(birdRequestSchema.safeParse(bad).success).toBe(false);
  });

  it("a stored record is complete, never over the ball cap and never over the party", () => {
    expect(birdPlaySchema.safeParse(play).success).toBe(true);
    expect(birdPlaySchema.safeParse({ ...play, balls: BIRD_RULES.maxBalls }).success).toBe(true);
    const party = ["tuantuan", "gaogao", "fangfang", "pikachu", "leafeon"];
    expect(party).toHaveLength(BIRD_RULES.party);
    expect(birdPlaySchema.safeParse({ ...play, caught: party }).success).toBe(true);
    expect(
      birdPlaySchema.safeParse({
        ...play,
        caught: ["fighter"],
        throws: { fighter: 2 },
        escapedInRow: { tuantuan: 1 },
        restUntil: { tuantuan: 1_800_000_000_000 },
        history: [{ at: 1, target: "fighter", caught: true }],
      }).success,
    ).toBe(true);
    for (const bad of [
      { ...play, balls: BIRD_RULES.maxBalls + 1 },
      { ...play, balls: -1 },
      { ...play, version: 1 },
      { ...play, version: 3 },
      { ...play, giftDay: "yesterday" },
      { ...play, stars: 99 },
      { ...play, caught: {} },
      { ...play, caught: [...party, "vaporeon"] },
      { ...play, caught: ["tuantuan", "tuantuan"] },
      { ...play, caught: ["皮卡丘"] },
      { ...play, throws: { fighter: -1 } },
      { ...play, throws: { fighter: 1.5 } },
      { ...play, restUntil: 5 },
      { ...play, history: Array.from({ length: 21 }, () => ({ at: 1, target: "fighter", caught: false })) },
      { ...play, history: [{ at: 1, bird: "fighter", caught: false }] },
    ])
      expect(birdPlaySchema.safeParse(bad).success).toBe(false);
  });

  it("a record from before every animal could be caught is still a record", () => {
    expect(birdPlayV1Schema.safeParse(old).success).toBe(true);
    expect(birdPlayV1Schema.safeParse({ ...old, caught: { zapdos: true, fighter: true } }).success).toBe(true);
    expect(birdPlayV1Schema.safeParse(play).success).toBe(false);
    expect(birdPlayV1Schema.safeParse({ ...old, caught: ["zapdos"] }).success).toBe(false);
    // Either version is read; the shape decides which it was.
    expect(anyBirdPlaySchema.safeParse(old).success).toBe(true);
    expect(anyBirdPlaySchema.safeParse(play).success).toBe(true);
    expect(anyBirdPlaySchema.safeParse({ ...old, version: 7 }).success).toBe(false);
    expect(anyBirdPlaySchema.safeParse({ ...play, balls: 99 }).success).toBe(false);
  });

  it("a reply always says whether today's free ball is waiting", () => {
    const reply = { state: play, serverTime: 1, message: "领到了。", giftReady: false };
    expect(birdResponseSchema.safeParse(reply).success).toBe(true);
    for (const outcome of [
      { target: "zapdos", caught: true, roll: 0.05, chance: 0.1, guaranteed: false },
      { target: "tuantuan", caught: false, roll: 0.8, chance: 0.6, guaranteed: false },
    ])
      expect(birdResponseSchema.safeParse({ ...reply, replayed: true, outcome }).success).toBe(true);
    // A reply is always in the current shape, never the old one.
    expect(birdResponseSchema.safeParse({ ...reply, state: old }).success).toBe(false);
    expect(birdResponseSchema.safeParse({ ...reply, outcome: { bird: "zapdos", caught: true, roll: 0.05, chance: 0.1, guaranteed: false } }).success).toBe(false);
    expect(birdResponseSchema.safeParse({ state: play, serverTime: 1, message: "领到了。" }).success).toBe(false);
  });
});
