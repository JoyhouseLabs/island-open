import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  Backpack as BagIcon,
  Map,
  Hammer,
  PawPrint,
  Menu,
  X,
  MapPin,
  type LucideIcon,
} from "lucide-react";
import { learningReturnSchema, sceneRegistry } from "@island/contracts";
import { taskGoalCount, wildBirdHomes } from "@island/world-core";
import { animalDetails, animalInspectors } from "../animals/detailsStore";
import { useCaughtTeam } from "../animals/useCaughtTeam";
import { useContentFeed } from "../contentStore";
import { allAgents } from "../animals/registry";
import { useGrowth } from "../progress/store";
import GrowthProfile from "../progress/GrowthProfile";
import { playerAction } from "../player/actions";
import { learningTravel, rememberReturn } from "../learning/travel";
import { PackDestinations } from "./PackDestinations";
import { paths } from "../routes";
import { topInputLayer, useInputLayer } from "./inputLayers";
import Backpack, { type BagContext } from "./Backpack";
import { menus, useMenuPanel, type MenuPanel, type SceneActivity } from "./store";
import { dockOrder, dockPanelsOf, panelNames, type DockPanel } from "./dock";
import { IslandGuide, useIslandGuide, type MapIdea } from "./IslandGuide";
import "./navigation.css";

const icons: Record<DockPanel, LucideIcon> = {
  map: Map,
  bag: BagIcon,
  build: Hammer,
  partners: PawPrint,
  more: Menu,
};
const announcement = (panel: Exclude<MenuPanel, null>) => panelNames[panel];
export default function GameNavigation({
  context,
  visitBase,
  extraPlaces = [],
}: {
  context: BagContext;
  visitBase?: { id: string; token: string };
  extraPlaces?: { id: string; name: string }[];
}) {
  const panel = useMenuPanel(),
    location = useLocation(),
    navigate = useNavigate();
  const ref = useRef<HTMLElement>(null);
  const [mapView, setMapView] = useState<"places" | "activities">("places");
  const [departing, setDeparting] = useState(false);
  const [notice, setNotice] = useState("");
  const [agents, setAgents] = useState(allAgents);
  const { state, tasks, progress } = useGrowth();
  const c = context;
  const team = useCaughtTeam();
  const guide = useIslandGuide(c.visiting || c.scene === "learning" ? null : `${c.userId ?? "local"}:${c.homeId ?? c.seed ?? "home"}`, !!c.userId, location.pathname + location.search);
  const welcomeActivity = guide.last?.id !== "welcomeLamp" && guide.last
    ? guide.last
    : guide.available.find(idea => idea.id === "lamp");
  const feed = useContentFeed();
  const places = extraPlaces.length ? extraPlaces : (feed?.places ?? []);
  const actions = menus.actions?.();
  // What this scene can do, then the entries every scene shares.
  const activities = menus.activities?.() ?? [];
  const panels = dockPanelsOf(c.scene);
  const onDock = (id: DockPanel) => panels.includes(id);
  const waiting = departing || !!actions?.loading;
  useInputLayer("menu", !!panel, ref, () => menus.open(panel === "growth" ? "more" : null));
  const nextGoal = tasks.find(task => !state.done[task.id]);
  useLayoutEffect(() => {
    menus.open(null);
    setMapView("places");
    setNotice("");
  }, [location.pathname, c.userId]);
  useEffect(() => {
    document.body.classList.toggle("has-game-nav", !c.compact);
    return () => document.body.classList.remove("has-game-nav");
  }, [c.compact]);
  useEffect(() => {
    document.body.classList.toggle("game-menu-open", !!panel);
    if (!panel) return;
    setAgents(allAgents());
    const timer = window.setInterval(() => setAgents(allAgents()), 750);
    return () => {
      clearInterval(timer);
      document.body.classList.remove("game-menu-open");
    };
  }, [panel]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (waiting || topInputLayer() || menus.panel || e.isComposing || e.ctrlKey ||
          e.metaKey || e.altKey || e.repeat) return;
      if (e.key.toLowerCase() === "b" &&
          !(e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable=true]") &&
          !document.querySelector('.shop-shade,[aria-modal="true"]')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        menus.open("bag");
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [waiting]);
  const go = async (path: string) => {
    if (waiting) return;
    const active = menus.actions?.();
    if (active?.blocked) {
      setNotice(active.blocked);
      return;
    }
    menus.open(null);
    if (path === location.pathname + location.search) return;
    setDeparting(true);
    try {
      if (active?.travel) await active.travel(path);
      else await navigate(path);
    } catch {
      menus.open("map");
      setNotice("这次没能出发，请再试一次。");
    } finally {
      setDeparting(false);
    }
  };
  const run = (fn?: () => void) => {
    if (!fn) return;
    if (actions?.blocked) {
      setNotice(actions.blocked);
      return;
    }
    menus.open(null);
    fn();
  };
  // A scene's own activity runs as the scene decides. Whether now is the
  // moment for it is the scene's to say (`disabled`, `reason`), not the
  // rule that holds what the shared panels start.
  const act = (activity: SceneActivity) => {
    setNotice("");
    menus.open(null);
    activity.run?.();
  };
  const launch = (idea: MapIdea) => {
    if (actions?.blocked || waiting) {
      setNotice(actions?.blocked ?? "正在切换场景…");
      return;
    }
    const visit = menus.actions?.().visit;
    if (idea.id === "bird" && c.scene === "island") {
      if (!visit) {
        setNotice("主岛正在加载，等一下就可以去山顶。");
        return;
      }
      const { x, z } = wildBirdHomes.zapdos;
      guide.remember(idea.id);
      run(() => visit(x + 4, z + 4, x, z));
      return;
    }
    if (idea.id === "geometry" && !menus.actions?.().blocked) {
      const scene = sceneRegistry.find((entry) => entry.id === c.scene)?.id ?? "island";
      const player = learningTravel.current;
      const position = player?.scene === scene ? { x: player.x, z: player.z, yaw: player.yaw } : null;
      const context = { worldId: c.homeId ?? null, scene, position };
      const parsed = learningReturnSchema.safeParse(context);
      rememberReturn(parsed.success ? parsed.data : { ...context, position: null }, c.userId);
    }
    guide.remember(idea.id);
    void go(idea.path);
  };
  const marker = (scene: string) => scene === guide.selected?.scene && (
    <small className="island-guide-marker"><MapPin size={14} aria-hidden="true" /> 已标记</small>
  );
  const openWorkshop = () => {
    if (actions?.workshop) run(actions.workshop);
    else go("/library?workshop=lamp");
  };
  const bag = (tab: "materials" | "furniture" | "blueprints" | "creations") =>
    menus.open("bag", tab);
  const name =
    sceneRegistry.find((s) => s.id === c.scene)?.name ??
    (c.scene === "wilderness" ? "外围探索" : "当前场景");
  return (
    <>
      {actions?.activityAnchor && !panel && welcomeActivity && createPortal(
        <div className="home-invitations">
          <button className="home-journey" disabled={waiting} onClick={() => void go(paths.lamp)}>
            <small>小墨带我玩 · 约 3 分钟</small>
            <strong>给远方的朋友留一盏灯</strong>
          </button>
          <button className="home-activity" disabled={waiting} onClick={() => launch(welcomeActivity)}>
            <small>{guide.last === welcomeActivity ? "继续上次活动" : "一起去林间书屋"}</small>
            <strong>{welcomeActivity.name}</strong>
          </button>
        </div>, actions.activityAnchor)}
      {departing && <div className="nav-travel-status" role="status">正在前往目的地…</div>}
      {c.compact ? (
        <button
          disabled={waiting}
          className="compact-backpack"
          onClick={() => menus.toggle("bag")}
          aria-expanded={panel === "bag"}
        >
          <BagIcon size={19} />
          背包
        </button>
      ) : (
        <nav className="game-nav" aria-label="全场景主菜单">
          {activities.map((activity) => {
            const Icon = activity.icon;
            // A toggle says whether what it opens is open.
            const toggle = !!activity.panel || activity.on !== undefined;
            const open = activity.panel ? panel === activity.panel : activity.on;
            return (
              <button
                key={activity.id}
                disabled={waiting || !!activity.disabled}
                title={activity.reason || activity.hint || undefined}
                aria-label={
                  activity.hint ? `${activity.label} · ${activity.hint}` : undefined
                }
                aria-expanded={toggle ? !!open : undefined}
                className={`${open ? "selected" : ""}${activity.badge === undefined ? "" : " has-badge"}`}
                onClick={() => {
                  if (activity.panel) menus.toggle(activity.panel);
                  else act(activity);
                }}
              >
                <Icon size={21} />
                <span>{activity.label}</span>
                {activity.badge !== undefined && (
                  <small className="game-nav-badge">{activity.badge}</small>
                )}
              </button>
            );
          })}
          {panels.map((id) => {
            const Icon = icons[id];
            return (
              <button
                key={id}
                disabled={waiting}
                aria-expanded={panel === id}
                className={`${panel === id ? "selected" : ""}${id === "map" && guide.selected ? " has-map-target" : ""}`}
                onClick={() => {
                  setNotice("");
                  if (id === "map") setMapView("places");
                  menus.toggle(id);
                }}
              >
                <Icon size={21} />
                <span>{panelNames[id]}</span>
              </button>
            );
          })}
        </nav>
      )}
      {panel && (
        <div
          className="game-menu-shade"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) menus.open(null);
          }}
        >
          <section
            className="game-menu"
            ref={ref}
            onKeyDown={e => e.stopPropagation()}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={announcement(panel)}
          >
            <header>
              <div>
                <span>
                  {c.visiting ? "参观中" : "我的家园"} · {name}
                </span>
                <h2>
                  {panel === "bag"
                    ? "我的背包"
                    : panelNames[panel]}
                </h2>
              </div>
              <button aria-label="关闭菜单" onClick={() => menus.open(null)}>
                <X size={22} />
              </button>
            </header>
            {notice && <p role="status">{notice}</p>}
            {panel === "library" && <div ref={actions?.libraryPanelRef} />}
            {panel === "bag" && (
              <Backpack
                key={`${c.userId}:${c.homeId ?? "own"}`}
                context={c}
                go={go}
              />
            )}
            {panel === "map" && (
              <>
                {c.visiting ? <p className="nav-note">你正在参观朋友的家园。</p> : (
                  <div className="nav-tabs" role="group" aria-label="地图内容">
                    <button aria-pressed={mapView === "places"} onClick={() => setMapView("places")}>去哪里</button>
                    <button aria-pressed={mapView === "activities"} onClick={() => setMapView("activities")}>做什么</button>
                  </div>
                )}
                {!c.visiting && mapView === "activities" ? <IslandGuide {...guide} launch={launch} scene={c.scene} /> : (
                <div className="nav-grid">
                  {!c.visiting && <button onClick={() => go(paths.wilderness)} aria-current={c.scene === "wilderness" ? "location" : undefined}>
                    外围探索<small>{c.scene === "wilderness" ? "现在在这里" : "从营地出发，寻找恐龙足迹"}</small>
                    {marker("wilderness")}
                  </button>}
                  {sceneRegistry.map((s) => (
                    <button
                      key={s.id}
                      aria-current={s.id === c.scene ? "location" : undefined}
                      onClick={() =>
                        go(
                          visitBase
                            ? `/visit/${visitBase.id}${s.id === "island" ? "" : `/${s.id}`}?t=${encodeURIComponent(visitBase.token)}`
                            : `/${s.id}`,
                        )
                      }
                    >
                      {s.name}
                      {s.id === c.scene && <small>现在在这里</small>}
                      {marker(s.id)}
                    </button>
                  ))}
                  {!c.visiting && c.userId && <PackDestinations key={c.userId} homeId={c.homeId} go={go} />}
                  {!c.visiting &&
                    places.map((p) => (
                      <button key={p.id} onClick={() => go(`/place/${p.id}`)}>
                        {p.name}
                      </button>
                    ))}
                </div>
                )}
                {c.visiting && (
                  <button onClick={() => go("/island")}>返回自己的家园</button>
                )}
              </>
            )}
            {panel === "build" && (
              <>
                <p className="nav-note">
                  先选想做的事。打开背包会暂时挡住场景操作，关闭后可以继续原来的预览。
                </p>
                <div className="nav-grid">
                  <button
                    disabled={
                      !actions?.build ||
                      !!actions?.buildReason ||
                      !!actions?.blocked
                    }
                    onClick={() => run(actions?.build)}
                  >
                    自由布置
                    <small>
                      {actions?.buildReason ||
                        (actions?.build
                          ? "现有免费装饰与编辑工具"
                          : "当前场景不支持布置")}
                    </small>
                  </button>
                  {actions?.buildHouse && <button onClick={() => run(actions.buildHouse)} disabled={!!actions.buildReason}>搭房子<small>在主岛宅地搭方块</small></button>}
                  <button onClick={() => bag("blueprints")}>
                    蓝图建造<small>查看配方与缺少的材料</small>
                  </button>
                  <button onClick={() => bag("furniture")}>
                    已有家具与摆件<small>查看摆放与收起状态</small>
                  </button>
                  {!c.visiting && (
                    <button onClick={openWorkshop}>
                      物品工坊<small>组合形状，保存自己的作品</small>
                    </button>
                  )}
                  <button onClick={() => bag("creations")}>
                    我的作品<small>从背包查看和摆放</small>
                  </button>
                </div>
                {c.visiting && (
                  <p>这里只能参观；获授权的种植仍使用场景活动入口。</p>
                )}
                {actions?.blocked && <p role="status">{actions.blocked}</p>}
              </>
            )}
            {panel === "partners" && (
              <>
                <p className="nav-note">
                  当前场景中的伙伴。点开档案，再选择摸摸、对话或查看真实能力。
                </p>
                {team.length > 0 && (
                  <>
                    <h3>随行队伍</h3>
                    <div className="nav-grid">
                      {team.map(({ id, agentId, resident, mode }) => (
                        <button key={id} onClick={() => {
                          menus.open(null);
                          const inspect = animalInspectors.get(agentId);
                          if (inspect) inspect();
                          else animalDetails.select({
                            id: agentId, name: resident.name, species: resident.species,
                            prefer: resident.prefer, scene: c.scene, companion: id,
                          });
                        }}>
                          {resident.name}
                          <small>{mode === "home" ? "在主岛等你" : "跟随中"}</small>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <div className="nav-grid">
                  {agents
                    .filter((a) => a.kind !== "player" && !team.some((member) => member.agentId === a.id))
                    .map((a) => (
                      <button
                        key={a.id}
                        disabled={!animalInspectors.has(a.id)}
                        onClick={() => {
                          menus.open(null);
                          animalInspectors.get(a.id)?.();
                        }}
                      >
                        {a.name ?? a.kind}
                        <small>
                          {animalInspectors.has(a.id)
                            ? "当前场景 · 查看档案"
                            : "走近后按空格交谈"}
                        </small>
                      </button>
                    ))}
                </div>
                {team.length === 0 && !agents.some((a) => a.kind !== "player") && (
                  <p>这里暂时没有伙伴，去主岛或星光秘境找找吧。</p>
                )}
                <button onClick={() => menus.open("map")}>
                  去其他场景找伙伴
                </button>
              </>
            )}
            {panel === "more" && (
              <>
                {!c.visiting && (guide.last ? (
                  <button className="nav-resume nav-primary" onClick={() => guide.last && launch(guide.last)}>
                    <small>继续上次活动</small><strong>{guide.last.name}</strong>
                  </button>
                ) : nextGoal && (
                  <button className="nav-resume" onClick={() => menus.open("growth")}>
                    <small>下一项小目标 · {progress(nextGoal.id)} / {taskGoalCount(nextGoal)}</small>
                    <strong>{nextGoal.title}</strong>{nextGoal.story}
                  </button>
                ))}
                {/* Off the dock of every scene but the island, so here they stay within reach. */}
                {!onDock("build") && (
                  <>
                    <h3>建造与伙伴</h3>
                    <div className="nav-grid">
                      <button onClick={() => menus.open("build")}>
                        建造<small>布置、蓝图和已有物品</small>
                      </button>
                      <button onClick={() => menus.open("partners")}>
                        伙伴<small>这个场景里的伙伴</small>
                      </button>
                    </div>
                  </>
                )}
                <h3>活动与成长</h3>
                <div className="nav-grid">
                  <button onClick={() => menus.open("growth")}>
                    成长档案
                  </button>
                  {actions?.shop ? (
                    <button onClick={() => run(actions.shop)}>
                      岛屿小铺 · Credit
                    </button>
                  ) : (
                    !c.visiting && (
                      <button onClick={() => go("/island")}>
                        回主岛逛小铺
                      </button>
                    )
                  )}
                  <button onClick={() => go("/stories")}>故事工坊 · 编故事</button>
                  {!c.visiting && <button onClick={openWorkshop}>物品工坊</button>}
                  <button onClick={() => go("/books")}>书籍与共读</button>
                  <button onClick={() => go("/learn")}>学习中心</button>
                  {!c.visiting && <button onClick={() => go(paths.adult)}>成人练习室</button>}
                </div>
                {(actions?.settings || actions?.sound || actions?.dress || actions?.save || actions?.about) && <h3>家园设置</h3>}
                <div className="nav-grid">
                  {actions?.settings && (
                    <button onClick={() => run(actions.settings)}>
                      环境与时间
                    </button>
                  )}
                  {actions?.sound && (
                    <button onClick={() => run(actions.sound)}>
                      环境声音开关
                    </button>
                  )}
                  {actions?.dress && (
                    <button onClick={() => run(actions.dress)}>装扮角色</button>
                  )}
                  {actions?.save && (
                    <button onClick={() => run(actions.save)}>
                      保存与分享
                    </button>
                  )}
                  {actions?.about && (
                    <button onClick={() => run(actions.about)}>
                      关于这座岛
                    </button>
                  )}
                </div>
                <h3>角色动作</h3>
                <div className="nav-tabs">
                  {(
                    [
                      ["wave", "挥手"],
                      ["sit", "坐下"],
                      ["spin", "转圈"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => run(() => playerAction.trigger(id))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="nav-note">
                  B 打开背包，Esc 关闭当前菜单。W/A/S/D
                  或方向键移动，空格跳跃或与附近伙伴交谈。场景 JSON
                  导出不包含全账号背包资产。
                </p>
              </>
            )}
            {panel === "growth" && (
              <>
                {/* Whose growth this is: the signed-in reader's own, never the
                    island owner's — a visitor reads their own journal here. */}
                <GrowthProfile
                  key={c.userId ?? "local"}
                  signedIn={!!c.userId}
                  visiting={c.visiting}
                  read={() => (c.visiting ? void go(paths.island) : menus.open("partners"))}
                />
                <button onClick={() => menus.open("more")}>返回更多</button>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
