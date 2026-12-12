import { dismount, mountBird, mountStyle, useRideAvailable, useRidingBird } from "../player/birdMount";
import { useInputLayer } from "../navigation/inputLayers";
import { ResidentMemoryContent, useResidentMind } from "./mind";
import { ResidentChain } from "./ResidentChain";
import { ResidentCollaboration } from "./ResidentCollaboration";
import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { X, Hand, MessageCircle, House, Footprints, BookOpen, Unlock } from "lucide-react";
import { interestLabels, speciesProfiles, type IntelligenceStatus } from "@island/contracts";
import { isWildCatch } from "@island/world-core";
import { animalDetails, type AnimalSelection } from "./detailsStore";
import { agentById, playerAgent } from "./registry";
import { companionMode, setCompanionMode, useCompanionMode } from "./companionsStore";
import { notifyBirds } from "../birds/store";
import { useBirdSession } from "../birds/BirdSession";
import { personaFor } from "./personas";
import { featuresStatus, intelligenceStatus } from "../contentStore";
import { useStudy } from "../study/store";
import { menus } from "../navigation/store";
import {
  dialogue,
  useDialogue,
  useNpcChat,
  usePlayerChat,
} from "../dialogue/store";
import "./animal-details.css";

const Portrait = lazy(() => import("./AnimalPortrait"));
const actions: Record<string, string> = {
  none: "自在休息",
  sniff: "闻闻周围",
  rest: "正在休息",
  browse: "看看植物",
  drink: "在水边喝水",
  greet: "打个招呼",
  pet: "享受摸摸",
  // Reported while hurrying to, or taking part in, a discussion.
  walk: "正在赶路",
  discuss: "正在聊天",
};
class PortraitBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p className="animal-portrait-fallback">
        立体预览暂不可用，仍可查看档案。
      </p>
    ) : (
      this.props.children
    );
  }
}

/**
 * Home or follow, for a caught animal. One that follows walks with the
 * player wherever they go; sent home, it waits where it used to live until
 * called.
 */
/** The course entry's label: where the reader is in the book, once known. */
function courseLabel(course: { step: number; total: number } | null) {
  if (!course || course.step === 0) return "从头读《千字文》";
  if (course.step >= course.total) return "《千字文》读完啦";
  return `接着读《千字文》 ${course.step} / ${course.total}`;
}
function CompanionToggle({ animal }: { animal: AnimalSelection }) {
  const target = animal.companion!;
  const home = useCompanionMode(target) === "home";
  return (
    <button
      onClick={() => {
        setCompanionMode(target, home ? "follow" : "home");
        animalDetails.close();
        notifyBirds(
          home
            ? `${animal.name}${isWildCatch(target) ? "扑了扑翅膀，" : ""}跟上来了。`
            : `${animal.name}先回去等你，想它了再点「跟上」。`,
          "good",
        );
      }}
      aria-pressed={home}
    >
      {home ? <Footprints size={17} /> : <House size={17} />}
      {home ? "跟上" : "回家"}
    </button>
  );
}

/**
 * Letting a caught animal go. It asks first — a tap should not cost a
 * friend — and says what happens: the animal goes back to living where it
 * did, its ball is not returned, and it can be caught again.
 */
function ReleaseButton({ animal }: { animal: AnimalSelection }) {
  const target = animal.companion!;
  const play = useBirdSession();
  const [sure, setSure] = useState(false);
  if (!play) return null;
  const release = async () => {
    const pending = play.pending?.action;
    const done = pending
      ? !!(await play.retry()) && pending.op === "release" && pending.target === target
      : await play.letGo(target);
    if (done && animalDetails.selected === animal) animalDetails.close();
  };
  if (!sure)
    return (
      <button className="animal-release" onClick={() => setSure(true)}>
        <Unlock size={17} />
        放生
      </button>
    );
  return (
    <div className="animal-release-ask" role="group" aria-label={`放生${animal.name}`}>
      <p>
        放生后，{animal.name}回到原来的家，不再跟着你；精灵球不退回。以后还可以再收服。
      </p>
      <div>
        <button className="animal-release" onClick={() => void release()} disabled={!play.ready || play.busy}>
          {play.busy ? "正在确认…" : play.pending ? "确认上次操作" : "确定放生"}
        </button>
        <button
          onClick={() => setSure(false)}
          disabled={play.busy}
        >
          先不放
        </button>
      </div>
      {play.error && <p role="alert">{play.error}</p>}
    </div>
  );
}

function Details({ animal }: { animal: AnimalSelection }) {
  const mind = useResidentMind(animal.id);
  const displayName = mind.view?.config.name || animal.name;
  const [tab, setTab] = useState<"profile" | "history" | "model" | "collaboration">("profile");
  const [status, setStatus] = useState<IntelligenceStatus | null>(null);
  const [live, setLive] = useState(() => agentById(animal.id));
  const [feedback, setFeedback] = useState("");
  const panelRef = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const open = useDialogue(),
    npc = useNpcChat(),
    playerChat = usePlayerChat();
  const talking = !!open || !!npc || !!playerChat;
  const study = useStudy();
  useEffect(() => {
    void study.loadCourse();
  }, [study, study.canPractice]);
  const mount = useRidingBird();
  const canRide = useRideAvailable();
  const team = useBirdSession();
  const bird = animal.companion && isWildCatch(animal.companion) ? animal.companion : null;
  const canMountBird = bird && team?.ready && team.state.caught.includes(bird);
  let previewHint = "拖动预览，可以看看伙伴的另一面。";
  if (canMountBird) {
    previewHint = canRide
      ? (mountStyle(bird) === "glide" ? "骑上闪电鸟，可以沿开阔地面低飞。" : "骑上格斗闪电鸟，可以沿地面疾跑。")
      : "到室外开启化身行走，等场景就绪后就可以骑上伙伴。";
  }
  useInputLayer("profile", !talking, panelRef, animalDetails.close);
  useEffect(() => {
    let alive = true;
    void Promise.all([intelligenceStatus(), featuresStatus()]).then(
      ([next]) => {
        if (alive) setStatus(next);
      },
    );
    const timer = window.setInterval(() => setLive(agentById(animal.id)), 500);
    closeButton.current?.focus();
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [animal.id]);
  const profile = speciesProfiles[animal.species];
  const persona = personaFor(animal.id);
  const deepChat =
    !!status?.npc && !!persona && mind.view?.config.enabled !== false;
  const messages = animalDetails.history(animal.id);
  const traits =
    mind.view?.config.persona ?? persona?.persona ?? profile.persona;
  const talk = () => {
    const agent = agentById(animal.id);
    if (!agent) {
      setFeedback("这位伙伴已经离开这里，重新点选一下吧。");
      return;
    }
    const player = playerAgent();
    dialogue.requestTalk({
      ...agent,
      id: animal.id,
      distance: player ? Math.hypot(agent.x - player.x, agent.z - player.z) : 0,
    });
    animalDetails.close();
  };
  return (
    <aside
      className="animal-details"
      role="dialog"
      aria-label={`${animal.name}的伙伴档案`}
      ref={panelRef}
      tabIndex={-1}
      onKeyDown={e => e.stopPropagation()}
    >
      <header className="animal-details-heading">
        <div>
          <span className="animal-eyebrow">岛上的伙伴</span>
          <h2>{displayName}</h2>
          <p>
            {profile.label} · {interestLabels[animal.prefer]}
          </p>
        </div>
        <button
          ref={closeButton}
          className="animal-close"
          aria-label="关闭伙伴档案"
          onClick={animalDetails.close}
        >
          <X size={22} />
        </button>
      </header>
      <div className="animal-portrait" aria-label={`${animal.name}的立体造型`}>
        <PortraitBoundary>
          <Suspense
            fallback={
              <p className="animal-portrait-fallback">伙伴正在转过身来…</p>
            }
          >
            <Portrait species={animal.species} />
          </Suspense>
        </PortraitBoundary>
        <span className="animal-state">
          {actions[live?.action ?? "none"] ?? "在岛上活动"}
        </span>
      </div>
      <div className="animal-actions">
        <button
          onClick={() => {
            animal.pet?.();
            setFeedback(`${animal.name}收到了你的摸摸。`);
          }}
          disabled={talking || !animal.pet}
        >
          <Hand size={17} />
          摸摸
        </button>
        <button className="animal-action-talk" onClick={talk} disabled={talking || !live}>
          <MessageCircle size={17} />
          说说话
        </button>
        {study.canPractice && animal.pet && (
          <button
            className="animal-action-study"
            disabled={talking || study.pending}
            onClick={() => study.practice(
              { animalId: animal.id, name: displayName, species: animal.species },
              () => animalDetails.selected === animal && !dialogue.open &&
                !dialogue.npc && !dialogue.playerChat && !menus.panel,
              animalDetails.close,
              setFeedback,
            )}
          >
            <BookOpen size={17} />
            学一学
          </button>
        )}
        {study.canPractice && animal.pet && (
          <button
            className="animal-action-study"
            disabled={talking || study.pending}
            onClick={() => study.readCourse(
              { animalId: animal.id, name: displayName, species: animal.species },
              () => animalDetails.selected === animal && !dialogue.open &&
                !dialogue.npc && !dialogue.playerChat && !menus.panel,
              animalDetails.close,
              setFeedback,
            )}
          >
            <BookOpen size={17} />
            {courseLabel(study.course)}
          </button>
        )}
        {canMountBird && (
          <button disabled={!canRide || talking || team.busy || !!team.pending} onClick={() => {
            if (mount === bird) dismount();
            else {
              const reason = mountBird(bird);
              if (reason) { setFeedback(reason); return; }
            }
            animalDetails.close();
          }}>{mount === bird ? "下来" : "骑上"}</button>
        )}
        {animal.companion && <CompanionToggle animal={animal} />}
        {animal.companion && <ReleaseButton animal={animal} />}
      </div>
      <p className="animal-feedback" role="status">
        {feedback || previewHint}
      </p>
      <nav className="animal-tabs" aria-label="伙伴档案栏目">
        {(
          [
            ["profile", "属性与能力"],
            ["history", "对话记录"],
            ["model", "角色与模型"],
            ["collaboration", "协同"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="animal-details-body">
        {tab === "collaboration" && <ResidentCollaboration agentId={animal.id} name={displayName} />}
        {tab === "profile" && (
          <>
            <section>
              <h3>认识我</h3>
              <dl>
                <div>
                  <dt>性格设定</dt>
                  <dd>{traits.temperament}</dd>
                </div>
                <div>
                  <dt>说话风格</dt>
                  <dd>{traits.speechStyle}</dd>
                </div>
                <div>
                  <dt>爱去的地方</dt>
                  <dd>{interestLabels[animal.prefer]}</dd>
                </div>
              </dl>
            </section>
            <section>
              <h3>我现在会做什么</h3>
              <ul className="animal-abilities">
                <li>
                  <strong>散步与探索</strong>
                  <span>在自己的活动范围里走走看看。</span>
                </li>
                <li>
                  <strong>回应摸摸</strong>
                  <span>用动作和爱心回应你；叫声遵循动物声音开关。</span>
                </li>
                {animal.companion ? (
                  <li>
                    <strong>一直跟着你</strong>
                    <span>
                      你走到哪儿，它就跟到哪儿；
                      {isWildCatch(animal.companion)
                        ? "被石头和树挡住时会飞过来。"
                        : "被落下时会跑着追上来。"}
                      想让它等在原地，点「回家」；想让它回自己的家，点「放生」。
                    </span>
                  </li>
                ) : (
                  <li>
                    <strong>跟你走一小段</strong>
                    <span>靠近时，有机会跟着你散步。</span>
                  </li>
                )}
                {animal.prefer === "water" && (
                  <li>
                    <strong>到水边喝水</strong>
                    <span>寻找水边，低下头来喝水。</span>
                  </li>
                )}
                {animal.prefer === "bench" && (
                  <li>
                    <strong>找地方休息</strong>
                    <span>走到喜欢的长椅附近歇一歇。</span>
                  </li>
                )}
                {profile.behavior.browse === animal.prefer && (
                  <li>
                    <strong>看看植物</strong>
                    <span>走向喜欢的植物，低头或探身观察。</span>
                  </li>
                )}
                <li>
                  <strong>日常对话</strong>
                  <span>打招呼、聊一聊岛上的小事。</span>
                </li>
                <li>
                  <strong>
                    智能对话{" "}
                    <small>
                      {deepChat ? "已开启" : status ? "暂未开启" : "读取中"}
                    </small>
                  </strong>
                  <span>
                    {deepChat
                      ? "在对话里选“再多聊聊”，可以继续提问。"
                      : "启用后可由大模型回答更多问题。"}
                  </span>
                </li>
              </ul>
            </section>
          </>
        )}
        {tab === "history" && (
          <section>
            <h3>这次在岛上聊过的话</h3>
            <p className="animal-note">
              只显示本次会话已记录的内容，最多保留最近 40
              条。刷新、退出账号或切换家园后清空。
            </p>
            {messages.length ? (
              <>
                <ol className="animal-history">
                  {messages.map((m, i) => (
                    <li key={i} className={m.role}>
                      <span>
                        {m.role === "user" ? "我" : animal.name} ·{" "}
                        {m.source === "ai" ? "智能对话" : "日常对话"}
                      </span>
                      <p>{m.text}</p>
                    </li>
                  ))}
                </ol>
                <button
                  className="animal-clear"
                  onClick={() => animalDetails.clearHistory(animal.id)}
                >
                  清空这份记录
                </button>
              </>
            ) : (
              <p className="animal-empty">
                还没有记录。点“说说话”，打个招呼吧。
              </p>
            )}
          </section>
        )}
        {tab === "model" && (
          <>
            <ResidentMemoryContent mind={mind} />
            <ResidentChain />
          </>
        )}
      </div>
    </aside>
  );
}

export default function AnimalDetails({ scope }: { scope: string }) {
  useSyncExternalStore(animalDetails.subscribe, animalDetails.getVersion);
  useEffect(() => {
    animalDetails.bind(scope);
    dialogue.close();
    dialogue.closeNpc();
    return () => {
      if (animalDetails.scope === scope) {
        animalDetails.bind(null);
        dialogue.close();
        dialogue.closeNpc();
      }
    };
  }, [scope]);
  const selected = animalDetails.selected;
  if (!selected || animalDetails.scope !== scope) return null;
  return <Details key={selected.id} animal={selected} />;
}
