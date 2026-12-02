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
import { speciesProfiles, type IntelligenceStatus } from "@island/contracts";
import { isWildCatch } from "@island/world-core";
import { animalDetails, type AnimalSelection } from "./detailsStore";
import { agentById, playerAgent } from "./registry";
import { companionMode, setCompanionMode, useCompanionMode } from "./companionsStore";
import { birdRuntime, notifyBirds } from "../birds/store";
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
const interests = {
  water: "池塘与水边",
  flower: "花丛",
  tree: "树荫",
  bench: "长椅",
  grass: "草地",
};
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
function CompanionToggle({ animal }: { animal: AnimalSelection }) {
  const target = animal.companion!;
  const home = useCompanionMode(target) === "home";
  return (
    <button
      onClick={() => {
        if (home && !playerAgent()) {
          notifyBirds("先点一下脚印按钮、选好形象，它才认得该跟上谁。", "warn");
          return;
        }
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
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const release = () => {
    const letGo = birdRuntime.release;
    if (!letGo) {
      setProblem("现在不能放生，回到主岛再试一次。");
      return;
    }
    setBusy(true);
    setProblem("");
    void letGo(target).then((done) => {
      setBusy(false);
      // Done: the card closes on an animal that is no longer a companion.
      // Not done: the ball control has said why; the question stays.
      if (done) animalDetails.close();
      else setSure(false);
    });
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
        <button className="animal-release" onClick={release} disabled={busy}>
          {busy ? "正在放生…" : "确定放生"}
        </button>
        <button
          onClick={() => {
            setSure(false);
            setProblem("");
          }}
          disabled={busy}
        >
          先不放
        </button>
      </div>
      {problem && <p role="alert">{problem}</p>}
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
  const closeButton = useRef<HTMLButtonElement>(null);
  const open = useDialogue(),
    npc = useNpcChat(),
    playerChat = usePlayerChat();
  const talking = !!open || !!npc || !!playerChat;
  const study = useStudy();
  useEffect(() => {
    let alive = true;
    void Promise.all([intelligenceStatus(), featuresStatus()]).then(
      ([next]) => {
        if (alive) setStatus(next);
      },
    );
    const timer = window.setInterval(() => setLive(agentById(animal.id)), 500);
    closeButton.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !dialogue.open && !dialogue.npc)
        animalDetails.close();
    };
    window.addEventListener("keydown", key);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("keydown", key);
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
      onKeyDown={(e) => {
        if (e.key === "Escape" && !talking) animalDetails.close();
        e.stopPropagation();
      }}
    >
      <header className="animal-details-heading">
        <div>
          <span className="animal-eyebrow">岛上的伙伴</span>
          <h2>{displayName}</h2>
          <p>
            {profile.label} · {interests[animal.prefer]}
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
            animal.pet();
            setFeedback(`${animal.name}收到了你的摸摸。`);
          }}
          disabled={talking}
        >
          <Hand size={17} />
          摸摸
        </button>
        <button className="animal-action-talk" onClick={talk} disabled={talking}>
          <MessageCircle size={17} />
          说说话
        </button>
        {study.canPractice && (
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
        {animal.companion && <CompanionToggle animal={animal} />}
        {animal.companion && <ReleaseButton animal={animal} />}
      </div>
      <p className="animal-feedback" role="status">
        {feedback || "拖动预览，可以看看伙伴的另一面。"}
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
                  <dd>{interests[animal.prefer]}</dd>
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
