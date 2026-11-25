import { describe, expect, it } from "vitest";
import {
  SOCIETY_LEAD_MS,
  SOCIETY_TURN_GAP_MS,
  societyDiscussionSchema,
  societyLineAt,
  societyPauseSchema,
  societySlot,
  societySpots,
  societyStateSchema,
  societyTimeline,
  societyTurnIssues,
  societyTurnMs,
} from "./society.js";

const startAt = "2026-11-25T08:00:00.000Z";
const line = (speaker: string, text = "我们一起去看看吧。") => ({
  speaker,
  text,
});
const discussion = (extra: Record<string, unknown> = {}) => ({
  id: "0f1e2d3c-4b5a-4968-8777-66554433aabb",
  scene: "island",
  topic: "下雨天最想做什么？",
  spot: "well",
  participants: ["团团", "高高"],
  turns: [
    line("团团"),
    line("高高"),
    line("团团", "我想听雨点打在竹叶上。"),
    line("高高", "我会数远处的闪电。"),
  ],
  source: "model",
  startAt,
  endAt: "2026-11-25T08:00:40.000Z",
  ...extra,
});

describe("society discussion rules", () => {
  it("accepts a well-formed exchange", () => {
    expect(societyDiscussionSchema.safeParse(discussion()).success).toBe(true);
    expect(
      societyDiscussionSchema.safeParse(
        discussion({ source: "curated", spot: "picnic" }),
      ).success,
    ).toBe(true);
  });

  it("rejects an exchange that breaks a rule", () => {
    const broken: Array<[string, Record<string, unknown>]> = [
      ["three lines are too few", { turns: [line("团团"), line("高高"), line("团团")] }],
      [
        "seven lines are too many",
        {
          turns: Array.from({ length: 7 }, (_, i) =>
            line(i % 2 ? "高高" : "团团"),
          ),
        },
      ],
      [
        "a speaker outside the cast",
        { turns: [line("团团"), line("高高"), line("方方"), line("高高")] },
      ],
      [
        "the same speaker twice in a row",
        { turns: [line("团团"), line("团团"), line("高高"), line("团团")] },
      ],
      [
        "a silent member",
        {
          participants: ["团团", "高高", "水伊布"],
          turns: [line("团团"), line("高高"), line("团团"), line("高高")],
        },
      ],
      ["a link", { turns: [line("团团", "去看看 www.example.com 吧。"), line("高高"), line("团团"), line("高高")] }],
      [
        "no spoken Chinese",
        {
          turns: [line("团团", "hahaha lol !!!"), line("高高"), line("团团"), line("高高")],
        },
      ],
      [
        "a line break",
        {
          turns: [line("团团", "我们一起去\n看看吧。"), line("高高"), line("团团"), line("高高")],
        },
      ],
      ["a line far too long", { turns: [line("团团", "很".repeat(41)), line("高高"), line("团团"), line("高高")] }],
      ["one member", { participants: ["团团"], turns: [line("团团")] }],
      ["an end before the start", { endAt: startAt }],
      ["another scene", { scene: "forest" }],
      ["an unknown spot", { spot: "summit" }],
      ["a field that is not part of it", { reward: 100 }],
    ];
    for (const [name, extra] of broken)
      expect(
        societyDiscussionSchema.safeParse(discussion(extra)).success,
        name,
      ).toBe(false);
  });

  it("names each issue", () => {
    expect(
      societyTurnIssues(
        [line("团团"), line("高高"), line("方方"), line("团团")],
        ["团团", "高高"],
      ),
    ).toEqual(["unknown_speaker"]);
    expect(
      societyTurnIssues(
        [line("团团"), line("团团"), line("高高"), line("团团")],
        ["团团", "高高"],
      ),
    ).toEqual(["consecutive_speaker"]);
    expect(
      societyTurnIssues(
        [line("团团"), line("团团"), line("团团"), line("团团")],
        ["团团", "高高"],
      ),
    ).toEqual(["consecutive_speaker", "silent_member"]);
    expect(societyTurnIssues([line("团团")], ["团团"])).toEqual([
      "turn_count",
      "cast_size",
    ]);
    expect(
      societyTurnIssues(
        [line("团团"), line("高高"), line("团团"), line("高高")],
        ["团团", "团团"],
      ),
    ).toEqual(["cast_repeat", "unknown_speaker"]);
  });

  it("plays one line at a time from the start time", () => {
    const d = discussion(),
      timeline = societyTimeline(d),
      start = Date.parse(startAt);
    expect(timeline[0]!.from).toBe(start);
    for (const [i, l] of timeline.entries()) {
      expect(l.to - l.from).toBe(societyTurnMs(l.text));
      if (i) expect(l.from - timeline[i - 1]!.to).toBe(SOCIETY_TURN_GAP_MS);
    }
    expect(societyLineAt(d, start - 1)).toBeNull();
    expect(societyLineAt(d, start)?.speaker).toBe("团团");
    expect(societyLineAt(d, timeline[1]!.from)?.speaker).toBe("高高");
    expect(societyLineAt(d, timeline.at(-1)!.to)).toBeNull();
    expect(Date.parse(d.endAt)).toBeGreaterThan(timeline.at(-1)!.to);
    // A longer line stays longer, within bounds.
    expect(societyTurnMs("很".repeat(40))).toBeGreaterThan(societyTurnMs("好呀"));
    expect(societyTurnMs("很".repeat(80))).toBe(6500);
  });

  it("reads a server state", () => {
    const now = "2026-11-25T07:59:30.000Z",
      on = { paused: false, canPause: true },
      off = { paused: false, canPause: false };
    expect(
      societyStateSchema.safeParse({
        current: discussion(),
        recent: [],
        pending: false,
        nextAt: null,
        now,
        ...on,
      }).success,
    ).toBe(true);
    expect(
      societyStateSchema.safeParse({
        current: null,
        recent: [discussion()],
        pending: true,
        nextAt: null,
        now,
        ...off,
      }).success,
    ).toBe(true);
    // Paused by the owner: nothing is on, whoever is looking.
    expect(
      societyStateSchema.safeParse({
        current: null,
        recent: [],
        pending: false,
        nextAt: null,
        now,
        paused: true,
        canPause: off.canPause,
      }).success,
    ).toBe(true);
    expect(
      societyStateSchema.safeParse({
        current: null,
        recent: [],
        pending: false,
        nextAt: "yesterday",
        now,
        ...on,
      }).success,
    ).toBe(false);
    // Whether it is paused is not left to guess.
    expect(
      societyStateSchema.safeParse({
        current: null,
        recent: [],
        pending: false,
        nextAt: null,
        now,
      }).success,
    ).toBe(false);
  });

  it("takes the switch as one plain boolean", () => {
    expect(societyPauseSchema.safeParse({ paused: true }).success).toBe(true);
    expect(societyPauseSchema.safeParse({ paused: false }).success).toBe(true);
    for (const bad of [{ paused: "yes" }, { paused: 1 }, {}, { paused: true, extra: 1 }])
      expect(societyPauseSchema.safeParse(bad).success).toBe(false);
  });

  it("gives every member their own place around the spot", () => {
    for (const spot of societySpots) {
      for (const count of [2, 3]) {
        const slots = Array.from({ length: count }, (_, i) =>
          societySlot(spot.id, i, count),
        );
        expect(new Set(slots.map((s) => `${s.x},${s.z}`)).size).toBe(count);
        for (const s of slots)
          expect(Math.hypot(s.x - spot.x, s.z - spot.z)).toBeCloseTo(2.4, 5);
      }
    }
    expect(SOCIETY_LEAD_MS).toBeGreaterThanOrEqual(15_000);
  });
});
