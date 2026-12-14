/**
 * The growth journal. Every deed in the world — planting, walking, reading,
 * greeting — is one event. A task is one completion condition and the rewards
 * it grants; a reward is what the player is left holding: stars, a badge or
 * an unlock. Pure logic only, so it can be tested and reused anywhere.
 */

export type GrowthEvent = {
  type: string;
  detail?: string;
};

/* --------------------------------- rewards --------------------------------- */

/**
 * A reward is something a player can be granted. It says only what changes in
 * the journal when it is granted, never who may earn it: tasks grant rewards
 * by id. The same reward is granted to an account at most once, so being
 * granted is a fact even after the stars are spent.
 */
export type RewardDef =
  /** Stars added to the balance. They can be spent; being granted cannot be undone. */
  | { id: string; title: string; kind: "stars"; stars: number }
  /** Entered as earned, for the profile to light up. Never spent, never granted twice. */
  | { id: string; title: string; kind: "badge"; story: string; icon: string }
  /** Marks an unlock of the star shop as owned, without spending for it. */
  | { id: string; title: string; kind: "unlock"; unlock: string };
export type RewardKind = RewardDef["kind"];
export type BadgeDef = Extract<RewardDef, { kind: "badge" }>;

/**
 * Every reward the island grants, by id. The stars a task paid before rewards
 * had ids keep that task's id, so a journal's `done` already reads as the
 * record of what was granted, and nobody's stars or completions move.
 * A badge is granted only for finishing one whole thing: a course read to its
 * last step, a bird caught, a work set up on the island, a book read to the
 * end. Counting — questions answered, scenes visited — pays stars and stays a
 * deed in the journal, never a badge.
 */
export const rewards = {
  "first-steps": { id: "first-steps", title: "迈出第一步", kind: "stars", stars: 1 },
  "green-thumb": { id: "green-thumb", title: "绿手指", kind: "stars", stars: 1 },
  "one-tree": { id: "one-tree", title: "一棵树的时间", kind: "stars", stars: 1 },
  "hello-friend": { id: "hello-friend", title: "打招呼", kind: "stars", stars: 1 },
  "three-friends": { id: "three-friends", title: "三个朋友", kind: "stars", stars: 2 },
  "page-of-light": { id: "page-of-light", title: "纸上微光", kind: "stars", stars: 1 },
  "star-sentence": { id: "star-sentence", title: "摘星的句子", kind: "stars", stars: 2 },
  "storm-watcher": { id: "storm-watcher", title: "看雨的人", kind: "stars", stars: 1 },
  "wanderer": { id: "wanderer", title: "小旅人", kind: "stars", stars: 2 },
  "door-walker": { id: "door-walker", title: "过门的人", kind: "stars", stars: 1 },
  "catch-fighter": { id: "catch-fighter", title: "接住一阵风", kind: "stars", stars: 2 },
  "catch-zapdos": { id: "catch-zapdos", title: "雷雨里的约定", kind: "stars", stars: 2 },
  "first-lesson": { id: "first-lesson", title: "和伙伴学一学", kind: "stars", stars: 1 },
  "five-lessons": { id: "five-lessons", title: "越学越有劲", kind: "stars", stars: 2 },
  "fifteen-lessons": { id: "fifteen-lessons", title: "小小博学家", kind: "stars", stars: 2 },
  "qianziwen-50": { id: "qianziwen-50", title: "千字文 · 接对五十句", kind: "stars", stars: 2 },
  "qianziwen-125": { id: "qianziwen-125", title: "千字文 · 接对一百二十五句", kind: "stars", stars: 3 },
  "qianziwen-end": { id: "qianziwen-end", title: "千字文 · 通读", kind: "stars", stars: 5 },
  "first-lamp": { id: "first-lamp", title: "第一盏灯", kind: "stars", stars: 2 },
  "book-friend": { id: "book-friend", title: "书屋常客", kind: "stars", stars: 2 },
  "badge-qianziwen": {
    id: "badge-qianziwen",
    title: "千字文通读",
    kind: "badge",
    story: "把《千字文》从头读到了最后一句。",
    icon: "book",
  },
  "badge-storm": {
    id: "badge-storm",
    title: "雷雨之约",
    kind: "badge",
    story: "在雷雨里收服了闪电鸟。",
    icon: "zap",
  },
  "badge-fighter": {
    id: "badge-fighter",
    title: "格斗之约",
    kind: "badge",
    story: "接住了那阵跑得飞快的红风。",
    icon: "wind",
  },
  "badge-first-lamp": {
    id: "badge-first-lamp",
    title: "第一盏灯",
    kind: "badge",
    story: "亲手做的第一件作品，在主岛亮了起来。",
    icon: "lamp",
  },
  "badge-book": {
    id: "badge-book",
    title: "书屋常客",
    kind: "badge",
    story: "跟着向导，把一本书读到了最后一页。",
    icon: "bookmark",
  },
  "badge-map": {id:"badge-map",title:"探索足迹",kind:"badge",story:"完成了一张学习地图里的全部课程。",icon:"bookmark"},
} as const satisfies Record<string, RewardDef>;

export type RewardId = keyof typeof rewards;

const rewardList: readonly RewardDef[] = Object.values(rewards);

/** Every badge, in the order the profile shows them. */
export const badges: readonly BadgeDef[] = rewardList.filter(
  (reward): reward is BadgeDef => reward.kind === "badge",
);

/* ---------------------------------- tasks ---------------------------------- */

export type TaskGoal =
  /** An event counted this many times. Without a detail, every detail of the event adds up. */
  | { kind: "count"; event: string; count: number; detail?: string }
  /** A course read up to and including this step. */
  | { kind: "course"; course: string; step: number }
  /** One thing that happened, counted as soon as it happens once. */
  | { kind: "flag"; event: string; detail?: string };

/** A task is one way to be granted rewards: one completion condition, then a
 *  fixed list of rewards, each granted at most once whatever else grants it. */
export type TaskDef = {
  id: string;
  title: string;
  story: string;
  goal: TaskGoal;
  rewards: readonly RewardId[];
};

/**
 * Events the server writes to the journal itself when it sees the deed — a
 * creation standing on the island, a book read to its last page — beside the
 * study events. The browser may not report them.
 */
export const serverEvents: readonly string[] = ["creation.placed", "book.finished", "study.pack"];
export const isServerEvent = (type: string) =>
  type.startsWith("study.") || serverEvents.includes(type);

/** Mix exploration and learning freely. In the order a new player meets them,
 *  which is also the order the next small goal is suggested in. */
export const starterTasks: readonly TaskDef[] = [
  { id: "first-steps", title: "迈出第一步", story: "选一个形象，用自己的脚踩上沙滩。", goal: { kind: "count", event: "avatar.walked", count: 1 }, rewards: ["first-steps"] },
  { id: "green-thumb", title: "绿手指", story: "为世界种下三簇花，颜色随你挑。", goal: { kind: "count", event: "flower.planted", count: 3 }, rewards: ["green-thumb"] },
  { id: "one-tree", title: "一棵树的时间", story: "种一棵树，它会长大的。", goal: { kind: "count", event: "tree.planted", count: 1 }, rewards: ["one-tree"] },
  { id: "hello-friend", title: "打招呼", story: "轻轻点一点一位毛茸茸的居民。", goal: { kind: "count", event: "animal.petted", count: 1 }, rewards: ["hello-friend"] },
  { id: "three-friends", title: "三个朋友", story: "和居民们多相处一会儿——撸它们三次。", goal: { kind: "count", event: "animal.petted", count: 3 }, rewards: ["three-friends"] },
  { id: "page-of-light", title: "纸上微光", story: "在书屋翻开《千字文》，读一页。", goal: { kind: "count", event: "book.page_read", count: 1, detail: "qianziwen" }, rewards: ["page-of-light"] },
  { id: "star-sentence", title: "摘星的句子", story: "读到喜欢的句子，写一条笔记留下它。", goal: { kind: "count", event: "note.written", count: 1 }, rewards: ["star-sentence"] },
  { id: "storm-watcher", title: "看雨的人", story: "换一场雷雨，听一听岛的声音。", goal: { kind: "count", event: "weather.changed", count: 1, detail: "thunder" }, rewards: ["storm-watcher"] },
  { id: "wanderer", title: "小旅人", story: "走进三处小天地，每处都有自己的居民和花。", goal: { kind: "count", event: "scene.visited", count: 3 }, rewards: ["wanderer"] },
  { id: "door-walker", title: "过门的人", story: "走着穿过两扇门——出岛，或回家。", goal: { kind: "count", event: "walk.gate_crossed", count: 2 }, rewards: ["door-walker"] },
  { id: "catch-fighter", title: "接住一阵风", story: "在风眠草地用精灵球收服红色的格斗闪电鸟。", goal: { kind: "flag", event: "bird.caught", detail: "fighter" }, rewards: ["catch-fighter", "badge-fighter"] },
  { id: "catch-zapdos", title: "雷雨里的约定", story: "在山顶用精灵球收服闪电鸟；雷雨的时候它更愿意。", goal: { kind: "flag", event: "bird.caught", detail: "zapdos" }, rewards: ["catch-zapdos", "badge-storm"] },
  { id: "first-lesson", title: "和伙伴学一学", story: "答对伙伴随口问的一道小题。", goal: { kind: "count", event: "study.correct", count: 1 }, rewards: ["first-lesson"] },
  { id: "five-lessons", title: "越学越有劲", story: "和伙伴们一起答对五道小题。", goal: { kind: "count", event: "study.correct", count: 5 }, rewards: ["five-lessons"] },
  { id: "fifteen-lessons", title: "小小博学家", story: "答对十五道小题，千字文和算术都难不倒你。", goal: { kind: "count", event: "study.correct", count: 15 }, rewards: ["fifteen-lessons"] },
  { id: "qianziwen-50", title: "千字文 · 接对五十句", story: "跟着伙伴从头读《千字文》，接对五十句。", goal: { kind: "course", course: "qianziwen", step: 50 }, rewards: ["qianziwen-50"] },
  { id: "qianziwen-125", title: "千字文 · 接对一百二十五句", story: "跟着伙伴从头读《千字文》，接对一百二十五句。", goal: { kind: "course", course: "qianziwen", step: 125 }, rewards: ["qianziwen-125"] },
  { id: "qianziwen-end", title: "千字文 · 通读", story: "把《千字文》从头读到最后一句：连着接对二百四十九句。", goal: { kind: "course", course: "qianziwen", step: 249 }, rewards: ["qianziwen-end", "badge-qianziwen"] },
  { id: "first-lamp", title: "第一盏灯", story: "做一件作品，摆到自己的主岛上。", goal: { kind: "flag", event: "creation.placed" }, rewards: ["first-lamp", "badge-first-lamp"] },
  { id:"map-explorer",title:"走完一张学习地图",story:"完成同一张地图里的全部课程。",goal:{kind:"flag",event:"study.pack"},rewards:["badge-map"] },
  { id: "book-friend", title: "书屋常客", story: "跟着向导，把一本书读到最后一页。", goal: { kind: "flag", event: "book.finished" }, rewards: ["book-friend", "badge-book"] },
];

export type GrowthState = {
  stars: number;
  counts: Record<string, number>;
  /** Every reward granted, by id. A task's own stars share its id, so this
   *  is also the record of which tasks are complete. */
  done: Record<string, boolean>;
  /** What happened, newest first. */
  deeds: Deed[];
  owned: Record<string, boolean>;
  /** Forage collected per kind (petal, pinecone…), shown in the backpack. */
  collected: Record<string, number>;
};

export type Deed = {
  text: string;
  at: number;
  /** The rewards this deed granted. Absent on a deed that granted none, and
   *  on one written before deeds carried it. */
  rewards?: string[];
};

/** How many deeds the journal keeps. */
const DEED_LIMIT = 40;

export const emptyGrowth = (): GrowthState => ({
  stars: 0,
  counts: {},
  done: {},
  deeds: [],
  owned: {},
  collected: {},
});

const keyOf = (e: GrowthEvent) => (e.detail ? `${e.type}:${e.detail}` : e.type);
const starsOf = (reward: RewardDef) => (reward.kind === "stars" ? reward.stars : 0);

/**
 * The journal keeps the newest deeds, up to its limit — except that a deed
 * which granted a badge is kept whatever its age: it is the only record of
 * when the badge was earned.
 */
export function trimDeeds(deeds: readonly Deed[]): Deed[] {
  if (deeds.length <= DEED_LIMIT) return [...deeds];
  const withBadge = (deed: Deed) =>
    !!deed.rewards?.some((id) => (rewards as Record<string, RewardDef>)[id]?.kind === "badge");
  const kept = new Set(deeds.filter(withBadge));
  for (const deed of deeds) {
    if (kept.size >= DEED_LIMIT) break;
    kept.add(deed);
  }
  return deeds.filter((deed) => kept.has(deed));
}

export type UnlockDef = {
  id: string;
  name: string;
  note: string;
  cost: number;
};

/** Stars flow back into the world: hats, a new resident, a lantern. */
export const unlocks: UnlockDef[] = [
  {
    id: "hat-starcrown",
    name: "星星冠",
    note: "一顶金色的小星冠，戴在头上亮亮的。",
    cost: 3,
  },
  {
    id: "hat-copter",
    name: "竹蜻蜓",
    note: "头顶的竹蜻蜓，走路时会呼呼地转。",
    cost: 5,
  },
  {
    id: "decor-lantern",
    name: "许愿星灯",
    note: "星光秘境升起一盏会摇的星灯。",
    cost: 6,
  },
  {
    id: "resident-wolf",
    name: "风哨（小狼）",
    note: "一只小狼愿意搬来听风山脚下住。",
    cost: 8,
  },
];

export function buyUnlock(
  state: GrowthState,
  id: string,
  now = Date.now(),
): { state: GrowthState; ok: boolean; error?: string } {
  const def = unlocks.find((u) => u.id === id);
  if (!def) return { state, ok: false, error: "没有这个小物件。" };
  if (state.owned[id]) return { state, ok: false, error: "已经有了。" };
  if (state.stars < def.cost)
    return { state, ok: false, error: `还差 ${def.cost - state.stars}★。` };
  return {
    state: {
      ...state,
      stars: state.stars - def.cost,
      owned: { ...state.owned, [id]: true },
      deeds: trimDeeds([{ text: `用 ${def.cost}★ 换来了「${def.name}」`, at: now }, ...state.deeds]),
    },
    ok: true,
  };
}

/** Picking up a forage item: counted and remembered; the first of each
 *  kind earns a star so the collection page fills with little rewards. */
export function collectItem(
  state: GrowthState,
  kind: string,
  name = kind,
  now = Date.now(),
): { state: GrowthState; first: boolean } {
  const had = state.collected[kind] ?? 0;
  const first = had === 0;
  return {
    first,
    state: {
      ...state,
      collected: { ...state.collected, [kind]: had + 1 },
      stars: first ? state.stars + 1 : state.stars,
      deeds: first
        ? trimDeeds([{ text: `第一次捡到「${name}」`, at: now }, ...state.deeds])
        : state.deeds,
    },
  };
}

/* --------------------------------- goals ----------------------------------- */

/** The journal's key for a goal: the event it is counted under. */
export function goalEvent(goal: TaskGoal): { event: string; detail?: string } {
  if (goal.kind === "course") return { event: "study.course", detail: goal.course };
  return { event: goal.event, detail: goal.detail };
}

/** How many times a goal's event has been counted. A detail makes the event
 *  its own key; without one, every detail of the event adds up. */
export function goalCount(counts: Record<string, number>, goal: TaskGoal): number {
  const { event, detail } = goalEvent(goal);
  if (detail) return counts[`${event}:${detail}`] ?? 0;
  let n = counts[event] ?? 0;
  const prefix = `${event}:`;
  for (const [k, v] of Object.entries(counts)) if (k.startsWith(prefix)) n += v;
  return n;
}

/** How far a goal goes before it is met: one, for a thing that only has to happen. */
export function goalTarget(goal: TaskGoal): number {
  if (goal.kind === "count") return goal.count;
  if (goal.kind === "course") return goal.step;
  return 1;
}

export function taskProgress(state: GrowthState, task: TaskDef): number {
  return Math.min(goalTarget(task.goal), goalCount(state.counts, task.goal));
}

/** What a goal asks for, as a number, so a progress line can read "3 / 5". */
export function taskGoalCount(task: TaskDef): number {
  return goalTarget(task.goal);
}

const taskRewards = (task: TaskDef): RewardDef[] => task.rewards.map((id) => rewards[id]);

/** The stars a task offers: the sum of its star rewards. */
export function taskStars(task: TaskDef): number {
  return taskRewards(task).reduce((n, reward) => n + starsOf(reward), 0);
}

/* -------------------------------- grants ----------------------------------- */

/**
 * Whether the journal holds a reward as granted: named in `done`, or granted
 * by a task that is done. The second is how a reward reads for somebody who
 * earned it before the reward had an id of its own — a badge attached to a
 * task they finished long ago is theirs, with no record to migrate.
 */
function isGranted(done: Record<string, boolean>, id: string): boolean {
  return (
    !!done[id] ||
    starterTasks.some((task) => done[task.id] && (task.rewards as readonly string[]).includes(id))
  );
}

/** Every reward the journal holds as granted. */
export function grantedRewards(state: GrowthState): Set<string> {
  return new Set(rewardList.filter((reward) => isGranted(state.done, reward.id)).map((r) => r.id));
}

/** The journal with one reward granted, whatever it held before. */
function withReward(state: GrowthState, reward: RewardDef): GrowthState {
  return {
    ...state,
    stars: state.stars + starsOf(reward),
    done: { ...state.done, [reward.id]: true },
    owned:
      reward.kind === "unlock"
        ? { ...state.owned, [reward.unlock]: true }
        : state.owned,
  };
}

/** The journal with a reward granted: unchanged when it already holds the
 *  reward, by whatever route it came. */
export function grantReward(state: GrowthState, reward: RewardDef): GrowthState {
  return isGranted(state.done, reward.id) ? state : withReward(state, reward);
}

/** A task the event completed, with the rewards it granted that were new. */
export type Completion = { task: TaskDef; rewards: RewardDef[] };

/** The stars and badges a task granted: what the server tells the browser,
 *  and what is said aloud. */
export type PaidDeed = { id: string; title: string; stars: number; badges: string[] };

export function paidDeed({ task, rewards }: Completion): PaidDeed {
  return {
    id: task.id,
    title: task.title,
    stars: rewards.reduce((n, reward) => n + starsOf(reward), 0),
    badges: rewards.flatMap((reward) => (reward.kind === "badge" ? [reward.title] : [])),
  };
}

const badgeNote = (titles: readonly string[]) =>
  titles.length ? ` · 勋章「${titles.join("」「")}」` : "";

/** What is said aloud when a task completes, with what it granted. */
export function paidNotice(paid: PaidDeed): string {
  return `${paid.title}${paid.stars > 0 ? ` · +${paid.stars}★` : ""}${badgeNote(paid.badges)}`;
}

/** The journal's line for a completion. */
function deedText({ task, rewards }: Completion): string {
  const paid = paidDeed({ task, rewards });
  return (
    `完成「${task.title}」` +
    (paid.stars > 0 ? ` +${paid.stars}★` : "") +
    badgeNote(paid.badges)
  );
}

export const deedNotice = (completion: Completion): string => paidNotice(paidDeed(completion));

/**
 * Fold one event into the state. Returns the new state plus every task the
 * event completed, each with the rewards it granted: a reward already in the
 * journal, by whatever route, grants nothing again.
 */
export function applyGrowthEvent(
  state: GrowthState,
  event: GrowthEvent,
  now = Date.now(),
): { state: GrowthState; completed: Completion[] } {
  const counts = { ...state.counts };
  counts[keyOf(event)] = (counts[keyOf(event)] ?? 0) + 1;
  const completed: Completion[] = [];
  let next = state;
  const deeds: Deed[] = [];
  for (const task of starterTasks) {
    if (next.done[task.id]) continue;
    if (goalCount(counts, task.goal) < goalTarget(task.goal)) continue;
    // Decided before any of them is written: a task's own stars share its id,
    // and writing them would make the rest of its rewards look granted already.
    const fresh = taskRewards(task).filter((reward) => !isGranted(next.done, reward.id));
    for (const reward of fresh) next = withReward(next, reward);
    // The task is complete once its condition is met, whatever was left to grant.
    next = { ...next, done: { ...next.done, [task.id]: true } };
    const completion = { task, rewards: fresh };
    completed.push(completion);
    deeds.push({ text: deedText(completion), at: now, ...(fresh.length ? { rewards: fresh.map((r) => r.id) } : {}) });
  }
  return {
    state: { ...next, counts, deeds: trimDeeds([...deeds, ...state.deeds]) },
    completed,
  };
}

/**
 * When a reward was granted, from the deed that granted it; null when the
 * journal no longer says. Deeds written before they carried reward ids are
 * read by the words they were written with.
 */
export function grantTime(state: GrowthState, id: string): number | null {
  const earliest = (found: Deed[]) =>
    found.length ? Math.min(...found.map((deed) => deed.at)) : null;
  const tagged = earliest(state.deeds.filter((deed) => deed.rewards?.includes(id)));
  if (tagged !== null) return tagged;
  const words = starterTasks
    .filter((task) => state.done[task.id] && (task.rewards as readonly string[]).includes(id))
    .map((task) => `完成「${task.title}」`);
  return earliest(
    state.deeds.filter((deed) => words.some((word) => deed.text.startsWith(word))),
  );
}

export type BadgeState = {
  reward: BadgeDef;
  earned: boolean;
  /** When it was earned; null when earned but no longer recorded when. */
  at: number | null;
  /** What earns it, for while it is still to be earned. */
  how: string;
};

/** Every badge as the profile shows it: earned or not, when, and what earns it. */
export function badgeStates(state: GrowthState): BadgeState[] {
  return badges.map((reward) => {
    const from = starterTasks.filter((task) =>
      (task.rewards as readonly string[]).includes(reward.id),
    );
    const earned = isGranted(state.done, reward.id);
    return {
      reward,
      earned,
      at: earned ? grantTime(state, reward.id) : null,
      how: (from.find((task) => !state.done[task.id]) ?? from[0])?.story ?? reward.story,
    };
  });
}
