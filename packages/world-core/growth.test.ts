import { expect, test } from "vitest";
import {
  applyGrowthEvent,
  badgeStates,
  badges,
  buyUnlock,
  collectItem,
  deedNotice,
  emptyGrowth,
  goalEvent,
  grantReward,
  grantTime,
  grantedRewards as grantsOf,
  isServerEvent,
  paidDeed,
  rewards,
  starterTasks,
  taskGoalCount,
  taskProgress,
  taskStars,
  trimDeeds,
  unlocks,
  type GrowthState,
  type RewardDef,
} from "./src/index.js";

test("events fold into counts, stars and deeds; completion happens once", () => {
  let state = emptyGrowth();
  for (let i = 0; i < 3; i++)
    state = applyGrowthEvent(state, { type: "flower.planted" }).state;
  const green = starterTasks.find((t) => t.id === "green-thumb")!;
  expect(state.done[green.id]).toBe(true);
  expect(state.stars).toBe(1);
  expect(state.deeds[0]!.text).toContain("绿手指");

  // Completing again must not double-award.
  const again = applyGrowthEvent(state, { type: "flower.planted" });
  expect(again.completed).toHaveLength(0);
  expect(again.state.stars).toBe(1);
});

test("detail-qualified goals only match their own detail", () => {
  let state = emptyGrowth();
  state = applyGrowthEvent(state, { type: "weather.changed", detail: "sun" }).state;
  state = applyGrowthEvent(state, { type: "book.page_read", detail: "lunyu-xueer" })
    .state;
  const storm = starterTasks.find((t) => t.id === "storm-watcher")!;
  const page = starterTasks.find((t) => t.id === "page-of-light")!;
  expect(state.done[storm.id]).toBeUndefined();
  expect(state.done[page.id]).toBeUndefined();
  state = applyGrowthEvent(state, { type: "weather.changed", detail: "thunder" }).state;
  state = applyGrowthEvent(state, { type: "book.page_read", detail: "qianziwen" })
    .state;
  expect(state.done[storm.id]).toBe(true);
  expect(state.done[page.id]).toBe(true);
});

test("progress reporting is capped at the goal", () => {
  let state = emptyGrowth();
  state = applyGrowthEvent(state, { type: "animal.petted" }).state;
  const friends = starterTasks.find((t) => t.id === "three-friends")!;
  expect(taskProgress(state, friends)).toBe(1);
  for (let i = 0; i < 5; i++)
    state = applyGrowthEvent(state, { type: "animal.petted" }).state;
  expect(taskProgress(state, friends)).toBe(3);
});

test("detail-free goals aggregate every detail of the same event type", () => {
  let state = emptyGrowth();
  state = applyGrowthEvent(state, { type: "scene.visited", detail: "library" }).state;
  state = applyGrowthEvent(state, { type: "scene.visited", detail: "garden" }).state;
  expect(
    state.done["wanderer"],
    "two visits of three should not complete the task",
  ).toBeUndefined();
  state = applyGrowthEvent(state, { type: "scene.visited", detail: "home" }).state;
  expect(state.done["wanderer"]).toBe(true);
  expect(state.stars).toBe(2);
});

test("stars buy unlocks once, and only when affordable", () => {
  let state = emptyGrowth();
  state = { ...state, stars: 4 };
  const crown = unlocks.find((u) => u.id === "hat-starcrown")!;
  const poor = buyUnlock(state, "resident-wolf");
  expect(poor.ok).toBe(false);
  expect(poor.error).toContain("还差");
  const bought = buyUnlock(state, crown.id);
  expect(bought.ok).toBe(true);
  expect(bought.state.stars).toBe(1);
  expect(bought.state.owned[crown.id]).toBe(true);
  expect(bought.state.deeds[0]!.text).toContain("星星冠");
  const again = buyUnlock(bought.state, crown.id);
  expect(again.ok).toBe(false);
  expect(again.state.stars).toBe(1);
});

/* ------------------------- rewards, badges and grants ------------------------- */

const task = (id: string) => starterTasks.find((t) => t.id === id)!;
const badge = (id: string) => badges.find((b) => b.id === id)!;

test("the registry is whole: ids are unique, and every reward is granted by a task", () => {
  const ids = starterTasks.map((t) => t.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(new Set(Object.keys(rewards)).size).toBe(Object.keys(rewards).length);
  for (const t of starterTasks) {
    // A task's stars are its own reward, under its own id, so `done` still says what was granted.
    if(t.id==="map-explorer"){
      expect(t.goal.kind).toBe("flag");
      expect(t.rewards).toEqual(["badge-map"]);
      continue;
    }
    const own = rewards[t.id as keyof typeof rewards];
    expect(own?.kind, t.id).toBe("stars");
    expect(t.rewards[0], t.id).toBe(t.id);
  }
  for (const reward of Object.values(rewards))
    expect(starterTasks.some((t) => t.rewards.includes(reward.id)), reward.id).toBe(true);
  // Only finishing one whole thing earns a badge.
  for (const t of starterTasks)
    if (t.rewards.length > 1) expect(t.goal.kind, t.id).not.toBe("count");
  expect(badges.map((b) => b.id)).toEqual([
    "badge-qianziwen",
    "badge-storm",
    "badge-fighter",
    "badge-first-lamp",
    "badge-book",
    "badge-map",
  ]);
});

test("every task the journal had before rewards had ids completes, pays and reads exactly as it did", () => {
  // The task table and the fold as they were: one event count and a number of stars.
  const old = [
    ["first-steps", "迈出第一步", "avatar.walked", undefined, 1, 1],
    ["green-thumb", "绿手指", "flower.planted", undefined, 3, 1],
    ["one-tree", "一棵树的时间", "tree.planted", undefined, 1, 1],
    ["hello-friend", "打招呼", "animal.petted", undefined, 1, 1],
    ["three-friends", "三个朋友", "animal.petted", undefined, 3, 2],
    ["page-of-light", "纸上微光", "book.page_read", "qianziwen", 1, 1],
    ["star-sentence", "摘星的句子", "note.written", undefined, 1, 2],
    ["storm-watcher", "看雨的人", "weather.changed", "thunder", 1, 1],
    ["wanderer", "小旅人", "scene.visited", undefined, 3, 2],
    ["door-walker", "过门的人", "walk.gate_crossed", undefined, 2, 1],
    ["catch-fighter", "接住一阵风", "bird.caught", "fighter", 1, 2],
    ["catch-zapdos", "雷雨里的约定", "bird.caught", "zapdos", 1, 2],
    ["first-lesson", "和伙伴学一学", "study.correct", undefined, 1, 1],
    ["five-lessons", "越学越有劲", "study.correct", undefined, 5, 2],
    ["fifteen-lessons", "小小博学家", "study.correct", undefined, 15, 2],
    ["qianziwen-50", "千字文 · 接对五十句", "study.course", "qianziwen", 50, 2],
    ["qianziwen-125", "千字文 · 接对一百二十五句", "study.course", "qianziwen", 125, 3],
    ["qianziwen-end", "千字文 · 通读", "study.course", "qianziwen", 249, 5],
  ] as const;
  const count = (counts: Record<string, number>, [event, detail]: [string, string?]) =>
    detail
      ? counts[`${event}:${detail}`] ?? 0
      : Object.entries(counts).reduce((n, [k, v]) => n + (k === event || k.startsWith(event + ":") ? v : 0), 0);
  const before = (state: GrowthState, e: { type: string; detail?: string }, now: number) => {
    const counts = { ...state.counts };
    const key = e.detail ? `${e.type}:${e.detail}` : e.type;
    counts[key] = (counts[key] ?? 0) + 1;
    const done = { ...state.done };
    let stars = state.stars;
    const fresh: string[] = [];
    for (const [id, title, event, detail, goal, pay] of old) {
      if (done[id] || count(counts, [event, detail]) < goal) continue;
      done[id] = true;
      stars += pay;
      fresh.push(`完成「${title}」 +${pay}★`);
    }
    const deeds = fresh.length
      ? [...fresh.map((text) => ({ text, at: now })), ...state.deeds].slice(0, 40)
      : state.deeds;
    return { stars, counts, done, deeds };
  };
  // A long walk with everything in it, shuffled by a fixed seed so order never repeats itself.
  const pool = [
    { type: "avatar.walked" }, { type: "flower.planted" }, { type: "tree.planted" },
    { type: "animal.petted", detail: "小狐狸" }, { type: "animal.petted", detail: "团团" },
    { type: "book.page_read", detail: "qianziwen" }, { type: "book.page_read", detail: "lunyu-xueer" },
    { type: "note.written" }, { type: "weather.changed", detail: "sun" }, { type: "weather.changed", detail: "thunder" },
    { type: "scene.visited", detail: "library" }, { type: "scene.visited", detail: "garden" }, { type: "scene.visited", detail: "home" },
    { type: "walk.gate_crossed", detail: "library" }, { type: "bird.caught", detail: "fighter" }, { type: "bird.caught", detail: "zapdos" },
    { type: "study.correct" }, { type: "study.course", detail: "qianziwen" }, { type: "collect.picked", detail: "shell" },
  ];
  let seed = 20261213;
  const pick = () => pool[(seed = (seed * 1103515245 + 12345) % 2147483648) % pool.length]!;
  let was = emptyGrowth(), now = emptyGrowth();
  const oldIds = old.map(([id]) => id);
  for (let i = 0; i < 900; i++) {
    const event = pick(), at = 1_700_000_000_000 + i * 60_000;
    was = { ...was, ...before(was, event, at) };
    now = applyGrowthEvent(now, event, at).state;
    expect(now.stars, `stars after ${i}`).toBe(was.stars);
    expect(oldIds.filter((id) => now.done[id]), `complete after ${i}`).toEqual(oldIds.filter((id) => was.done[id]));
    // The same words, plus — new — the badge where one was earned.
    expect(now.deeds.map((d) => d.text.split(" · 勋章")[0]), `deeds after ${i}`).toEqual(was.deeds.map((d) => d.text));
    expect(now.deeds.map((d) => d.at)).toEqual(was.deeds.map((d) => d.at));
  }
  // Then the course, read straight through to its last step, as a reader would.
  for (let i = 0; i < 249; i++) {
    const event = { type: "study.course", detail: "qianziwen" }, at = 1_800_000_000_000 + i * 60_000;
    was = { ...was, ...before(was, event, at) };
    now = applyGrowthEvent(now, event, at).state;
    expect(now.stars).toBe(was.stars);
    expect(oldIds.filter((id) => now.done[id])).toEqual(oldIds.filter((id) => was.done[id]));
    expect(now.deeds.map((d) => d.text.split(" · 勋章")[0])).toEqual(was.deeds.map((d) => d.text));
  }
  // What the walk earned on the way, that it did not before: three badges.
  expect(badgeStates(now).filter((b) => b.earned).map((b) => b.reward.id)).toEqual([
    "badge-qianziwen",
    "badge-storm",
    "badge-fighter",
  ]);
  expect(Object.values(now.done).filter(Boolean)).toHaveLength(old.length + 3);
  expect(now.stars).toBe(old.reduce((n, row) => n + row[5], 0));
});

test("a goal of each kind is met as it says: counted, read to a step, or simply happened", () => {
  let state = emptyGrowth();
  // A flag needs the event once, and only its own detail.
  state = applyGrowthEvent(state, { type: "bird.caught", detail: "fighter" }).state;
  expect(state.done["catch-fighter"]).toBe(true);
  expect(state.done["catch-zapdos"]).toBeUndefined();
  expect(applyGrowthEvent(state, { type: "bird.caught", detail: "fighter" }).completed).toEqual([]);
  // A course goal counts that course's steps, and no other's.
  for (let i = 0; i < 49; i++) state = applyGrowthEvent(state, { type: "study.course", detail: "qianziwen" }).state;
  state = applyGrowthEvent(state, { type: "study.course", detail: "lunyu" }).state;
  expect(state.done["qianziwen-50"]).toBeUndefined();
  state = applyGrowthEvent(state, { type: "study.course", detail: "qianziwen" }).state;
  expect(state.done["qianziwen-50"]).toBe(true);
  expect(taskGoalCount(task("qianziwen-125"))).toBe(125);
  expect(goalEvent(task("qianziwen-125").goal)).toEqual({ event: "study.course", detail: "qianziwen" });
  expect(goalEvent(task("storm-watcher").goal)).toEqual({ event: "weather.changed", detail: "thunder" });
  expect(goalEvent(task("first-lamp").goal)).toEqual({ event: "creation.placed", detail: undefined });
});

test("a badge is granted once, with its stars, and is told apart in the notice and the deed", () => {
  let state = emptyGrowth(), last = applyGrowthEvent(state, { type: "bird.caught", detail: "zapdos" });
  state = last.state;
  expect(last.completed).toHaveLength(1);
  const [done] = last.completed;
  expect(done!.rewards.map((r) => r.id)).toEqual(["catch-zapdos", "badge-storm"]);
  expect(state.stars).toBe(2);
  expect(state.done["badge-storm"]).toBe(true);
  expect(paidDeed(done!)).toEqual({ id: "catch-zapdos", title: "雷雨里的约定", stars: 2, badges: ["雷雨之约"] });
  expect(state.deeds[0]).toEqual({
    text: "完成「雷雨里的约定」 +2★ · 勋章「雷雨之约」",
    at: expect.any(Number),
    rewards: ["catch-zapdos", "badge-storm"],
  });
  expect(deedNotice(done!)).toBe("雷雨里的约定 · +2★ · 勋章「雷雨之约」");
  expect(badgeStates(state).find((b) => b.reward.id === "badge-storm")).toMatchObject({
    earned: true,
    at: state.deeds[0]!.at,
    how: "在山顶用精灵球收服闪电鸟；雷雨的时候它更愿意。",
  });
  // Not earned yet: grey, and saying what earns it.
  expect(badgeStates(state).find((b) => b.reward.id === "badge-book")).toEqual({
    reward: badge("badge-book"),
    earned: false,
    at: null,
    how: "跟着向导，把一本书读到最后一页。",
  });
  // The other bird's badge is its own.
  expect(badgeStates(state).filter((b) => b.earned).map((b) => b.reward.id)).toEqual(["badge-storm"]);
});

test("a reward granted once is never granted again, by the same task or another", () => {
  const first = applyGrowthEvent(emptyGrowth(), { type: "creation.placed" });
  expect(first.completed[0]!.rewards.map((r) => r.id)).toEqual(["first-lamp", "badge-first-lamp"]);
  expect(first.state.stars).toBe(2);
  const again = applyGrowthEvent(first.state, { type: "creation.placed" });
  expect(again.completed).toEqual([]);
  expect(again.state.stars).toBe(2);
  expect(again.state.deeds).toHaveLength(1);
  expect(grantReward(first.state, rewards["badge-first-lamp"])).toBe(first.state);
  expect(grantReward(first.state, rewards["first-lamp"])).toBe(first.state);
  // A task's stars given ahead of it by another route share its id, so the task
  // reads as done with them, its badge as earned, and nothing more is paid.
  const ahead = grantReward(emptyGrowth(), rewards["first-lamp"]);
  expect(ahead.stars).toBe(2);
  const later = applyGrowthEvent(ahead, { type: "creation.placed" });
  expect(later.completed).toEqual([]);
  expect(later.state.stars).toBe(2);
  expect(badgeStates(later.state).find((b) => b.reward.id === "badge-first-lamp")!.earned).toBe(true);
});

test("what was earned before a badge had an id is still theirs, with the day it was earned", () => {
  const legacy: GrowthState = {
    ...emptyGrowth(),
    stars: 9,
    done: { "catch-zapdos": true, "qianziwen-end": true },
    counts: { "bird.caught:zapdos": 1, "study.course:qianziwen": 249 },
    deeds: [
      { text: "完成「千字文 · 通读」 +5★", at: 2000 },
      { text: "第一次捡到「贝壳」", at: 1500 },
      { text: "完成「雷雨里的约定」 +2★", at: 1000 },
    ],
  };
  const earned = badgeStates(legacy).filter((b) => b.earned);
  expect(earned.map((b) => [b.reward.id, b.at])).toEqual([
    ["badge-qianziwen", 2000],
    ["badge-storm", 1000],
  ]);
  expect(grantsOf(legacy).has("badge-storm")).toBe(true);
  expect(grantsOf(legacy).has("badge-fighter")).toBe(false);
  // Granting it again — an old journal meeting the new code — changes nothing.
  expect(grantReward(legacy, badge("badge-storm"))).toBe(legacy);
});

test("the deed that says when a badge was earned outlives the journal's limit", () => {
  let state = applyGrowthEvent(emptyGrowth(), { type: "book.finished", detail: "naval" }, 777).state;
  expect(state.done["badge-book"]).toBe(true);
  for (let i = 0; i < 60; i++)
    state = collectItem(state, `kind${i}`, `东西${i}`, 1000 + i).state;
  expect(state.deeds).toHaveLength(40);
  expect(state.deeds.some((d) => d.rewards?.includes("badge-book"))).toBe(true);
  expect(grantTime(state, "badge-book")).toBe(777);
  expect(badgeStates(state).find((b) => b.reward.id === "badge-book")!.at).toBe(777);
  // Buying and picking up keep it too.
  state = { ...state, stars: 50 };
  for (let i = 0; i < 8; i++) state = buyUnlock(state, unlocks[i % unlocks.length]!.id, 5000 + i).state;
  // A badge deed older than everything else kept is still kept, in its place.
  const late = trimDeeds([
    ...Array.from({ length: 50 }, (_, i) => ({ text: `y${i}`, at: 100 + i })),
    { text: "x", at: 1, rewards: ["badge-book"] },
  ]);
  expect(late).toHaveLength(40);
  expect(late.at(-1)).toMatchObject({ text: "x" });
  expect(late[0]).toMatchObject({ text: "y0" });
  expect(late[38]).toMatchObject({ text: "y38" });
});

test("an unlock reward owns its unlock without spending for it; stars and badges touch nothing owned", () => {
  const start = emptyGrowth();
  const hat = grantReward(start, { id: "crown", title: "星星冠", kind: "unlock", unlock: "hat-starcrown" });
  expect(hat.owned["hat-starcrown"]).toBe(true);
  expect(hat.stars).toBe(0);
  expect(buyUnlock(hat, "hat-starcrown").ok).toBe(false);
  expect(start.owned).toEqual({});
});

test("events the server writes itself are named once, for the server and the browser to agree", () => {
  for (const type of ["study.correct", "study.course", "creation.placed", "book.finished"])
    expect(isServerEvent(type), type).toBe(true);
  for (const type of ["bird.caught", "flower.planted", "avatar.walked"])
    expect(isServerEvent(type), type).toBe(false);
});
