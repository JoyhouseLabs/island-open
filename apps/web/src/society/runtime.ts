import {
  societySlot,
  societySpots,
  societyTimeline,
  type SocietyDiscussion,
  type SocietyLine,
  type SocietyState,
} from "@island/contracts";

type Member = {
  speaker: string;
  /** Where this one stands, and the middle of the circle they face. */
  x: number;
  z: number;
  cx: number;
  cz: number;
};

type Active = {
  discussion: SocietyDiscussion;
  timeline: SocietyLine[];
  members: Map<string, Member>;
  /** Members already on their way: they see the discussion through. */
  joined: Set<string>;
};

/** A member who has not set out this long after the first line stays put.
 *  A page that opens, or a scene that finishes loading, in the middle of a
 *  discussion would otherwise send its animals on a walk that ends before
 *  they arrive. */
const JOIN_UNTIL_MS = 8_000;

/** What the animal loop and the bubble overlay read every frame. Plain
 *  module state on purpose: no React, no re-render per frame. */
export const society = {
  /** Server clock minus this device's clock, so every browser plays the same
   *  line at the same moment. */
  offset: 0,
  /** The discussion being gathered for, or played, right now. */
  active: null as Active | null,
  /** Relayed host animals on a visitor's screen, by agent id. */
  remote: new Map<string, { x: number; z: number; kind: string }>(),
};

export const societyNow = () => Date.now() + society.offset;
/** Built-in residents register as `${scene}-${name}`. */
export const societyAgentId = (speaker: string) => `island-${speaker}`;

/** Adopts the server's timeline for one island; an ended or absent
 *  discussion puts every animal back to its own business. */
export function setSocietyState(state: SocietyState) {
  society.offset = Date.parse(state.now) - Date.now();
  const current = state.current;
  // Paused by the owner, over, or absent: every animal is its own again.
  if (state.paused || !current || societyNow() >= Date.parse(current.endAt)) {
    society.active = null;
    return;
  }
  // The same discussion keeps its place: animals carry on where they are.
  if (society.active?.discussion.id === current.id) return;
  const members = new Map<string, Member>();
  const center = societySpots.find((s) => s.id === current.spot)!;
  current.participants.forEach((speaker, index) => {
    const at = societySlot(current.spot, index, current.participants.length);
    members.set(societyAgentId(speaker), {
      speaker,
      x: at.x,
      z: at.z,
      cx: center.x,
      cz: center.z,
    });
  });
  society.active = {
    discussion: current,
    timeline: societyTimeline(current),
    members,
    joined: new Set(),
  };
}

export function clearSociety() {
  society.active = null;
}

function lineAt(now: number) {
  const active = society.active;
  return active
    ? (active.timeline.find((l) => l.from <= now && now < l.to) ?? null)
    : null;
}

/** The line being spoken right now, with the live agent who says it. */
export function societyLineNow(): (SocietyLine & { agentId: string }) | null {
  const line = lineAt(societyNow());
  return line ? { ...line, agentId: societyAgentId(line.speaker) } : null;
}

/** Where one animal should be while its discussion is on, or null when the
 *  animal is free. Also clears a discussion the moment it ends. */
export function societySlotFor(agentId: string) {
  const active = society.active;
  if (!active) return null;
  const now = societyNow();
  if (now >= Date.parse(active.discussion.endAt)) {
    society.active = null;
    return null;
  }
  const member = active.members.get(agentId);
  if (!member) return null;
  if (!active.joined.has(agentId)) {
    if (now > Date.parse(active.discussion.startAt) + JOIN_UNTIL_MS) return null;
    active.joined.add(agentId);
  }
  const line = lineAt(now);
  return {
    id: active.discussion.id,
    x: member.x,
    z: member.z,
    cx: member.cx,
    cz: member.cz,
    speaking: line?.speaker === member.speaker,
  };
}
