import "./IslandGuide.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { Radio } from "lucide-react";
import { islandViewEvents, type IslandView } from "@island/contracts";
import { api, RequestError } from "../api";

export function useIslandGuide(world: string | null) {
  const [active, setActive] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const latest = useRef<IslandView | null>(null);
  const current = useRef<{
    world: string;
    producer: string;
    seq: number;
  } | null>(null);
  const generation = useRef(0),
    sampledAt = useRef(0);
  const report = useCallback((view: IslandView | null) => {
    latest.current = view;
    sampledAt.current = Date.now();
  }, []);
  const stop = useCallback(() => {
    generation.current++;
    const source = current.current;
    current.current = null;
    latest.current = null;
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
      latest.current = null;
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
    let pending = false,
      lastSent = 0,
      previous: IslandView | null = null;
    async function flush() {
      if (pending || !source || current.current !== source) return;
      const view =
        document.hidden || Date.now() - sampledAt.current > 3500
          ? null
          : latest.current;
      if (
        Date.now() - lastSent < 6000 &&
        (view ? !islandViewEvents(previous, view).length : !previous)
      )
        return;
      pending = true;
      try {
        await api("/guided/island/" + source.world + "/events", {
          method: "PUT",
          body: JSON.stringify({
            producer: source.producer,
            sequence: ++source.seq,
            view,
          }),
        });
        if (current.current === source) {
          previous = view;
          lastSent = Date.now();
          setNotice("");
        }
      } catch (e) {
        if (current.current !== source) return;
        if (e instanceof RequestError && [401, 403, 409].includes(e.status)) {
          current.current = null;
          setActive(false);
        }
        setNotice(e instanceof Error ? e.message : "同步暂时中断");
      } finally {
        pending = false;
      }
    }
    const timer = setInterval(() => void flush(), 750);
    document.addEventListener("visibilitychange", flush);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [active]);
  return { active, busy, notice, follow, stop, report };
}

export function IslandGuideControls({
  guide,
}: {
  guide: ReturnType<typeof useIslandGuide>;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    [code, setCode] = useState("");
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
            <p>眼镜正在跟随这个游戏窗口。</p>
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
