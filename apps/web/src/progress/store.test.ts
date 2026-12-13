import { beforeEach, expect, test, vi } from "vitest";
import { emptyGrowth } from "@island/world-core";
vi.mock("../api", () => ({
  api: vi.fn(),
  RequestError: class extends Error {},
}));
vi.mock("../drafts", () => ({
  readDraft: vi.fn(async () => null),
  writeDraft: vi.fn(async () => {}),
}));
import { api } from "../api";
import { writeDraft } from "../drafts";
import { GrowthStore } from "./store";
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const remote = (stars: number) => ({ ...emptyGrowth(), stars, fresh: false });
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("window", { addEventListener() {}, setTimeout, clearTimeout });
});
test("switching accounts clears visible data immediately and ignores late reads", async () => {
  let old!: (value: unknown) => void;
  vi.mocked(api)
    .mockImplementationOnce(
      () =>
        new Promise((r) => {
          old = r;
        }),
    )
    .mockResolvedValueOnce(remote(8));
  const store = new GrowthStore();
  await store.load();
  store.bind("a");
  store.state = { ...emptyGrowth(), stars: 100 };
  store.bind("b");
  expect(store.state.stars).toBe(0);
  await tick();
  expect(store.state.stars).toBe(8);
  old(remote(100));
  await tick();
  expect(store.state.stars).toBe(8);
  expect(
    vi.mocked(writeDraft).mock.calls.every(([key]) => key !== "growth-v1:a"),
  ).toBe(true);
});
test("late mutation responses cannot restore the logged-out account", async () => {
  let action!: (value: unknown) => void;
  vi.mocked(api)
    .mockResolvedValueOnce(remote(8))
    .mockImplementationOnce(
      () =>
        new Promise((r) => {
          action = r;
        }),
    );
  const store = new GrowthStore();
  await store.load();
  store.bind("a");
  await tick();
  store.collect("shell", "贝壳");
  store.bind(null);
  expect(store.state.stars).toBe(0);
  action(remote(99));
  await tick();
  expect(store.state.stars).toBe(0);
});
test("failed account reads never expose the previous account as offline stock", async () => {
  vi.mocked(api)
    .mockResolvedValueOnce(remote(20))
    .mockRejectedValueOnce(Error("offline"));
  const store = new GrowthStore();
  await store.load();
  store.bind("a");
  await tick();
  store.bind("b");
  await tick();
  expect(store.state.stars).toBe(0);
});

test("a completed task is announced with the badge it granted, alongside its stars", async () => {
  const store = new GrowthStore();
  await store.load();
  store.emit({ type: "bird.caught", detail: "zapdos" });
  expect(store.toasts).toEqual(["✦ 雷雨里的约定 · +2★ · 勋章「雷雨之约」"]);
  expect(store.state.done["badge-storm"]).toBe(true);
  // Counting deeds pay stars and say so, with no badge to name.
  store.emit({ type: "flower.planted" });
  expect(store.toasts).toHaveLength(1);
  store.emit({ type: "flower.planted" });
  store.emit({ type: "flower.planted" });
  expect(store.toasts[1]).toBe("✦ 绿手指 · +1★");
});

test("deeds the server recorded are said once, and the journal is read again for them", async () => {
  vi.mocked(api).mockResolvedValueOnce(remote(0)).mockResolvedValueOnce(remote(4));
  const store = new GrowthStore();
  await store.load();
  store.bind("a");
  await tick();
  const reads = vi.mocked(api).mock.calls.length;
  store.notice([
    { id: "first-lamp", title: "第一盏灯", stars: 2, badges: ["第一盏灯"] },
  ]);
  expect(store.toasts).toEqual(["✦ 第一盏灯 · +2★ · 勋章「第一盏灯」"]);
  // Nothing is written here on the server's behalf: the stars arrive with the read.
  expect(store.state.stars).toBe(0);
  await tick();
  expect(store.state.stars).toBe(4);
  // Nothing earned says nothing, and starts no read.
  store.notice([]);
  store.notice(undefined);
  expect(store.toasts).toHaveLength(1);
  expect(vi.mocked(api).mock.calls.length).toBe(reads + 1);
  // A reply from before badges were listed still reads.
  const older = { id: "one-tree", title: "一棵树的时间", stars: 1 };
  store.notice([older] as unknown as Parameters<GrowthStore["notice"]>[0]);
  expect(store.toasts[1]).toBe("✦ 一棵树的时间 · +1★");
});

