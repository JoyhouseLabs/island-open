/**
 * Wild birds: the two birds that live on the island until the owner catches
 * them with a ball. The server decides every catch and keeps the record; the
 * same shapes and rules are used by the client when nobody is signed in.
 */
import { z } from "zod";

/** Bird ids used in play. `fighter` is the 格斗闪电鸟; it is shorter than its species id so wire actions stay small. */
export const wildBirdIds = ["zapdos", "fighter"] as const;
export type WildBird = (typeof wildBirdIds)[number];

/** The built-in species that stands for each wild bird once it has joined the island. */
export const wildBirdSpecies: Record<WildBird, "zapdos" | "zapfist"> = {
  zapdos: "zapdos",
  fighter: "zapfist",
};

export const BIRD_RULES = {
  startBalls: 3,
  maxBalls: 5,
  /** Chance that one thrown ball catches the bird. */
  chance: { zapdos: 0.1, fighter: 0.4 },
  /** Zapdos's chance while the island has a thunderstorm. */
  stormChance: 1 / 3,
  /** A bird is caught for certain on the throw after this many escapes in a row. */
  pity: { zapdos: 6, fighter: 5 },
  /** How long an escaped bird rests before another ball may be thrown at it. */
  restMs: { zapdos: 12_000, fighter: 7_000 },
} as const;

export const wildBirdSchema = z.enum(wildBirdIds);

const birdCount = z.number().int().min(0);
const birdCounts = z.object({ zapdos: birdCount, fighter: birdCount }).strict();

export const birdPlaySchema = z
  .object({
    version: z.literal(1),
    revision: birdCount,
    balls: z.number().int().min(0).max(BIRD_RULES.maxBalls),
    caught: z.object({ zapdos: z.boolean(), fighter: z.boolean() }).strict(),
    throws: birdCounts,
    /** Escapes in a row, per bird; reset by a catch. */
    escapedInRow: birdCounts,
    /** Server time (ms) until which an escaped bird rests and cannot be thrown at. */
    restUntil: birdCount,
    /** Beijing calendar day (YYYY-MM-DD) on which the last free ball was taken. */
    giftDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    history: z
      .array(z.object({ at: birdCount, bird: wildBirdSchema, caught: z.boolean() }).strict())
      .max(20),
  })
  .strict();

export const birdActionSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("gift") }).strict(),
  z.object({ op: z.literal("throw"), bird: wildBirdSchema }).strict(),
]);

export const birdRequestSchema = z
  .object({
    actionId: z.string().uuid(),
    expectedRevision: birdCount,
    action: birdActionSchema,
  })
  .strict();

/** What the server decided for one throw; stored so a catch can be checked afterwards. */
export const birdOutcomeSchema = z
  .object({
    bird: wildBirdSchema,
    caught: z.boolean(),
    /** The luck value the server rolled, 0 to just under 1. */
    roll: z.number().min(0).max(1),
    chance: z.number().min(0).max(1),
    guaranteed: z.boolean(),
  })
  .strict();

export const birdResponseSchema = z
  .object({
    state: birdPlaySchema,
    serverTime: z.number(),
    message: z.string(),
    replayed: z.boolean().optional(),
    outcome: birdOutcomeSchema.optional(),
    /** Today's free ball has not been taken yet. */
    giftReady: z.boolean(),
  })
  .strict();

export type BirdPlay = z.infer<typeof birdPlaySchema>;
export type BirdAction = z.infer<typeof birdActionSchema>;
export type BirdRequest = z.infer<typeof birdRequestSchema>;
export type BirdOutcome = z.infer<typeof birdOutcomeSchema>;
export type BirdResponse = z.infer<typeof birdResponseSchema>;
