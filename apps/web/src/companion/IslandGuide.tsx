import "./IslandGuide.css";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Radio } from "lucide-react";
import { IslandGuideStream } from "./guide-events";
import { animalDetails } from "../animals/detailsStore";
import { observeActivity } from "../progress/store";
import { api, RequestError } from "../api";

export function useIslandGuide(world: string | null, path: string) {
  const [active, setActive] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  // A delayed frame from the previous room can only reach its old stream.
  const stream = useMemo(
    () => (active && world ? new IslandGuideStream() : null),
    [active, path, world],
  );
  const live = useRef(stream);
  useLayoutEffect(() => {
    live.current = stream;
    return () => {
      live.current = null;
    };
  }, [stream]);
  useEffect(() => {
    if (!stream) return;
    const select = () =>
      stream.emit({
        type: "partner.selected",
        name: animalDetails.selected?.name ?? null,
      });
    const detach = animalDetails.subscribe(select);
    select();
    const unsubscribe = observeActivity((activity) =>
      stream.emit({ type: "activity.observed", activity }),
    );
    return () => {
      unsubscribe();
      detach();
    };
  }, [stream]);
  const current = useRef<{
    world: string;
    producer: string;
    seq: number;
  } | null>(null);
  const generation = useRef(0);
  const stop = useCallback(() => {
    generation.current++;
    const source = current.current;
    current.current = null;
    if (source)
      void api("/guided/island/" + source.world + "/events", {
        method: "PUT",
        body: JSON.stringify({
          producer: source.producer,
          sequence: ++source.seq,
          view: null,
        }),
      }).catch(() => {});
    setActive(false);
    setBusy(false);
    setNotice("");
  }, []);
  // Lazy routes hide the tree and clean up layout effects during travel.
  // Only release the producer on an actual owner change or unmount.
  useEffect(() => {
    return stop;
  }, [world, stop]);
  async function follow(code?: string) {
    if (!world || busy) return;
    const ticket = ++generation.current;
    setBusy(true);
    setNotice("");
    try {
      const result = await api<{ producer: string }>(
        "/guided/island/" + world + "/follow",
        { method: "POST", body: JSON.stringify({ code }) },
      );
      if (ticket !== generation.current) return;
      current.current = { world, producer: result.producer, seq: 0 };
      setActive(true);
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
      try {
        await api("/guided/island/" + source.world + "/events", {
          method: "PUT",
          signal: AbortSignal.timeout(4000),
          body: JSON.stringify({
            producer: source.producer,
            sequence: ++source.seq,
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
          current.current = null;
          setActive(false);
          setNotice(e.message);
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
    const timer = setInterval(() => void flush(), 1000);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, [active]);
  return {
    available: !!world,
    active,
    busy,
    notice,
    follow,
    stop,
    stream,
  };
}

export const IslandGuideContext = createContext<ReturnType<
  typeof useIslandGuide
> | null>(null);

// Only share the open published book and its selected line, never notes or chat.
export function useGuideReading(
  title?: string,
  page?: number,
  line?: string,
  question?: string,
) {
  const stream = useContext(IslandGuideContext)?.stream;
  useLayoutEffect(() => {
    if (!stream || !title) return;
    stream.emit({ type: "reading.focused", title, page, line, question });
    return () => stream.emit({ type: "reading.closed" });
  }, [stream, title, page, line, question]);
}

export function IslandGuideControls() {
  const guide = useContext(IslandGuideContext);
  const dialog = useRef<HTMLDialogElement>(null),
    [code, setCode] = useState("");
  if (!guide?.available) return null;
  return (
    <>
      <button
        className={"circle-button" + (guide.active ? " active" : "")}
        title="岛上向导"
        aria-label="岛上向导"
        onClick={() => dialog.current?.showModal()}
      >
        <Radio size={18} />
      </button>
      <dialog
        ref={dialog}
        className="island-guide-dialog"
        aria-label="岛上向导"
      >
        <h2>岛上向导</h2>
        {guide.active ? (
          <>
            {!guide.notice && <p>眼镜正在跟随这个游戏窗口。</p>}
            <button onClick={guide.stop}>停止跟随</button>
          </>
        ) : (
          <>
            <p>在眼镜的小墨书童里打开「岛上向导」，输入向导配对码。</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void guide.follow(code);
              }}
            >
              <label>
                向导配对码{" "}
                <input
                  inputMode="numeric"
                  pattern="[0-9]{8}"
                  maxLength={8}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
              <button disabled={guide.busy}>配对并跟随</button>
            </form>
            <button disabled={guide.busy} onClick={() => void guide.follow()}>
              已配对，跟随此窗口
            </button>
          </>
        )}
        {guide.notice && <p role="status">{guide.notice}</p>}
        <button onClick={() => dialog.current?.close()}>关闭</button>
      </dialog>
    </>
  );
}
