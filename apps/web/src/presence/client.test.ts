import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { presence } from "./client";

/** The parts of a browser WebSocket the presence client relies on. */
class FakeSocket {
  static OPEN = 1;
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
  }
  /** The handshake succeeded, as the browser reports it. */
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  /** The server or the network dropped it; `code` is what onclose receives. */
  drop(code: number) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  poses() {
    return this.sent
      .filter((frame) => JSON.parse(frame).type === "pos")
      .map((frame) => JSON.parse(frame));
  }
}

const sockets: FakeSocket[] = [];
const socket = (index: number) => {
  const found = sockets[index];
  if (!found) throw new Error(`presence never opened socket #${index + 1}`);
  return found;
};
const connect = () =>
  presence.connect({
    worldId: "island",
    scene: "starlight",
    name: "旅人",
    avatar: { form: "foxbot", accent: "#ffffff", hat: "none" },
  });

beforeEach(() => {
  vi.useFakeTimers();
  sockets.length = 0;
  vi.stubGlobal(
    "WebSocket",
    class extends FakeSocket {
      constructor() {
        super();
        sockets.push(this);
      }
    },
  );
  vi.stubGlobal("location", { protocol: "http:", host: "localhost" });
});
afterEach(() => {
  presence.disconnect();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("a player standing still is placed again for the server after a reconnect", () => {
  connect();
  // The fake clock starts at zero; let a moment pass so the 8 Hz throttle is open.
  vi.advanceTimersByTime(1000);
  const first = socket(0);
  first.open();
  presence.pose(3, 4, 0, false);
  expect(first.poses()).toEqual([{ type: "pos", x: 3, z: 4, yaw: 0, moving: false }]);
  // Standing still on the same connection has nothing new to say.
  presence.pose(3, 4, 0, false);
  expect(first.poses()).toHaveLength(1);

  // An API restart, a network blip or a laptop waking up: the socket comes
  // back while the player has not moved a step.
  first.drop(1006);
  vi.advanceTimersByTime(1000);
  const second = socket(1);
  second.open();
  presence.pose(3, 4, 0, false);
  expect(second.poses()).toEqual([{ type: "pos", x: 3, z: 4, yaw: 0, moving: false }]);
});

test("only a fresh host frame for the caught bird can show a rider to visitors", () => {
  connect();
  const ws = socket(0);
  ws.open();
  const receive = (message: unknown) => ws.onmessage?.({ data: JSON.stringify(message) });
  receive({ type: "join", player: { id: "owner", host: true, name: "主人", avatar: { form: "foxbot", accent: "#ffffff", hat: "none" } } });
  const bird = { id: "island-闪电鸟", kind: "zapdos", action: "mounted", x: 2, z: 1 };
  receive({ type: "agents", id: "visitor", agents: [bird] });
  expect(presence.getSnapshot().hostMount).toBeNull();
  receive({ type: "agents", id: "owner", agents: [{ ...bird, id: "wrong" }] });
  expect(presence.getSnapshot().hostMount).toBeNull();
  receive({ type: "agents", id: "owner", agents: [bird] });
  expect(presence.getSnapshot().hostMount).toBe("zapdos");
  vi.advanceTimersByTime(4001);
  expect(presence.getSnapshot().hostMount).toBeNull();
  receive({ type: "agents", id: "owner", agents: [bird] });
  receive({ type: "agents", id: "owner", agents: [{ ...bird, action: "run" }] });
  expect(presence.getSnapshot().hostMount).toBeNull();
});

test("provider-prefixed display names fit the presence handshake", () => {
  presence.connect({ worldId: "island", scene: "island", name: "旅人 · " + "a".repeat(24),
    avatar: { form: "foxbot", accent: "#ffffff", hat: "none" } });
  socket(0).open();
  expect(JSON.parse(socket(0).sent[0]!).name).toHaveLength(24);
});

test("turning past half a revolution sends a valid walking or riding pose", () => {
  connect();
  const ws = socket(0);
  ws.open();
  vi.advanceTimersByTime(1000);
  presence.pose(3, 4, 1.5 * Math.PI, true);
  expect(ws.poses()[0].yaw).toBeCloseTo(-Math.PI / 2);
});
