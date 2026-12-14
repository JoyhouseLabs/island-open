import WishPanel from "./WishPanel";
import type { WishService } from "./wish-map";
import { Sparkles } from "lucide-react";
import { useState, useMemo, useEffect } from "react";
import {
  balanceActivity,
  learnerView,
  type CoursePack,
  type PackPreview,
} from "@island/contracts";
import {
  Undo2,
  Redo2,
  Play,
  Layers,
  Save,
  Copy,
  Trash2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  duplicateScene,
  deleteScene,
  picked,
  tidy,
  unique,
  validateDraft,
  historyLimit,
  type Picked,
  type Scene,
  type Prop,
  type Structure,
} from "./map-state";
import EditorGrid, { icons } from "./EditorGrid";
import SpacePreview from "./SpacePreview";
import Preview from "../CoursePreview";
import "./editor.css";

type Props = {
  initial?: CoursePack;
  wish?: WishService;
  save: (pack: CoursePack) => Promise<void>;
  close?: () => void;
};
export default function MapEditor(props: Props) {
  const [created, create] = useState<CoursePack>();
  const [starting, open] = useState(true);
  const initial = created ?? props.initial;
  if (!initial)
    return (
      <div className="map-editor">
        {starting ? (
          <WishPanel
            service={props.wish}
            accept={create}
            close={() => (props.close ? props.close() : open(false))}
          />
        ) : (
          <button onClick={() => open(true)}>新建学习世界</button>
        )}
      </div>
    );
  if (!initial.manifest.map)
    return (
      <p role="alert">请打开含地图的课程包。可从林间观察站或几何王国开始。</p>
    );
  return <Designer {...props} initial={initial} unsaved={!!created} />;
}
type Snapshot = { draft: CoursePack; index: number; li: number };
function Designer({
  initial,
  save,
  close,
  wish,
  unsaved,
}: Props & { initial: CoursePack; unsaved: boolean }) {
  const [wishing, openWish] = useState<"station" | "world">();
  const [draft, set] = useState(initial),
    [undo, remember] = useState<Snapshot[]>([]),
    [redo, future] = useState<Snapshot[]>([]);
  const [index, sceneIndex] = useState(0),
    [selection, pick] = useState<Picked | null>(null),
    [layer, filter] = useState("all"),
    [tool, select] = useState("select");
  const [test, play] = useState<PackPreview>(),
    [busy, working] = useState(false),
    [msg, notice] = useState(""),
    [saved, mark] = useState(unsaved ? undefined : initial);
  const [li, lessonIndex] = useState(0);
  const m = draft.manifest,
    map = m.map!,
    s = draft.scenes[index]!,
    space = s.space,
    node = map.scenes[index]!,
    item = picked(s, selection),
    lesson = draft.lessons[li]!;
  const error = useMemo(() => validateDraft(draft), [draft]);
  useEffect(() => {
    if (draft === saved) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [draft, saved]);
  function edit(fn: (scene: Scene, d: CoursePack) => void) {
    const d = structuredClone(draft);
    fn(d.scenes[index]!, d);
    tidy(d);
    remember([...undo, { draft, index, li }].slice(-historyLimit(d)));
    future([]);
    set(d);
    notice("");
  }
  function go(i: number) {
    sceneIndex(i);
    pick(null);
    select("select");
    filter("all");
  }
  function travel(back: boolean) {
    const list = back ? undo : redo,
      last = list.at(-1);
    if (!last) return;
    if (back) {
      remember(undo.slice(0, -1));
      future([...redo, { draft, index, li }]);
    } else {
      future(redo.slice(0, -1));
      remember([...undo, { draft, index, li }]);
    }
    set(last.draft);
    go(last.index);
    lessonIndex(last.li);
    notice("");
  }
  function patch(changes: object) {
    edit((sc) => Object.assign(picked(sc, selection)!, changes));
  }
  function place(x: number, z: number) {
    if (tool === "select") {
      pick(null);
      return;
    }
    if (tool === "move") {
      if (item) patch({ x, z });
      select("select");
      return;
    }
    const group = space
      ? tool === "anchor"
        ? "anchors"
        : "structures"
      : "props";
    const count = group === "props" ? s.props.length : space![group].length;
    if (count >= (group === "props" ? 60 : group === "anchors" ? 40 : 32)) {
      notice("已达数量上限");
      return;
    }
    edit((sc) => {
      const a = sc.space;
      if (!a) {
        sc.props.push({ kind: tool as Prop["kind"], x, z, scale: 1 });
        return;
      }
      if (tool === "anchor") {
        a.anchors.push({
          x,
          z,
          id: unique("stop", a.anchors),
          label: "新地点",
          surface: layer === "all" ? "ground" : layer,
        });
        return;
      }
      const base = { x, z, id: unique(tool, a.structures) };
      const structure: Structure =
        tool === "platform"
          ? { ...base, kind: "platform", width: 3, depth: 3, top: 3 }
          : tool === "stairs"
            ? { ...base, kind: "stairs", rotation: 0, rise: 3, width: 1 }
            : { ...base, kind: "pillar", top: 2 };
      a.structures.push(structure);
    });
    pick({ group, index: count });
    select("select");
  }
  function remove() {
    if (!selection) return;
    edit((sc) => {
      if (selection.group === "props") sc.props.splice(selection.index, 1);
      else sc.space![selection.group].splice(selection.index, 1);
    });
    pick(null);
    filter("all");
    select("select");
  }
  const choose = (p: Picked) => {
    pick(p);
    select("select");
    filter("all");
  };
  const tools = space
    ? [
        ["platform", "平台"],
        ["stairs", "楼梯"],
        ["pillar", "立柱"],
        ["anchor", "地点"],
      ]
    : Object.entries(icons);
  const toggle = (ids: string[], id: string) =>
    ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  async function output() {
    if (error || busy) return;
    if (
      close &&
      !window.confirm("确认有权使用这些内容并保存为本站待审核版本？")
    )
      return;
    working(true);
    notice("");
    try {
      await save(draft);
      mark(draft);
      notice(close ? "已保存到待审列表。" : "已生成课程包，请查看下载。");
    } catch (e) {
      notice((e as Error).message);
    } finally {
      working(false);
    }
  }
  if (test)
    return (
      <>
        <button className="map-back" onClick={() => play(undefined)}>
          返回地图编辑
        </button>
        {test.manifest.schemaVersion === 2 ? (
          <SpacePreview
            pack={test}
            renderLesson={(initial, onReturn) => (
              <Preview pack={test} initial={initial} onReturn={onReturn} />
            )}
          />
        ) : (
          <Preview pack={test} />
        )}
      </>
    );
  return (
    <div className="map-editor">
      {wishing && (
        <WishPanel
          base={wishing === "world" ? undefined : draft}
          index={index}
          service={wish}
          close={() => openWish(undefined)}
          accept={(next) => {
            edit((_, d) => Object.assign(d, next));
            go(wishing === "world" ? 0 : next.scenes.length - 1);
            lessonIndex(wishing === "world" ? 0 : next.lessons.length - 1);
            openWish(undefined);
            notice(
              wishing === "world"
                ? "已打开独立世界。可撤销恢复原地图，导出前请核对署名和授权。"
                : "已采纳到当前地图。请核对版本后另存或导出。",
            );
          }}
        />
      )}
      <header>
        <div>
          <small>ISLAND · 创作工具</small>
          <h2>地图编辑器</h2>
        </div>
        <nav>
          <button
            className="wish-btn"
            disabled={!!error || busy}
            onClick={() => openWish("station")}
          >
            <Sparkles />
            许愿生成
          </button>
          <button
            disabled={busy}
            onClick={() => {
              if (
                draft === saved ||
                confirm(
                  "当前有未保存的内容。采纳新世界将切换当前草稿，可撤销返回。继续吗？",
                )
              )
                openWish("world");
            }}
          >
            新建学习世界
          </button>
          <button disabled={!undo.length} onClick={() => travel(true)}>
            <Undo2 />
            撤销
          </button>
          <button disabled={!redo.length} onClick={() => travel(false)}>
            <Redo2 />
            重做
          </button>
          <button
            disabled={!!error}
            onClick={() =>
              play({ ...draft, lessons: draft.lessons.map(learnerView) })
            }
          >
            <Play />
            {space ? "三维试玩" : "课程试玩"}
          </button>
          <button
            className="primary"
            disabled={!!error || busy}
            onClick={output}
          >
            <Save />
            {close ? "保存待审版" : "导出课程包"}
          </button>
          {close && (
            <button
              onClick={() => {
                if (draft === saved || confirm("放弃未保存的编辑？")) close();
              }}
            >
              返回列表
            </button>
          )}
        </nav>
      </header>
      <div className="map-check" role="status" data-error={!!error}>
        {error ? <AlertTriangle /> : <CheckCircle2 />}
        {error || "校验通过 · 所有课程入口和回程可达"}{" "}
        {msg && <strong>{msg}</strong>}
      </div>
      <div className="map-panels">
        <aside>
          <h3>
            <Layers />
            场景与出口
          </h3>
          {draft.scenes.map((sc, i) => (
            <button
              className="map-row"
              key={sc.id}
              aria-pressed={index === i}
              onClick={() => go(i)}
            >
              {map.entry === sc.id ? "◆ " : ""}
              {sc.name}
            </button>
          ))}
          <nav>
            <button
              disabled={draft.scenes.length >= (space ? 4 : 16)}
              onClick={() => {
                edit((_, d) => duplicateScene(d, index));
                go(draft.scenes.length);
              }}
            >
              <Copy />
              复制场景
            </button>
            <button
              aria-label="删除场景"
              disabled={draft.scenes.length === 1}
              onClick={() => {
                edit((_, d) => deleteScene(d, index));
                go(0);
              }}
            >
              <Trash2 />
            </button>
          </nav>
          <label>
            场景名称
            <input
              maxLength={12}
              value={s.name}
              onChange={(e) => edit((sc) => (sc.name = e.target.value))}
            />
          </label>
          <label>
            草地颜色
            <input
              type="color"
              value={s.ground.color}
              onChange={(e) => edit((sc) => (sc.ground.color = e.target.value))}
            />
          </label>
          <button
            disabled={map.entry === s.id}
            onClick={() => edit((_, d) => (d.manifest.map!.entry = s.id))}
          >
            设为首个场景
          </button>
          <h4>出口通往</h4>
          {[
            ...draft.scenes.filter((sc) => sc.id !== s.id),
            { id: "island", name: "主岛" },
          ].map((dest) => (
            <label className="check" key={dest.id}>
              <input
                type="checkbox"
                checked={node.exits.includes(dest.id)}
                onChange={() =>
                  edit(
                    (_, d) =>
                      (d.manifest.map!.scenes[index]!.exits = toggle(
                        node.exits,
                        dest.id,
                      )),
                  )
                }
              />
              {dest.name}
            </label>
          ))}
          {!space && (
            <>
              <h4>这里的课程</h4>
              {draft.lessons.map((l) => (
                <label key={l.id} className="check">
                  <input
                    type="checkbox"
                    checked={node.lessons.includes(l.id)}
                    onChange={() =>
                      edit(
                        (_, d) =>
                          (d.manifest.map!.scenes[index]!.lessons = toggle(
                            node.lessons,
                            l.id,
                          )),
                      )
                    }
                  />
                  {l.title}
                </label>
              ))}
            </>
          )}
          <details open>
            <summary>版本与署名</summary>
            {(
              [
                ["title", "包名"],
                ["id", "发布者/编号"],
                ["version", "版本"],
                ["author", "署名"],
                ["license", "授权说明"],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  value={m[key]}
                  onChange={(e) =>
                    edit((_, d) => (d.manifest[key] = e.target.value))
                  }
                />
              </label>
            ))}
          </details>
        </aside>
        <section>
          <nav>
            {space && (
              <select
                aria-label="显示图层"
                value={layer}
                onChange={(e) => {
                  filter(e.target.value);
                  pick(null);
                  select("select");
                }}
              >
                <option value="all">全部图层</option>
                <option value="ground">地面</option>
                {space.structures
                  .filter((a) => a.kind === "platform")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.id} · {a.kind === "platform" && a.top} 米
                    </option>
                  ))}
              </select>
            )}
            <button
              aria-pressed={tool === "select"}
              onClick={() => select("select")}
            >
              选择
            </button>
            {tools.map(([key, title]) => (
              <button
                key={key}
                aria-pressed={tool === key}
                onClick={() => select(key!)}
              >
                + {title}
              </button>
            ))}
          </nav>
          <p>
            {tool === "select"
              ? "点选地图中的物体，或从右侧列表选择。"
              : tool === "move"
                ? "点一下目标网格移动所选物体。"
                : "点一下网格放置。"}{" "}
            每格 1 米 · 上北下南
          </p>
          <div className={tool === "select" ? "" : "placing"}>
            <EditorGrid
              scene={s}
              selection={selection}
              layer={layer}
              place={place}
              choose={choose}
            />
          </div>
          <p>
            ■{" "}
            {space
              ? "蓝色为课程，绿色为地点。切换图层可区分同一格的桥上和桥下。"
              : "点选道具后可移动或删除。请留出入口和回家通路。"}
          </p>
        </section>
        <aside>
          <h3>物体与地点</h3>
          <select
            aria-label="选择物体"
            value={selection ? selection.group + "-" + selection.index : ""}
            onChange={(e) => {
              const [group, n] = e.target.value.split("-");
              if (!group) pick(null);
              else
                choose({ group: group as Picked["group"], index: Number(n) });
            }}
          >
            <option value="">从列表选择</option>
            {space?.anchors.map((a, i) => (
              <option key={a.id} value={"anchors-" + i}>
                {i + 1} · {a.label} ({a.surface})
              </option>
            ))}
            {space?.structures.map((a, i) => (
              <option key={a.id} value={"structures-" + i}>
                {a.id}
              </option>
            ))}
            {s.props.map((p, i) => (
              <option key={i} value={"props-" + i}>
                {icons[p.kind]} · {p.x}, {p.z}
              </option>
            ))}
          </select>
          {item && (
            <>
              <div className="map-fields">
                {(
                  ["x", "z", "top", "width", "depth", "rise", "scale"] as const
                ).map(
                  (k) =>
                    k in item && (
                      <label key={k}>
                        {
                          {
                            x: "东西 X",
                            z: "南北 Z",
                            top: "顶高",
                            width: "宽度",
                            depth: "纵深",
                            rise: "总升高",
                            scale: "大小",
                          }[k]
                        }
                        <input
                          type="number"
                          min={
                            k === "scale"
                              ? 0.5
                              : k === "x" || k === "z"
                                ? -140
                                : 1
                          }
                          step={k === "scale" ? 0.1 : 1}
                          value={Number(Reflect.get(item, k))}
                          onChange={(e) =>
                            patch({
                              [k]: Math.min(
                                140,
                                Math.max(-140, Number(e.target.value)),
                              ),
                            })
                          }
                        />
                      </label>
                    ),
                )}
              </div>
              {"rotation" in item && (
                <button
                  onClick={() => patch({ rotation: (item.rotation + 1) % 4 })}
                >
                  旋转楼梯 90°
                </button>
              )}
              {"surface" in item && (
                <>
                  <label>
                    地点名称
                    <input
                      value={item.label}
                      maxLength={18}
                      onChange={(e) => patch({ label: e.target.value })}
                    />
                  </label>
                  <label>
                    所在平面
                    <select
                      value={item.surface}
                      onChange={(e) => patch({ surface: e.target.value })}
                    >
                      <option value="ground">地面</option>
                      {space!.structures
                        .filter((a) => a.kind === "platform")
                        .map((a) => (
                          <option key={a.id}>{a.id}</option>
                        ))}
                    </select>
                  </label>
                  <label>
                    地点课程
                    <select
                      value={item.lesson ?? ""}
                      disabled={item.id === space!.entry}
                      onChange={(e) =>
                        patch({ lesson: e.target.value || undefined })
                      }
                    >
                      <option value="">仅作为地点</option>
                      {draft.lessons.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    disabled={!!item.lesson || item.id === space!.entry}
                    onClick={() => edit((sc) => (sc.space!.entry = item.id))}
                  >
                    设为场景入口
                  </button>
                </>
              )}
              <nav>
                <button
                  aria-pressed={tool === "move"}
                  onClick={() => select("move")}
                >
                  移动位置
                </button>
                <button
                  disabled={"label" in item && item.id === space?.entry}
                  onClick={remove}
                >
                  删除物体
                </button>
              </nav>
            </>
          )}
          <details open>
            <summary>课程与活动</summary>
            <select
              aria-label="编辑课程"
              value={li}
              onChange={(e) => lessonIndex(Number(e.target.value))}
            >
              {draft.lessons.map((l, i) => (
                <option key={l.id} value={i}>
                  {l.title}
                </option>
              ))}
            </select>
            <nav>
              <button
                disabled={draft.lessons.length >= 32}
                onClick={() => {
                  edit((sc, d) => {
                    const id = unique("lesson", d.lessons);
                    d.manifest.lessons.push(id);
                    d.lessons.push({
                      id,
                      title: "新课程",
                      description: "一起观察身边的小发现。",
                      minutes: 3,
                      trigger: "anywhere",
                      prerequisite: null,
                      steps: [
                        {
                          id: "start",
                          kind: "reading",
                          title: "先看一看",
                          text: "你发现了什么？",
                        },
                      ],
                    });
                    if (sc.space) {
                      const free = sc.space.anchors.find(
                        (a) => a.id !== sc.space!.entry && !a.lesson,
                      );
                      if (free) free.lesson = id;
                    } else d.manifest.map!.scenes[index]!.lessons.push(id);
                  });
                  lessonIndex(draft.lessons.length);
                }}
              >
                新增课程
              </button>
              <button
                disabled={draft.lessons.length < 2}
                onClick={() => {
                  edit((_, d) => {
                    d.lessons.splice(li, 1);
                    d.manifest.lessons.splice(li, 1);
                    if (d.manifest.hints)
                      d.manifest.hints = d.manifest.hints.filter(
                        (h) => h.lesson !== lesson.id,
                      );
                    for (const l of d.lessons)
                      if (l.prerequisite === lesson.id) l.prerequisite = null;
                    for (const sc of d.scenes)
                      for (const a of sc.space?.anchors ?? [])
                        if (a.lesson === lesson.id) delete a.lesson;
                    for (const n of d.manifest.map!.scenes)
                      n.lessons = n.lessons.filter((id) => id !== lesson.id);
                  });
                  lessonIndex(0);
                }}
              >
                移除课程
              </button>
            </nav>
            <label>
              课名
              <input
                value={lesson.title}
                onChange={(e) =>
                  edit((_, d) => (d.lessons[li]!.title = e.target.value))
                }
              />
            </label>
            <label>
              简介
              <textarea
                value={lesson.description}
                onChange={(e) =>
                  edit((_, d) => (d.lessons[li]!.description = e.target.value))
                }
              />
            </label>
            <label>
              先修课
              <select
                value={lesson.prerequisite ?? ""}
                onChange={(e) =>
                  edit(
                    (_, d) =>
                      (d.lessons[li]!.prerequisite = e.target.value || null),
                  )
                }
              >
                <option value="">无</option>
                {draft.lessons
                  .filter((l) => l.id !== lesson.id)
                  .map((l) => (
                    <option value={l.id} key={l.id}>
                      {l.title}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              固定提示
              <input
                maxLength={80}
                value={
                  m.hints?.find((h) => h.lesson === lesson.id)?.fallback ?? ""
                }
                onChange={(e) =>
                  edit((_, d) => {
                    const old = m.hints?.find((h) => h.lesson === lesson.id);
                    const next =
                      m.hints?.filter((h) => h.lesson !== lesson.id) ?? [];
                    if (e.target.value)
                      next.push({
                        ...old,
                        lesson: lesson.id,
                        fallback: e.target.value,
                      });
                    d.manifest.hints = next;
                  })
                }
              />
            </label>
            {lesson.steps.map((step, i) => (
              <details key={step.id}>
                <summary>
                  {i + 1}. {step.title}
                </summary>
                <label>
                  活动名
                  <input
                    value={step.title}
                    onChange={(e) =>
                      edit(
                        (_, d) =>
                          (d.lessons[li]!.steps[i]!.title = e.target.value),
                      )
                    }
                  />
                </label>
                <label>
                  活动说明
                  <textarea
                    value={step.text}
                    onChange={(e) =>
                      edit(
                        (_, d) =>
                          (d.lessons[li]!.steps[i]!.text = e.target.value),
                      )
                    }
                  />
                </label>
                {step.kind === "choice" && (
                  <>
                    {step.options.map((value, k) => (
                      <label key={k}>
                        选项 {k + 1}
                        <input
                          value={value}
                          onChange={(e) =>
                            edit((_, d) => {
                              const v = d.lessons[li]!.steps[i]!;
                              if (v.kind === "choice")
                                v.options[k] = e.target.value;
                            })
                          }
                        />
                      </label>
                    ))}
                    <label>
                      正确选项
                      <select
                        value={step.correctIndex}
                        onChange={(e) =>
                          edit((_, d) => {
                            const v = d.lessons[li]!.steps[i]!;
                            if (v.kind === "choice")
                              v.correctIndex = Number(e.target.value);
                          })
                        }
                      >
                        {step.options.map((opt, k) => (
                          <option key={k} value={k}>
                            {k + 1} · {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      disabled={step.options.length >= 6}
                      onClick={() =>
                        edit((_, d) => {
                          const v = d.lessons[li]!.steps[i]!;
                          if (v.kind === "choice") v.options.push("新选项");
                        })
                      }
                    >
                      增加选项
                    </button>
                    <button
                      disabled={step.options.length <= 2}
                      onClick={() =>
                        edit((_, d) => {
                          const v = d.lessons[li]!.steps[i]!;
                          if (v.kind === "choice") {
                            v.options.pop();
                            v.correctIndex = Math.min(
                              v.options.length - 1,
                              v.correctIndex,
                            );
                          }
                        })
                      }
                    >
                      移除末项
                    </button>
                  </>
                )}
                {step.kind === "balance-lab" &&
                  (["mass", "arm"] as const).map((k) => (
                    <label key={k}>
                      {k === "mass" ? "左边重量" : "支点距离"}
                      <select
                        value={step.balance[k]}
                        onChange={(e) =>
                          edit((_, d) => {
                            const v = d.lessons[li]!.steps[i]!;
                            if (v.kind === "balance-lab")
                              v.balance[k] = Number(e.target.value);
                          })
                        }
                      >
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                <button
                  disabled={!i}
                  onClick={() =>
                    edit((_, d) => {
                      const list = d.lessons[li]!.steps;
                      list.splice(i, 1);
                      list.splice(i - 1, 0, step);
                    })
                  }
                >
                  上移
                </button>
                <button
                  disabled={lesson.steps.length === 1}
                  onClick={() =>
                    edit((_, d) => d.lessons[li]!.steps.splice(i, 1))
                  }
                >
                  删除活动
                </button>
              </details>
            ))}
            <nav>
              <button
                disabled={lesson.steps.length >= 20}
                onClick={() =>
                  edit((_, d) =>
                    d.lessons[li]!.steps.push({
                      id: unique("read", lesson.steps),
                      kind: "reading",
                      title: "读一读",
                      text: "让我们读一读。",
                    }),
                  )
                }
              >
                添加阅读
              </button>
              <button
                disabled={lesson.steps.length >= 20}
                onClick={() =>
                  edit((_, d) =>
                    d.lessons[li]!.steps.push({
                      id: unique("choice", lesson.steps),
                      kind: "choice",
                      title: "选一选",
                      text: "哪一项符合你的观察？",
                      options: ["第一项", "第二项"],
                      correctIndex: 0,
                    }),
                  )
                }
              >
                添加选择题
              </button>
              <button
                disabled={lesson.steps.length >= 20}
                onClick={() =>
                  edit((_, d) =>
                    d.lessons[li]!.steps.push({
                      id: unique("lever", lesson.steps),
                      kind: balanceActivity.kind,
                      title: balanceActivity.label,
                      text: "调整右边的重量和距离，让两边平衡。",
                      balance: { ...balanceActivity.initial },
                    }),
                  )
                }
              >
                添加杠杆实验
              </button>
            </nav>
          </details>
        </aside>
      </div>
    </div>
  );
}
