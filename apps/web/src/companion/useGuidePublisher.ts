import {
  useMemo,
  useLayoutEffect,
  useRef,
  useCallback,
  useState,
  useEffect,
} from "react";
import { IslandGuideStream } from "./guide-events";
import { api, RequestError } from "../api";
import {
  claimGuide,
  forgetGuide,
  rememberGuide,
  savedGuide,
  type GuidePublisher,
} from "./guide-session";

export function useGuidePublisher(
  owner: string | null,
  world: string | null,
  path: string,
) {
  const [active, setActive] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  // A delayed frame from the previous room can only reach its old stream.
  const stream = useMemo(
    () => (active && owner && world ? new IslandGuideStream() : null),
    [active, owner, path, world],
  );
  const live = useRef(stream);
  useLayoutEffect(() => {
    live.current = stream;
    return () => {
      live.current = null;
    };
  }, [stream]);
  const current = useRef<GuidePublisher | null>(null);
  const unlock = useRef<(() => void) | null>(null);
  const generation = useRef(0);

  const release = useCallback(() => {
    generation.current++;
    const source = current.current;
    current.current = null;
    unlock.current?.();
    unlock.current = null;
    setActive(false);
    setBusy(false);
    setNotice("");
    return source;
  }, []);
  const pause = useCallback(() => {
    const source = release();
    if (!source) return;
    source.seq++;
    if (savedGuide(source.owner, source.world)?.tab === source.tab)
      rememberGuide(source);
    void api("/guided/island/" + source.world + "/events", {
      method: "PUT",
      body: JSON.stringify({
        producer: source.producer,
        sequence: source.seq,
        view: null,
      }),
    }).catch(() => {});
  }, [release]);

  function stop() {
    forgetGuide();
    pause();
  }

  const attach = useCallback(
    async (source: GuidePublisher, ticket: number, restoring: boolean) => {
      const free = await claimGuide(source.tab);
      if (ticket !== generation.current) {
        free?.();
        return;
      }
      if (!free) {
        forgetGuide();
        // Without exclusive ownership, only an explicit new connection is safe.
        if (restoring) return;
      }
      unlock.current = free;
      current.current = source;
      if (restoring) setNotice("正在恢复跟随…");
      if (free) rememberGuide(source);
      setActive(true);
    },
    [],
  );

  useEffect(() => {
    if (!owner || !world) return;
    const saved = savedGuide(owner, world);
    if (saved) void attach(saved, ++generation.current, true);
    // Route changes within a layout keep the publisher. Leaving it clears
    // the display, but only an explicit stop forgets the session.
    return pause;
  }, [owner, world, attach, pause]);

  const onMainIsland = path === "/island" || path === "/island/";
  async function follow(code?: string) {
    if (code !== undefined && !onMainIsland) return;
    if (!owner || !world || busy) return;
    const ticket = ++generation.current;
    setBusy(true);
    setNotice("");
    try {
      const result = await api<{ producer: string }>(
        "/guided/island/" + world + "/follow",
        { method: "POST", body: JSON.stringify({ code }) },
      );
      if (ticket !== generation.current) return;
      await attach(
        {
          owner,
          world,
          producer: result.producer,
          seq: 0,
          tab: crypto.randomUUID(),
        },
        ticket,
        false,
      );
    } catch (e) {
      if (ticket === generation.current)
        setNotice(e instanceof Error ? e.message : "连接失败");
    } finally {
      if (ticket === generation.current) setBusy(false);
    }
  }
  useEffect(() => {
    if (!active) return;
    const source = current.current;
    if (!source) return;
    // One in-flight heartbeat. A retry samples the live scene, never a queue.
    let pending = false,
      retryAt = 0,
      delay = 1000,
      paused = false;
    async function flush() {
      if (
        pending ||
        !source ||
        current.current !== source ||
        Date.now() < retryAt
      )
        return;
      const view = document.hidden ? null : (live.current?.snapshot() ?? null);
      if (!view && paused) return;
      pending = true;
      // Reserve before sending. An older in-flight heartbeat may arrive after reload.
      source.seq++;
      if (unlock.current) rememberGuide(source);
      try {
        await api("/guided/island/" + source.world + "/events", {
          method: "PUT",
          signal: AbortSignal.timeout(4000),
          body: JSON.stringify({
            producer: source.producer,
            sequence: source.seq,
            view,
          }),
        });
        if (current.current === source) {
          paused = !view;
          delay = 1000;
          retryAt = 0;
          setNotice("");
        }
      } catch (e) {
        if (current.current !== source) return;
        if (
          e instanceof RequestError &&
          [400, 401, 403, 409].includes(e.status)
        ) {
          release();
          forgetGuide();
          setNotice(
            e.status === 409
              ? "跟随已切换窗口或配对已到期，请检查连接。"
              : e.message,
          );
          return;
        }
        retryAt = Date.now() + delay;
        delay = Math.min(8000, delay * 2);
        setNotice("连接暂时中断，正在自动重连…");
      } finally {
        pending = false;
      }
    }
    function resume() {
      retryAt = 0;
      if (!document.hidden) paused = false;
      void flush();
    }
    if (!document.hidden) void flush();
    const timer = setInterval(() => void flush(), 1000);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("pageshow", resume);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("pageshow", resume);
    };
  }, [active, release]);
  return {
    available: !!owner && !!world,
    onMainIsland,
    active,
    busy,
    notice,
    follow,
    stop,
    stream,
  };
}
