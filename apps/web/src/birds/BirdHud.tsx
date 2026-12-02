import { useEffect, useState } from "react";
import { BIRD_RULES, type WildBird } from "@island/contracts";
import {
  birdResting,
  catchTarget,
  catchTargets,
  isCaught,
} from "@island/world-core";
import { playerAgent } from "../animals/registry";
import { featuresStatus } from "../contentStore";
import { useGrowth } from "../progress/store";
import { useHomeSession } from "../HomeSession";
import { menus } from "../navigation/store";
import "./birds.css";
import {
  birdRuntime,
  catchName,
  notifyBirds,
  useBirds,
  type BirdNotice,
} from "./store";
import { inReach, targetPose } from "./targets";
import { useBirdPlay } from "./useBirdPlay";

/** Where "go and look" sets the player down for a wild bird: inside the throwing area, off the bird's own path. */
const LOOK = {
  zapdos: { x: -3, z: -76, faceX: -10, faceZ: -79 },
  fighter: { x: 20, z: 80, faceX: 20, faceZ: 69 },
} as const;

/** Where an animal lives, in a few words, for the list of where to go. */
const WHERE: Record<string, string> = {
  pikachu: "山顶的皮卡丘",
  fengshao: "听风山脚下的风哨",
  vaporeon: "池塘边的水伊布",
  leafeon: "书屋南边草地的叶子伊布",
};
const LIKES: Record<string, string> = {
  flower: "花丛",
  tree: "树荫",
  grass: "草地",
  water: "水边",
  bench: "长椅",
};
function where(target: string): string {
  const name = catchName(target);
  if (target === "zapdos") return `山顶的${name}`;
  if (target === "fighter") return `风眠草地的${name}`;
  const resident = catchTarget(target)?.resident;
  return WHERE[target] ?? `${LIKES[resident?.prefer ?? ""] ?? "岛上"}附近的${name}`;
}

function BallIcon() {
  return (
    <svg className="bird-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#f4f1e6" stroke="#2b2e34" strokeWidth="2" />
      <path d="M2 12a10 10 0 0 1 20 0Z" fill="#d9463c" />
      <path d="M2 12h7M15 12h7" stroke="#2b2e34" strokeWidth="2" />
      <circle cx="12" cy="12" r="3" fill="#f4f1e6" stroke="#2b2e34" strokeWidth="2" />
    </svg>
  );
}

/**
 * The ball among the island's round controls. It shows how many balls are
 * left, throws one at whichever animal the player is close to (or says why it
 * cannot), and otherwise offers to take the player to one. Everything that
 * happens is said in words as well as shown.
 */
export function BirdHud() {
  const { world, walking, avatar } = useHomeSession();
  const { state: growth } = useGrowth();
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    void featuresStatus().then((f) => setEnabled(f.birds));
  }, []);
  const signedIn = !!world.user && world.user.provider !== "guest";
  // A signed-in player whose island has not loaded yet waits, rather than starting a local record.
  const worldId = signedIn ? (world.record?.id ?? null) : null;
  const play = useBirdPlay({
    enabled: enabled && (!signedIn || worldId !== null),
    worldId,
    localKey: String(world.snapshot.seed),
  });
  const birds = useBirds();
  // An animal that has not moved in yet (a resident behind a growth unlock) is not on the island to catch.
  const unlocked = (target: string) => {
    const gate = catchTarget(target)?.resident.unlockId;
    return !gate || !!growth.owned[gate];
  };

  // The animal nearest the player that a ball may be thrown at, or nothing.
  const [near, setNear] = useState<string | null>(null);
  const owned = growth.owned;
  useEffect(() => {
    const gates = owned;
    const update = () => {
      const player = playerAgent();
      const list = player
        ? inReach(player, (id) => {
            const gate = catchTarget(id)?.resident.unlockId;
            return !gate || !!gates[gate];
          })
        : [];
      // The one already chosen stays chosen while it still may be thrown at,
      // so two animals near each other do not take turns.
      setNear((current) =>
        current && list.includes(current) ? current : (list[0] ?? null),
      );
    };
    update();
    const timer = setInterval(update, 150);
    return () => clearInterval(timer);
  }, [owned]);

  const [chooser, setChooser] = useState(false);
  const [shown, setShown] = useState<BirdNotice | null>(null);
  const noticeId = birds.notice?.id;
  useEffect(() => {
    if (!birds.notice) return;
    setShown(birds.notice);
    const timer = setTimeout(() => setShown(null), 7000);
    return () => clearTimeout(timer);
    // Only a new notice restarts the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noticeId]);
  // A first hello, once, for anyone who has not thrown a ball yet.
  const ready = play.ready;
  useEffect(() => {
    if (!ready) return;
    const { history, caught } = birdRuntime.state;
    if (history.length > 0 || caught.length > 0) return;
    const timer = setTimeout(
      () =>
        notifyBirds(
          `岛上的动物都能用精灵球收服：走近一位，点精灵球（或按 Q）。收服的伙伴会一直跟着你，最多带 ${BIRD_RULES.party} 个。`,
        ),
      2500,
    );
    return () => clearTimeout(timer);
  }, [ready]);

  const throwAt = (target: string) => {
    setChooser(false);
    void play.throwBall(target);
  };
  const useBall = () => {
    if (!play.ready || play.busy) return;
    if (play.pending) {
      notifyBirds("上一次投球的结果还没有确认，正在向服务器核对……");
      void play.retry();
      return;
    }
    if (!near) {
      setChooser(true);
      return;
    }
    // A full party is said before anything about balls: balls are not what is missing.
    if (play.state.caught.length >= BIRD_RULES.party)
      notifyBirds(
        `最多只能带 ${BIRD_RULES.party} 个伙伴。想再收服，先在一位伙伴的档案里点「放生」。`,
        "warn",
      );
    else if (play.state.balls <= 0)
      notifyBirds(
        play.giftReady ? "今天还有一个精灵球可以领，打开精灵球菜单领一个吧。" : "手里没有精灵球了。明天的精灵球会送来。",
        "warn",
      );
    else if (birdResting(play.state, Date.now() + birds.serverOffset, near))
      notifyBirds(`${catchName(near)}刚躲开一个球，缓几秒再投。`);
    else void play.throwBall(near);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() !== "q" || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable))
      return;
    if (near && !play.pending) throwAt(near);
  };
  // Keys change with the animal in range; the handler reads the latest through it.
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, play.pending]);
  const go = (target: string) => {
    setChooser(false);
    if (!walking || !avatar) {
      notifyBirds("先点一下脚印按钮、选好形象，用化身走过去。");
      return;
    }
    const look = LOOK[target as WildBird];
    const home = catchTarget(target)?.resident;
    if (!look && !home) return;
    const here = targetPose(target);
    // The island's own "go there": the view glides over and the avatar is set
    // down inside the throwing area, facing the animal if it is in sight.
    menus.actions?.().visit?.(
      look?.x ?? home!.home.x,
      look?.z ?? home!.home.z,
      here?.x ?? look?.faceX ?? home!.home.x,
      here?.z ?? look?.faceZ ?? home!.home.z,
    );
  };
  const claim = () => {
    setChooser(false);
    void play.claim();
  };

  if (!enabled) return null;
  const label = near ? `向${catchName(near)}投精灵球（Q）` : "精灵球";
  const free = catchTargets.filter((t) => !isCaught(birds.state, t.id) && unlocked(t.id));
  const party = birds.state.caught.length;
  return (
    <span className="bird-hud">
      {shown && (
        <div key={shown.id} className={`bird-note bird-note-${shown.tone}`} role="status">
          {shown.text}
        </div>
      )}
      {chooser && (
        <div className="bird-chooser" role="menu" aria-label="精灵球">
          <strong>去找谁？</strong>
          <small className="bird-party">
            已收服 {party} / {BIRD_RULES.party}
          </small>
          {free.map((t) => (
            <button key={t.id} role="menuitem" onClick={() => go(t.id)}>
              {where(t.id)}
            </button>
          ))}
          {play.giftReady && (
            <button role="menuitem" onClick={claim}>
              领取今天的精灵球
            </button>
          )}
          <button role="menuitem" onClick={() => setChooser(false)}>
            先不去
          </button>
        </div>
      )}
      <button
        className={`circle-button bird-button ${near ? "ready" : ""}`}
        title={label}
        aria-label={`${label}，还有 ${play.state.balls} 个，已收服 ${party} 个`}
        aria-expanded={chooser}
        disabled={!play.ready || play.busy}
        onClick={useBall}
      >
        <BallIcon />
        <span className="bird-count" aria-hidden="true">
          {play.state.balls}
        </span>
      </button>
    </span>
  );
}
