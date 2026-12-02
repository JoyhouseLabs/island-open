/**
 * Catching the island's animals with balls. Every named resident of the main
 * island can be caught: the two wild birds — which are not residents until
 * they have been — and all the others. The server decides every catch and
 * keeps the record; the same shapes and rules are used by the client when
 * nobody is signed in.
 *
 * The names say "bird" because this began with the two birds. Routes, tables
 * and the switch kept those names when the rest of the island joined.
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
  /** How many animals may be caught at one time. */
  party: 5,
  /** Chance that one thrown ball catches: each wild bird, and every other resident. */
  chance: { zapdos: 0.1, fighter: 0.4, resident: 0.6 },
  /** Zapdos's chance while the island has a thunderstorm. */
  stormChance: 1 / 3,
  /** An animal is caught for certain on the throw after this many escapes in a row. */
  pity: { zapdos: 6, fighter: 5, resident: 3 },
  /** How long an escaped animal rests before another ball may be thrown at it. */
  restMs: { zapdos: 12_000, fighter: 7_000, resident: 5_000 },
} as const;

export const wildBirdSchema = z.enum(wildBirdIds);

/** The id of anything a ball can catch: short, lowercase, safe as a JSON key. Who an id stands for is the residents table (world-core). */
export const catchIdSchema = z.string().regex(/^[a-z0-9-]{1,24}$/);
export type CatchId = z.infer<typeof catchIdSchema>;

const count = z.number().int().min(0);
const counts = z.record(catchIdSchema, count);
const birdCount = z.number().int().min(0);
const birdCounts = z.object({ zapdos: birdCount, fighter: birdCount }).strict();

/** The record as written now. */
export const birdPlaySchema = z
  .object({
    version: z.literal(2),
    revision: count,
    balls: z.number().int().min(0).max(BIRD_RULES.maxBalls),
    /** Caught, in the order they were caught: where each walks behind the player. */
    caught: z
      .array(catchIdSchema)
      .max(BIRD_RULES.party)
      .refine((ids) => new Set(ids).size === ids.length, "an animal is caught at most once"),
    throws: counts,
    /** Escapes in a row, by animal; reset by a catch. */
    escapedInRow: counts,
    /** Server time (ms) until which an escaped animal rests and cannot be thrown at, by animal. */
    restUntil: counts,
    /** Beijing calendar day (YYYY-MM-DD) on which the last free ball was taken. */
    giftDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    history: z
      .array(z.object({ at: count, target: catchIdSchema, caught: z.boolean() }).strict())
      .max(20),
  })
  .strict();

/** A record written while only the two birds could be caught. Kept so that it can still be read and upgraded (see `upgradeBirdPlay`). */
export const birdPlayV1Schema = z
  .object({
    version: z.literal(1),
    revision: birdCount,
    balls: z.number().int().min(0).max(BIRD_RULES.maxBalls),
    caught: z.object({ zapdos: z.boolean(), fighter: z.boolean() }).strict(),
    throws: birdCounts,
    escapedInRow: birdCounts,
    restUntil: birdCount,
    giftDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    history: z
      .array(z.object({ at: birdCount, bird: wildBirdSchema, caught: z.boolean() }).strict())
      .max(20),
  })
  .strict();

/** Anything a stored record may be. */
export const anyBirdPlaySchema = z.union([birdPlaySchema, birdPlayV1Schema]);

export const birdActionSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("gift") }).strict(),
  z.object({ op: z.literal("throw"), target: catchIdSchema }).strict(),
  /** Lets a caught animal go: it goes back to living where it did. */
  z.object({ op: z.literal("release"), target: catchIdSchema }).strict(),
]);

export const birdRequestSchema = z
  .object({
    actionId: z.string().uuid(),
    expectedRevision: count,
    action: birdActionSchema,
  })
  .strict();

/** What the server decided for one throw; stored so a catch can be checked afterwards. */
export const birdOutcomeSchema = z
  .object({
    target: catchIdSchema,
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
export type BirdPlayV1 = z.infer<typeof birdPlayV1Schema>;
export type BirdAction = z.infer<typeof birdActionSchema>;
export type BirdRequest = z.infer<typeof birdRequestSchema>;
export type BirdOutcome = z.infer<typeof birdOutcomeSchema>;
export type BirdResponse = z.infer<typeof birdResponseSchema>;
