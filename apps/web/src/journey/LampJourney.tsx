import {
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  ChevronLeft,
  Glasses,
  Lightbulb,
  RotateCcw,
  Sprout,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { saveCreationSchema, type CreationDefinition } from "@island/contracts";
import { useHomeSession } from "../HomeSession";
import {
  IslandGuideContext,
  IslandGuideControls,
} from "../companion/IslandGuide";
import { creationPlacementPath } from "../creations/travel";
import { api, RequestError } from "../api";
import { paths } from "../routes";
import {
  advance,
  book,
  chapter,
  found,
  guideView,
  initial,
  lampRequest,
  restore,
  stages,
  steps,
  swatches,
  verses,
  type Action,
  type Journey,
} from "./journey";
import { landscape } from "./landscape";
import "./journey.css";

const short = ["来信", "寻句", "做灯", "试路", "到家"];
const tips = [
  "小狐狸从很远的地方来。去书屋翻一翻《论语》，找找和来信有关的那一句。",
  "找两个线索。先找表示朋友的字，再找表示来到这里的字。",
  "三种颜色都可以。切到夜晚预览，看看你选的颜色还认得出来吗？",
  "先选一个试试。在小狐狸做决定的地方，能看见你放的灯吗？",
  "只挪动灯，颜色和小狐狸站的位置都不变。这样就能比较灯位的影响。",
  "先找朋友第一次犹豫的地方，再看他能不能见到灯。你也可以把做好的灯摆到自己家。",
];
const feedback = [
  "这句在说学习和练习。来信里，谁要到你家？",
  "朋友从远方来，多让人高兴呀。我们给他做一盏引路灯吧。",
  "这句在说不被理解时的心情。再看看哪句说到了来访。",
];
export default function LampJourney() {
  const { world } = useHomeSession();
  const owner =
    world.user && world.user.provider !== "guest" ? world.user.id : null;
  const scope =
    "island:lamp:v1:" +
    [owner ?? "local", world.record?.id ?? "draft"].join(":");
  return (
    <Story key={scope} storage={scope} canSave={!!owner && !!world.record} />
  );
}
function Story({ storage, canSave }: { storage: string; canSave: boolean }) {
  const navigate = useNavigate();
  const guide = useContext(IslandGuideContext);
  const stream = guide?.stream;
  const [s, set] = useState<Journey>(() => {
    try {
      return restore(sessionStorage.getItem(storage));
    } catch {
      return initial;
    }
  });
  const [help, hint] = useState(false),
    [retry, explain] = useState(false);
  const heading = useRef<HTMLElement>(null);
  const [busy, lock] = useState(false),
    [error, fail] = useState("");
  const inFlight = useRef(false),
    live = useRef(true);
  const at = s.at,
    lit = s.spot === 1,
    color = swatches[s.color]!.name;
  const view = useMemo(() => {
    const current = guideView(s);
    if (!help) return current;
    return {
      ...current,
      hint:
        found(s) && at === 1
          ? "把书里的欢迎变成一个行动。让朋友在天黑后也找得到你。"
          : tips[at]!,
    };
  }, [s, help, at]);
  useEffect(() => {
    if (!help) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") hint(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [help]);
  const art = useMemo(() => landscape(s), [s]);
  useLayoutEffect(() => {
    stream?.emit({ type: "journey.changed", view });
    return () => stream?.emit({ type: "journey.changed", view: null });
  }, [view, stream]);
  useLayoutEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(storage, JSON.stringify(s));
    } catch {
      /* In-memory play remains available. */
    }
  }, [s, storage]);
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.parentElement?.scrollTo(0, 0);
  }, [at]);
  const pending = storage + ":save";
  function act(a: Action) {
    if (inFlight.current) return;
    if (
      a === "restart" &&
      at > 0 &&
      at !== 5 &&
      !window.confirm("从来信重新开始？这次的试走进度会清除。")
    )
      return;
    if (a === "restart") {
      try {
        if (
          sessionStorage.getItem(pending) &&
          !window.confirm(
            "上次保存还没确认。重新开始会放弃重试，已经保存的作品会留在背包里。",
          )
        )
          return;
        sessionStorage.removeItem(pending);
      } catch {}
    }
    hint(false);
    explain(typeof a === "object" && "confirm" in a && a.confirm === 0);
    fail("");
    set((old) => advance(old, a));
  }
  async function save() {
    if (!canSave || at !== 5 || inFlight.current) return;
    inFlight.current = true;
    lock(true);
    fail("");
    try {
      // Persist the exact request before sending. A lost response or reload can retry safely.
      const raw = sessionStorage.getItem(pending);
      const request = raw
        ? saveCreationSchema.parse(JSON.parse(raw))
        : lampRequest(s.color);
      sessionStorage.setItem(pending, JSON.stringify(request));
      const item = await api<CreationDefinition>("/creations", {
        method: "POST",
        body: JSON.stringify(request),
      });
      if (!live.current) return;
      sessionStorage.removeItem(pending);
      sessionStorage.removeItem(storage);
      await navigate(creationPlacementPath(item), { replace: true });
    } catch (e) {
      if (!live.current) return;
      if (e instanceof RequestError && e.status >= 400 && e.status < 500) {
        try {
          sessionStorage.removeItem(pending);
        } catch {}
      }
      fail(
        e instanceof RequestError
          ? e.message
          : "保存未确认，请允许本地存储并重试。",
      );
    } finally {
      inFlight.current = false;
      if (live.current) lock(false);
    }
  }
  const next = (a: Action, label: string) => (
    <button className="action" onClick={() => act(a)} disabled={busy}>
      {label}
      <ArrowRight />
    </button>
  );
  const copy = (
    place: string,
    title: string,
    content: ReactNode,
    actions: ReactNode,
  ) => (
    <div className="copy">
      <div className="kicker">{place}</div>
      <h2>{title}</h2>
      <p>{content}</p>
      {actions}
    </div>
  );
  let scene: ReactNode;
  switch (at) {
    case 0:
      scene = (
        <div className="copy">
          <div className="kicker">小狐狸的来信　·　傍晚</div>
          <h1>
            给远方的朋友
            <br />
            <span className="gold">留一盏灯</span>
          </h1>
          <p>
            “我第一次来你家。天黑以后，
            <br />
            走到岔路口，我该往哪边走呀？”
          </p>
          {next("go", "去林间书屋")}
          <small className="footnote">
            约 3 分钟　·　可以独自玩，也可以和眼镜一起玩
          </small>
        </div>
      );
      break;
    case 1:
      scene = (
        <article className="sheet">
          <div className="kicker">林间书屋　/　第 1 页</div>
          <h2>{book.title}</h2>
          {verses.map((v, i) => (
            <button
              key={v}
              className={"verse serif" + (s.verse === i ? " chosen" : "")}
              onClick={() => act({ verse: i })}
              aria-pressed={s.verse === i}
            >
              {v}
            </button>
          ))}
          <div className="result" aria-live="polite">
            {s.verse === null
              ? "点选一句，回应小狐狸的来信。"
              : feedback[s.verse]}
          </div>
          {found(s) && next("make", "去做一盏灯")}
        </article>
      );
      break;
    case 2:
      scene = copy(
        "物品工坊　/　" + (s.night ? "夜晚" : "白天") + "预览",
        "做一盏迎客灯",
        "挑个颜色，让小狐狸认得你的灯。",
        <>
          <div className="options">
            {swatches.map((c, i) => (
              <button
                key={c.color}
                aria-pressed={i === s.color}
                className="swatch"
                onClick={() => act({ color: i })}
              >
                <i style={{ background: c.color }} />
                {c.name}
              </button>
            ))}
          </div>
          <div className="group">
            {s.previewed ? (
              <>
                {next("home", "带回主岛")}
                <button className="secondary" onClick={() => act("night")}>
                  {s.night ? "换回白天" : "看看夜晚"}
                </button>
              </>
            ) : (
              next("night", "看看夜晚")
            )}
          </div>
        </>,
      );
      break;
    case 3:
      scene = (
        <>
          {copy(
            "主岛　/　摆放预览",
            "灯要放在哪里？",
            "小狐狸从下方走来，要走右边那条路。先猜猜，在哪儿放灯能让他选对路？",
            s.spot === null ? (
              <small>点地图上的任意一个灯位</small>
            ) : (
              next("see", "换到小狐狸的视角")
            ),
          )}
          <button
            className="pin door"
            aria-pressed={s.spot === 0}
            onClick={() => act({ spot: 0 })}
          >
            <b>A</b>家门口
          </button>
          <button
            className="pin fork"
            aria-pressed={lit}
            onClick={() => act({ spot: 1 })}
          >
            <b>B</b>右边路口
          </button>
        </>
      );
      break;
    case 4:
      scene = copy(
        "小狐狸的视角　/　" + (lit ? "B · 右边路口" : "A · 家门口"),
        lit ? "“我看见灯了！”" : "“灯藏在哪里？”",
        lit
          ? "“右边那盏灯是" + color + "的，我认得！”"
          : "“树挡着房子。站在这里，我还看不见你家门口。”",
        s.compared ? (
          <>
            <div className="options">
              <button className="secondary" onClick={() => act({ confirm: 0 })}>
                放在家门口
              </button>
              <button className="secondary" onClick={() => act({ confirm: 1 })}>
                放在右边路口
              </button>
            </div>
            <small className="footnote" role="status">
              {retry
                ? "门前亮了，但树挡住了灯。让他在转弯前就看见光吧。"
                : "两处都试过了。你决定把灯留在哪儿？"}
            </small>
          </>
        ) : (
          next("compare", lit ? "再试试家门口" : "再试试右边路口")
        ),
      );
      break;
    default:
      scene = copy(
        "主岛　/　小狐狸到了",
        "“我找到你家啦！”",
        <>
          <span className="gold serif">{verses[s.verse!]}</span>
          <br />
          {s.first === 0
            ? "你把灯从门前移到了路口。"
            : "你先选了路口，又试过了门前。"}
          <br />
          小狐狸转弯前，就看到了那盏{color}的灯。
        </>,
        <>
          <div className="group">
            {canSave ? (
              <button className="action" disabled={busy} onClick={save}>
                {busy ? "正在保存…" : error ? "重试保存" : "保存迎客灯，去摆放"}
                <ArrowRight />
              </button>
            ) : (
              <Link className="action" to={paths.island}>
                回到主岛
                <ArrowRight />
              </Link>
            )}
            <button
              className="secondary"
              disabled={busy}
              onClick={() => act("restart")}
            >
              再走一遍
            </button>
          </div>
          <small className="footnote">
            {canSave
              ? "保存后会放进背包。回到主岛选好位置，再确认摆放。"
              : "已完成试玩。登录并打开自己的家园后，可以把灯保存到背包。"}
          </small>
          {error && <div role="alert">{error}</div>}
        </>,
      );
  }
  return (
    <div className="lamp-story">
      <header>
        <Link className="row serif" to={paths.island} aria-label="返回主岛">
          <Sprout className="logo" />
          心灵家园
        </Link>
        <nav aria-label="旅程进度">
          {steps.map((t, i) => (
            <span
              key={t}
              className={
                i === chapter(s) ? "current" : i < chapter(s) ? "past" : ""
              }
              aria-current={i === chapter(s) ? "step" : undefined}
            >
              <i>{i < chapter(s) ? "✓" : i + 1}</i>
              <span className="full">{t}</span>
              <span className="short">{short[i]}</span>
            </span>
          ))}
        </nav>
        <div className="row">
          <IslandGuideControls />
          <button
            className="quiet"
            onClick={() => act("restart")}
            disabled={busy}
            aria-label="重新开始"
          >
            <RotateCcw />
            <span>重新开始</span>
          </button>
          <Link to={paths.island} aria-label="退出旅程">
            <X />
          </Link>
        </div>
      </header>
      <main
        ref={heading}
        tabIndex={-1}
        aria-label={steps[chapter(s)]}
        className={"stage lamp-" + stages[at]}
      >
        <img className="art" aria-hidden alt="" src={art} />
        <div className="shade" />
        {at > 0 && at < 5 && (
          <button className="quiet back" onClick={() => act("back")}>
            <ChevronLeft />
            上一步
          </button>
        )}
        {scene}
      </main>
      <footer className="hud">
        <div className="lens">
          <Glasses />
          <div>
            <b>小墨书童</b>
            <small>
              {guide?.notice || (guide?.active ? "已开启跟随" : "随行提示")}
            </small>
          </div>
        </div>
        <div className="line" aria-live="polite">
          {view.hint}
          {help && guide?.active && (
            <small className="footnote">
              想继续聊？在眼镜的岛上向导里选「开始对话」。
            </small>
          )}
        </div>
        <button
          className="ask"
          aria-expanded={help}
          onClick={() => hint(!help)}
        >
          <Lightbulb />
          {help ? "收起提示" : "给我提示"}
        </button>
      </footer>
    </div>
  );
}
