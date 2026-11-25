import { useEffect, useSyncExternalStore, useState } from "react";
import { societyStateSchema, type SocietyState } from "@island/contracts";
import { api, RequestError } from "../api";
import { featuresStatus, useIslandConfig } from "../contentStore";
import { clearSociety, setSocietyState, societyNow } from "./runtime";

type View = { state: SocietyState | null; failed: boolean };
let view: View = { state: null, failed: false };
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
/** The switch of whichever island is being viewed now. */
let switcher: ((paused: boolean) => Promise<void>) | null = null;
/** Longest wait browsers allow for a timer. */
const MAX_DELAY = 2_147_483_647;
/** While the owner has it paused, look in now and then in case they resumed. */
const PAUSED_POLL_MS = 60_000;

/**
 * The society of the island being viewed. The server says when to come back
 * — when the discussion on now ends, or when the next may begin — so nothing
 * polls while the island is quiet. Off, signed out or failing reads as "no
 * society": the animals keep their ordinary life either way.
 */
export function useSociety(active: boolean) {
  // The signed-in person is a dependency too: signing in or out restarts the
  // timeline instead of waiting out a retry that began while signed out.
  const { userId, worldId, token } = useIslandConfig();
  const [enabled, setEnabled] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    void featuresStatus().then((f) => setEnabled(f.society));
  }, []);
  useSyncExternalStore(subscribe, () => version);
  useEffect(() => {
    if (!active || !enabled) {
      view = { state: null, failed: false };
      clearSociety();
      return;
    }
    let alive = true,
      timer: number | undefined,
      // Requests are not cancelled, only outdated: a late answer is ignored.
      round = 0;
    const query = worldId
      ? `?world=${encodeURIComponent(worldId)}${token ? `&t=${encodeURIComponent(token)}` : ""}`
      : "";
    const load = async (): Promise<void> => {
      const mine = ++round;
      try {
        const state = societyStateSchema.parse(
          await api<SocietyState>(`/society${query}`),
        );
        if (!alive || mine !== round) return;
        view = { state, failed: false };
        emit();
        setSocietyState(state);
        const now = societyNow(),
          at = state.paused
            ? now + PAUSED_POLL_MS
            : state.pending
              ? now + 2500
              : state.current
                ? Date.parse(state.current.endAt) + 800
                : state.nextAt
                  ? Date.parse(state.nextAt) + 300
                  : now + 15_000;
        timer = window.setTimeout(
          () => void load(),
          Math.min(MAX_DELAY, Math.max(1000, at - now)),
        );
      } catch (e) {
        if (!alive || mine !== round) return;
        // Switched off, signed out or unreachable: stay quiet, look again later.
        view = { state: null, failed: true };
        emit();
        clearSociety();
        const settled =
          e instanceof RequestError && [401, 403, 404].includes(e.status);
        timer = window.setTimeout(
          () => void load(),
          settled ? 300_000 : 30_000,
        );
      }
    };
    // The owner pauses or resumes: the timeline is read again at once, not on
    // the schedule the old state set.
    const toggle = async (paused: boolean) => {
      await api(`/society${query}`, {
        method: "PUT",
        body: JSON.stringify({ paused }),
      });
      if (!alive) return;
      window.clearTimeout(timer);
      await load();
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      window.clearTimeout(timer);
      void load();
    };
    switcher = toggle;
    void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      if (switcher === toggle) switcher = null;
    };
  }, [active, enabled, userId, worldId, token, attempt]);
  return {
    state: view.state,
    failed: view.failed,
    retry,
    /** The owner's switch; rejects when this viewer may not use it. */
    pause: (paused: boolean) =>
      switcher
        ? switcher(paused)
        : Promise.reject(new Error("讨论流还没有准备好。")),
  };
}
