import { useCallback, useEffect, useRef, useState } from "react";
import type { BirdPlay, BirdRequest, BirdResponse } from "@island/contracts";
import {
  applyBirdPlay,
  BirdRuleError,
  birdGiftReady,
  emptyBirdPlay,
  groundHeight,
  isCaught,
  readBirdPlay,
} from "@island/world-core";
import { api, RequestError } from "../api";
import { playerAgent } from "../animals/registry";
import { emitGrowth } from "../progress/store";
import { beginFight, endFight } from "./fight";
import { catchName, notifyBirds, setBirds, startles } from "./store";
import { beyondHomeRange, canReach, targetHeight } from "./targets";

/** A reduced-motion preference means no flight of the ball to watch. */
function useReducedMotion() {
  const reduced = useRef(false);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reduced.current = preference.matches;
    };
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);
  return reduced;
}

/**
 * The island's record of caught animals. Signed in, the server owns it: every
 * throw is one request whose answer is final, and a request whose answer may
 * have been lost is sent again with the same number rather than thrown
 * afresh. Signed out, the same rules run on this device and the record lives
 * in local storage.
 */
export function useBirdPlay({
  enabled,
  worldId,
  localKey,
  onIsland,
}: {
  enabled: boolean;
  /** The main island's id; null while nobody is signed in. */
  worldId: string | null;
  localKey: string;
  onIsland: boolean;
}) {
  const key = `island-birds.v1:${worldId ?? `local:${localKey}`}`;
  const [state, setState] = useState<BirdPlay>(emptyBirdPlay);
  const [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false);
  const [giftReady, setGiftReady] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<BirdRequest | null>(null);
  const [storageWarning, setStorageWarning] = useState("");
  const epoch = useRef(0),
    locked = useRef(false),
    readyRef = useRef(false),
    stateRef = useRef(state),
    pendingRef = useRef(pending);
  pendingRef.current = pending;
  const reduced = useReducedMotion();
  const onMainIsland = useRef(onIsland);
  onMainIsland.current = onIsland;
  useEffect(() => {
    if (!onIsland) {
      endFight();
      startles.clear();
      setBirds({ throw: null });
    }
  }, [onIsland]);

  const remember = (request: BirdRequest | null) => {
    pendingRef.current = request;
    setPending(request);
    try {
      request
        ? localStorage.setItem(`${key}:pending`, JSON.stringify(request))
        : localStorage.removeItem(`${key}:pending`);
    } catch {
      setStorageWarning("浏览器无法保存操作记录，请保持本页打开，用重试确认结果。");
    }
  };
  const accept = useCallback((result: BirdResponse) => {
    // A late answer about an older record never undoes a newer one.
    const next =
      result.state.revision >= stateRef.current.revision ? result.state : stateRef.current;
    stateRef.current = next;
    setState(next);
    setGiftReady(result.giftReady);
    readyRef.current = true;
    setReady(true);
  }, []);
  const saveLocal = (next: BirdPlay) => {
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setStorageWarning("本机存储不可用，刷新后这次进度可能丢失。");
    }
  };

  /** Plays an answer: a message at once, or a ball first when there is one to watch. */
  const announce = (result: BirdResponse) => {
    // A repeated request is answered from its receipt; the first answer already played.
    if (result.replayed) return;
    const outcome = result.outcome;
    if (!outcome) {
      notifyBirds(result.message, "good");
      return;
    }
    if (outcome.caught) emitGrowth({ type: "bird.caught", detail: outcome.target });
    const player = playerAgent();
    if (!onMainIsland.current || reduced.current || !player) {
      notifyBirds(result.message, outcome.caught ? "good" : "warn");
      if (onMainIsland.current && !outcome.caught && outcome.target === "fighter") beginFight(0, true);
      return;
    }
    // Said while the ball is still in the air, so the charge is never a surprise.
    if (!outcome.caught && outcome.target === "fighter")
      notifyBirds("要是它躲开了，会冲过来撞你一下——不疼的，也拿不走任何东西。", "warn");
    setBirds({
      throw: {
        target: outcome.target,
        caught: outcome.caught,
        at: performance.now(),
        birdScale: 1,
        // It leaves the player's hand, a little above the ground; the scene aims it at the animal.
        from: {
          x: player.x,
          y: groundHeight(player.x, player.z) + Math.max(1.2, targetHeight(outcome.target) - 0.2),
          z: player.z,
        },
        message: result.message,
      },
    });
  };

  const send = async (request: BirdRequest): Promise<BirdResponse | null> => {
    if (locked.current || !readyRef.current) return null;
    locked.current = true;
    setBusy(true);
    setError("");
    const run = epoch.current;
    if (worldId) remember(request);
    try {
      const result = worldId
        ? await api<BirdResponse>(`/birds/${worldId}/actions`, {
            method: "POST",
            body: JSON.stringify(request),
          })
        : (() => {
            const applied = applyBirdPlay(stateRef.current, request, Date.now());
            return {
              ...applied,
              serverTime: Date.now(),
              giftReady: birdGiftReady(applied.state, Date.now()),
            };
          })();
      if (run !== epoch.current) return null;
      accept(result);
      if (worldId) remember(null);
      else saveLocal(result.state);
      announce(result);
      return result;
    } catch (e) {
      if (run !== epoch.current) return null;
      setError(e instanceof Error ? e.message : "连接中断，请重试确认结果。");
      const refused =
        e instanceof BirdRuleError || (e instanceof RequestError && e.status >= 400 && e.status < 500);
      if (refused) {
        // A refusal is an answer too, not a lost request: say it once and move on.
        if (worldId) remember(null);
        notifyBirds(e instanceof Error ? e.message : "这个操作没有成功。", "warn");
        if (e instanceof RequestError && e.code === "BIRD_CONFLICT") void refresh();
      }
      return null;
    } finally {
      if (run === epoch.current) {
        locked.current = false;
        setBusy(false);
      }
    }
  };

  const refresh = useCallback(async () => {
    if (!enabled || !worldId) return;
    const run = epoch.current;
    try {
      const result = await api<BirdResponse>(`/birds/${worldId}`);
      if (run !== epoch.current) return;
      accept(result);
      setBirds({ serverOffset: result.serverTime - Date.now() });
      setError("");
      // The free ball of the day is a gift, not a chore: take it without asking.
      // A throw still waiting for its answer goes first, though.
      if (result.giftReady && !pendingRef.current && !locked.current)
        await send({
          actionId: crypto.randomUUID(),
          expectedRevision: stateRef.current.revision,
          action: { op: "gift" },
        });
    } catch (e) {
      if (run === epoch.current)
        setError(e instanceof Error ? e.message : "暂时无法读取岛上的鸟儿。");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, worldId, accept]);

  useEffect(() => {
    epoch.current++;
    locked.current = false;
    readyRef.current = false;
    stateRef.current = emptyBirdPlay();
    setState(stateRef.current);
    setReady(false);
    setBusy(false);
    setGiftReady(false);
    setError("");
    setPending(null);
    pendingRef.current = null;
    setStorageWarning("");
    endFight();
    if (!enabled) {
      setBirds({ role: "off" });
      return;
    }
    setBirds({ role: worldId ? "owner" : "local", serverOffset: 0, throw: null });
    if (!worldId) {
      let corrupt = false;
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          // Saved by this device, in whichever shape was current at the time.
          stateRef.current = readBirdPlay(JSON.parse(raw));
        }
      } catch {
        corrupt = true;
      }
      setState(stateRef.current);
      readyRef.current = true;
      setReady(true);
      if (corrupt) setStorageWarning("本机的精灵球记录无法读取，已经从新的记录开始。");
      // The same gift as on the server: the day's free ball is taken without asking.
      if (birdGiftReady(stateRef.current, Date.now())) {
        const gifted = applyBirdPlay(
          stateRef.current,
          {
            actionId: crypto.randomUUID(),
            expectedRevision: stateRef.current.revision,
            action: { op: "gift" },
          },
          Date.now(),
        );
        stateRef.current = gifted.state;
        setState(gifted.state);
        saveLocal(gifted.state);
        setGiftReady(false);
        notifyBirds("手作小屋送来了今天的精灵球。", "good");
      } else setGiftReady(false);
    } else {
      try {
        const raw = localStorage.getItem(`${key}:pending`);
        if (raw) {
          const parsed = JSON.parse(raw) as BirdRequest;
          pendingRef.current = parsed;
          setPending(parsed);
        }
      } catch {
        setStorageWarning("本机待确认的投球无法读取；刷新后会以云端记录为准。");
      }
      void refresh();
    }
    return () => {
      epoch.current++;
      endFight();
      setBirds({ role: "off", state: emptyBirdPlay(), throw: null, notice: null });
    };
    // The record is read again when the switch, the island or its key changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, worldId]);

  useEffect(() => {
    setBirds({ state, giftReady, busy });
  }, [state, giftReady, busy]);

  // Now and then, and whenever the tab comes back, catch up with the server.
  useEffect(() => {
    if (!enabled || !worldId) return;
    const refreshVisible = () => {
      if (!document.hidden && !locked.current) void refresh();
    };
    const timer = setInterval(refreshVisible, 20_000);
    window.addEventListener("focus", refreshVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refreshVisible);
    };
  }, [enabled, worldId, refresh]);

  const sendFresh = (action: BirdRequest["action"]) => {
    if (pendingRef.current) {
      setError("上次的精灵球操作还没有确认结果，请先重试。");
      notifyBirds("上次的精灵球操作还没有确认结果，点一下重试。", "warn");
      return Promise.resolve(null);
    }
    return send({
      actionId: crypto.randomUUID(),
      expectedRevision: stateRef.current.revision,
      action,
    });
  };
  const throwBall = (target: string) => {
    if (!onMainIsland.current) return Promise.resolve(null);
    // The server checks this too; saying it here saves a ball flying nowhere.
    const player = playerAgent();
    if (player && !canReach(target, player)) {
      notifyBirds(
        beyondHomeRange(target, player)
          ? `${catchName(target)}离自己的家太远了，等它回去再投吧。`
          : "走近一点，再投精灵球。",
        "warn",
      );
      return Promise.resolve(null);
    }
    return sendFresh({ op: "throw", target });
  };

  /** Lets a caught animal go. Resolves to whether it was done; a refusal is said by `send`. */
  const letGo = (target: string): Promise<boolean> => {
    if (!isCaught(stateRef.current, target)) {
      notifyBirds(`${catchName(target)}还没有被收服。`, "warn");
      return Promise.resolve(false);
    }
    return sendFresh({ op: "release", target }).then((result) => result !== null);
  };
  return {
    state,
    ready,
    busy,
    giftReady,
    error,
    pending,
    storageWarning,
    refresh,
    throwBall,
    letGo,
    claim: () => sendFresh({ op: "gift" }),
    retry: () => (pendingRef.current ? send(pendingRef.current) : refresh()),
    cloud: !!worldId,
  };
}
