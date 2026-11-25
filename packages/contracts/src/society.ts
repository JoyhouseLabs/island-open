import { z } from "zod";

/**
 * The animal society: every now and then a few named residents walk to a
 * meeting spot and discuss one topic. The server picks the topic, the cast and
 * the spot, writes the lines (model or curated) and stores the exchange with a
 * start time. Every browser then plays the same timeline from the shared
 * clock, so the owner and visitors watch one discussion.
 */

/** Only the main island has a society for now. */
export const societyScene = "island" as const;

/** Named residents who take part, by scene: the ones every visitor can see
 *  (no growth unlock, no summit post). */
export const societyCast: Record<string, readonly string[]> = {
  island: ["团团", "高高", "水伊布", "方方", "仙子伊布"],
};

/** Meeting spots on open ground; the server picks the one nearest the cast.
 *  `view` is where a player is taken when they ask to see the discussion. */
export const societySpots = [
  { id: "well", name: "水井边的空地", x: -23.5, z: 30.5, view: { x: -21, z: 36.5 } },
  { id: "picnic", name: "野餐垫旁", x: 18, z: 72, view: { x: 18, z: 78 } },
  { id: "gardenGate", name: "花园门口", x: -26, z: 68.5, view: { x: -21, z: 72 } },
] as const;
export type SocietySpot = (typeof societySpots)[number];
export type SocietySpotId = SocietySpot["id"];

export const societyTurnSchema = z
  .object({
    speaker: z.string().trim().min(1).max(24),
    text: z.string().trim().min(4).max(40),
  })
  .strict();
export type SocietyTurn = z.infer<typeof societyTurnSchema>;

/** Everything a discussion must satisfy, whoever wrote the lines. */
export function societyTurnIssues(
  turns: SocietyTurn[],
  participants: string[],
): string[] {
  const issues: string[] = [];
  if (turns.length < 4 || turns.length > 6) issues.push("turn_count");
  if (participants.length < 2 || participants.length > 3)
    issues.push("cast_size");
  if (new Set(participants).size !== participants.length)
    issues.push("cast_repeat");
  if (turns.some((t) => !participants.includes(t.speaker)))
    issues.push("unknown_speaker");
  if (turns.some((t, i) => i && t.speaker === turns[i - 1]!.speaker))
    issues.push("consecutive_speaker");
  if (participants.some((p) => !turns.some((t) => t.speaker === p)))
    issues.push("silent_member");
  // Spoken lines only: no line breaks, brackets, links or symbol-only chatter.
  if (
    turns.some(
      (t) =>
        /[\n\r\t<>{}[\]"'`\\]/.test(t.text) ||
        /https?|www\.|:\/\/|@[a-z]/i.test(t.text) ||
        !/[\u4e00-\u9fff]/.test(t.text),
    )
  )
    issues.push("not_spoken_text");
  return issues;
}

const spotIds = societySpots.map((s) => s.id) as [
  SocietySpotId,
  ...SocietySpotId[],
];
export const societyDiscussionSchema = z
  .object({
    id: z.string().uuid(),
    scene: z.literal(societyScene),
    topic: z.string().trim().min(2).max(40),
    spot: z.enum(spotIds),
    participants: z.array(z.string().trim().min(1).max(24)).min(2).max(3),
    turns: z.array(societyTurnSchema).max(6),
    source: z.enum(["model", "curated"]),
    startAt: z.iso.datetime(),
    endAt: z.iso.datetime(),
  })
  .strict()
  .superRefine((d, ctx) => {
    for (const issue of societyTurnIssues(d.turns, d.participants))
      ctx.addIssue({ code: "custom", message: issue, path: ["turns"] });
    if (Date.parse(d.endAt) <= Date.parse(d.startAt))
      ctx.addIssue({ code: "custom", message: "time_order", path: ["endAt"] });
  });
export type SocietyDiscussion = z.infer<typeof societyDiscussionSchema>;

export const societyPauseSchema = z
  .object({ paused: z.boolean() })
  .strict();
export type SocietyPause = z.infer<typeof societyPauseSchema>;

export const societyStateSchema = z
  .object({
    /** Playing now, or still gathering before its first line. */
    current: societyDiscussionSchema.nullable(),
    /** Earlier discussions, newest first. */
    recent: z.array(societyDiscussionSchema).max(8),
    /** The island is writing its next discussion; ask again shortly. */
    pending: z.boolean(),
    /** When the next discussion may begin, when nothing is playing. */
    nextAt: z.iso.datetime().nullable(),
    /** The owner switched discussions off: nothing plays or begins. */
    paused: z.boolean(),
    /** Whether this viewer may pause or resume — the owner only. */
    canPause: z.boolean(),
    /** Server clock, so every browser plays the same line at the same moment. */
    now: z.iso.datetime(),
  })
  .strict();
export type SocietyState = z.infer<typeof societyStateSchema>;

/** Walking time before the first line: the longest walk to a meeting spot
 *  takes about 25 seconds at a hurry, and the owner's page hears about a new
 *  discussion a moment after it is written. The pause between lines follows. */
export const SOCIETY_LEAD_MS = 30_000;
export const SOCIETY_TURN_GAP_MS = 400;

/** How long one line stays on screen: long enough to read at a child's pace. */
export function societyTurnMs(text: string) {
  return Math.min(6500, Math.max(3000, 2200 + text.length * 130));
}

export type SocietyLine = SocietyTurn & { from: number; to: number };

/** When each line is spoken, in epoch milliseconds. */
export function societyTimeline(
  discussion: Pick<SocietyDiscussion, "startAt" | "turns">,
): SocietyLine[] {
  let at = Date.parse(discussion.startAt);
  return discussion.turns.map((turn) => {
    const from = at,
      to = from + societyTurnMs(turn.text);
    at = to + SOCIETY_TURN_GAP_MS;
    return { speaker: turn.speaker, text: turn.text, from, to };
  });
}

/** The line being spoken at one moment, or null in the pauses around it. */
export function societyLineAt(
  discussion: Pick<SocietyDiscussion, "startAt" | "turns">,
  time: number,
): SocietyLine | null {
  return (
    societyTimeline(discussion).find((l) => l.from <= time && time < l.to) ??
    null
  );
}

/** Where one participant stands: on a small circle around the spot, facing in. */
export function societySlot(spotId: SocietySpotId, index: number, count: number) {
  const spot = societySpots.find((s) => s.id === spotId)!;
  const angle = (index / count) * Math.PI * 2 + (count === 2 ? 0 : Math.PI / 2);
  return { x: spot.x + Math.cos(angle) * 2.4, z: spot.z + Math.sin(angle) * 2.4 };
}
