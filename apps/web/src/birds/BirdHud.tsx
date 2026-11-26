import { useEffect, useState } from "react";
import { wildBirdIds, type WildBird } from "@island/contracts";
import { birdInRange, birdResting } from "@island/world-core";
import { playerAgent } from "../animals/registry";
import { featuresStatus } from "../contentStore";
import { useHomeSession } from "../HomeSession";
import { menus } from "../navigation/store";
import "./birds.css";
import { birdRuntime, notifyBirds, useBirds, wildBirdNames, type BirdNotice } from "./store";
import { useBirdPlay } from "./useBirdPlay";

/** Where "go and look" sets the player down: inside the throwing area, off the bird's own path. */
const LOOK = {
  zapdos: { x: -3, z: -76, faceX: -10, faceZ: -79 },
  fighter: { x: 20, z: 80, faceX: 20, faceZ: 69 },
} as const;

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
 * left, throws one at whichever bird the player is close to (or says why it
 * cannot), and otherwise offers to take the player to a bird. Everything that
 * happens is said in words as well as shown.
 */
export function BirdHud() {
  const { world, walking, avatar } = useHomeSession();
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

  const [near, setNear] = useState<WildBird | null>(null);
  useEffect(() => {
    const update = () => {
      const player = playerAgent();
      setNear(
        player
          ? (wildBirdIds.find(
              (b) =>
                !birdRuntime.state.caught[b] &&
                birdRuntime.poses[b] &&
                birdInRange(b, player),
            ) ?? null)
          : null,
      );
    };
    update();
    const timer = setInterval(update, 150);
    return () => clearInterval(timer);
  }, []);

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
    const { throws, caught } = birdRuntime.state;
    if (caught.zapdos && caught.fighter) return;
    if (throws.zapdos + throws.fighter > 0) return;
    const timer = setTimeout(
      () =>
        notifyBirds(
          "岛上来了两只鸟：山顶的闪电鸟，和风眠草地上红色的格斗闪电鸟。走近它们，点精灵球（或按 Q）。",
        ),
      2500,
    );
    return () => clearTimeout(timer);
  }, [ready]);

  const throwAt = (bird: WildBird) => {
    setChooser(false);
    void play.throwBall(bird);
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
    if (play.state.balls <= 0)
      notifyBirds(
        play.giftReady ? "今天还有一个精灵球可以领，打开精灵球菜单领一个吧。" : "手里没有精灵球了。明天的精灵球会送来。",
        "warn",
      );
    else if (birdResting(play.state, Date.now() + birds.serverOffset))
      notifyBirds("它刚躲开一个球，缓几秒再投。");
    else void play.throwBall(near);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() !== "q" || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable))
      return;
    if (near && !play.pending) throwAt(near);
  };
  // Keys change with the bird in range; the handler reads the latest through it.
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, play.pending]);
  const go = (bird: WildBird) => {
    setChooser(false);
    if (!walking || !avatar) {
      notifyBirds("先点一下脚印按钮、选好形象，用化身走近它们。");
      return;
    }
    const spot = LOOK[bird];
    // The island's own "go there": the view glides over and the avatar is set down facing the bird.
    menus.actions?.().visit?.(spot.x, spot.z, spot.faceX, spot.faceZ);
  };
  const claim = () => {
    setChooser(false);
    void play.claim();
  };

  if (!enabled) return null;
  const label = near ? `向${wildBirdNames[near]}投精灵球（Q）` : "精灵球";
  const wild = wildBirdIds.filter((b) => !birds.state.caught[b]);
  return (
    <span className="bird-hud">
      {shown && (
        <div key={shown.id} className={`bird-note bird-note-${shown.tone}`} role="status">
          {shown.text}
        </div>
      )}
      {chooser && (
        <div className="bird-chooser" role="menu" aria-label="精灵球">
          <strong>去哪儿找它们？</strong>
          {wild.map((b) => (
            <button key={b} role="menuitem" onClick={() => go(b)}>
              {b === "zapdos" ? "山顶的闪电鸟" : "风眠草地的格斗闪电鸟"}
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
        aria-label={`${label}，还有 ${play.state.balls} 个`}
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
