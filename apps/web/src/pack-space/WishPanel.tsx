import { useEffect, useRef, useState, useMemo } from "react";
import { learnerView, type CoursePack } from "@island/contracts";
import { Sparkles, X, Check, Play, Undo2 } from "lucide-react";
import { assemble, type Station, type WishService } from "./wish-map";
import {
  curriculum,
  itinerary,
  revise,
  rewrite,
  startWish,
  worldExamples,
} from "./wish-world";
import StationFields from "./StationFields";
import SpacePreview from "./SpacePreview";
import Preview from "../CoursePreview";

type Turn = {
  index: number;
  text: string;
  before: Station;
  ai: boolean;
  manual?: boolean;
};
export default function WishPanel({
  base,
  index = 0,
  service,
  accept,
  close,
}: {
  base?: CoursePack;
  index?: number;
  service?: WishService;
  accept: (pack: CoursePack) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [spatial, dimension] = useState(
    !base || base.manifest.schemaVersion === 2,
  );
  const [id] = useState(
    () =>
      "local/world-" +
      Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join(""),
  );
  const sample = spatial
    ? "建一座观察光影的木桥，让孩子找出桥下为什么有阴影。"
    : "让小朋友在池塘边观察水面倒影，思考倒影和树的关系。";
  const [wish, write] = useState(""),
    [command, say] = useState(""),
    [title, name] = useState("");
  const [stations, update] = useState<Station[]>([]),
    [current, go] = useState(0),
    [turns, record] = useState<Turn[]>([]);
  const [ai, mode] = useState(false),
    [busy, working] = useState(""),
    [error, warn] = useState(""),
    [checked, review] = useState<number[]>([]),
    [testing, test] = useState(false);
  const item = stations[current];
  const result = useMemo(() => {
    if (!stations.length) return {};
    try {
      return {
        pack: assemble(
          stations,
          base ? { base, index } : { id, title, spatial },
        ),
      };
    } catch (e) {
      const message = (e as Error).message;
      return {
        issue: message.startsWith("[") ? "请检查本轮文字和名称长度。" : message,
      };
    }
  }, [stations, base, index, id, title, spatial]);
  const pack = result.pack,
    scene = pack?.scenes[(base?.scenes.length ?? 0) + current];
  const full =
    base &&
    (base.scenes.length >= (spatial ? 4 : 16) ||
      base.lessons.length >= 32 ||
      base.manifest.map!.scenes[index]!.exits.length >= 16);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [testing, !!item, current]);
  function discard() {
    if (!item || window.confirm("放弃整份未采纳的草稿和改写记录？")) close();
  }
  function reset(value: string) {
    write(value);
    update([]);
    go(0);
    say("");
    record([]);
    warn("");
    review([]);
  }
  function select(i: number) {
    go(i);
    say("");
    warn("");
  }
  function replace(i: number, next: Station) {
    update(stations.map((s, j) => (j === i ? next : s)));
    review(checked.filter((j) => j !== i));
    warn("");
  }
  async function generate(useAI: boolean) {
    if (busy || full) return;
    working("生成中…");
    warn("");
    review([]);
    try {
      const input = wish.trim();
      if (base)
        update([await startWish(input, spatial, useAI ? service : undefined)]);
      else {
        const path = itinerary(input);
        if (useAI)
          for (const [i, stage] of path.entries()) {
            if (!ref.current?.open) return;
            working("正在创作第 " + (i + 1) + " / " + path.length + " 站…");
            path[i] = await rewrite(service!, input, spatial, stage);
          }
        name(curriculum(input).title);
        update(path);
      }
      mode(useAI);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      working("");
    }
  }
  async function follow(text: string, useAI = false) {
    if (!item || busy) return;
    working("正在修改…");
    warn("");
    try {
      const next = useAI
        ? await rewrite(service!, text, spatial, item)
        : revise(item, text, spatial);
      if (JSON.stringify(next) === JSON.stringify(item))
        throw Error("没有新的变化，请换个说法。");
      // Validate the whole candidate before changing the visible draft or its undo history.
      assemble(
        stations.map((s, j) => (j === current ? next : s)),
        base ? { base, index } : { id, title, spatial },
      );
      record(
        [...turns, { index: current, text, before: item, ai: useAI }].slice(
          -30,
        ),
      );
      replace(current, next);
      say("");
    } catch (e) {
      const message = (e as Error).message;
      warn(message.startsWith("[") ? "请检查地点名和文字长度。" : message);
    } finally {
      working("");
    }
  }
  function manualEdit(next: Station) {
    const last = turns.at(-1);
    if (item && (!last?.manual || last.index !== current))
      record(
        [
          ...turns,
          {
            index: current,
            text: "手动编辑",
            before: item,
            ai: false,
            manual: true,
          },
        ].slice(-30),
      );
    replace(current, next);
  }
  function undo() {
    const last = turns.at(-1);
    if (!last) return;
    replace(last.index, last.before);
    select(last.index);
    record(turns.slice(0, -1));
  }
  const demo =
    testing && pack && scene
      ? {
          ...pack,
          manifest: {
            ...pack.manifest,
            map: { ...pack.manifest.map!, entry: scene.id },
          },
          lessons: pack.lessons.map(learnerView),
        }
      : undefined;
  const intro = base ? "许一个学习愿望" : "新建学习世界";
  return (
    <dialog
      ref={ref}
      className={
        testing
          ? "wish-dialog wish-preview"
          : item
            ? "wish-dialog wish-workshop"
            : "wish-dialog"
      }
      aria-label={testing ? "试玩愿望草稿" : intro}
      onCancel={(e) => {
        e.preventDefault();
        if (testing) test(false);
        else discard();
      }}
    >
      {demo ? (
        <>
          <button onClick={() => test(false)}>返回愿望草稿</button>
          {spatial ? (
            <SpacePreview
              pack={demo}
              renderLesson={(initial, onReturn) => (
                <Preview pack={demo} initial={initial} onReturn={onReturn} />
              )}
            />
          ) : (
            <Preview
              pack={demo}
              initial={(base?.lessons.length ?? 0) + current}
            />
          )}
        </>
      ) : (
        <>
          <header>
            <h2>
              <Sparkles />
              {intro}
            </h2>
            <button aria-label="关闭愿望" onClick={discard}>
              <X />
            </button>
          </header>
          {full ? (
            <p role="alert">场景、出口或课程已达到上限，需要先腾出位置。</p>
          ) : !item ? (
            <>
              {base ? (
                <p>
                  从「{base.scenes[index]!.name}」新开一条路，添加一处
                  {spatial ? "多层" : "平地"}场景和一门课。原内容保留。
                </p>
              ) : (
                <>
                  <p>
                    独立课程包 ·
                    三个场景依次连接，每站完成一门课。原文件和已发布版本保持不变。
                  </p>
                  <nav aria-label="世界类型">
                    <button
                      disabled={!!busy}
                      aria-pressed={spatial}
                      onClick={() => dimension(true)}
                    >
                      多层地图
                    </button>
                    <button
                      disabled={!!busy}
                      aria-pressed={!spatial}
                      onClick={() => dimension(false)}
                    >
                      平地地图
                    </button>
                  </nav>
                </>
              )}
              <label>
                想让谁在哪里发现什么？
                <textarea
                  aria-label="学习愿望"
                  rows={3}
                  maxLength={400}
                  placeholder={base ? sample : worldExamples[0]}
                  disabled={!!busy}
                  value={wish}
                  onChange={(e) => reset(e.target.value)}
                />
              </label>
              <nav>
                {base ? (
                  <>
                    <button disabled={!!busy} onClick={() => reset(sample)}>
                      试试{spatial ? "木桥光影" : "池塘倒影"}
                    </button>
                    <button
                      disabled={!!busy}
                      onClick={() =>
                        reset(
                          "在森林里寻找左右对称的图案，给孩子一个观察任务。",
                        )
                      }
                    >
                      寻找对称
                    </button>
                  </>
                ) : (
                  worldExamples.map((v, i) => (
                    <button key={v} disabled={!!busy} onClick={() => reset(v)}>
                      {["分数海盗岛", "几何建筑师", "林间考察"][i]}
                    </button>
                  ))
                )}
              </nav>
              {!base && (
                <p>
                  内置路线 · {curriculum(wish).title}。其他主题沿用观察练习。AI
                  可逐站改写故事与问题，计分题保留。
                </p>
              )}
              <p>
                {service
                  ? "点击 AI 生成时，发送愿望和地图类型" +
                    (base ? "" : "及三站内置文案（共三次请求）") +
                    "给" +
                    service.label +
                    "。请勿输入个人信息。"
                  : "未启用文字模型。可以用内置模板在本机试做，不发送愿望。"}
              </p>
              <nav>
                <button
                  className="primary"
                  disabled={!!busy || !service || wish.trim().length < 3}
                  onClick={() => generate(true)}
                >
                  <Sparkles />
                  AI 生成草稿
                </button>
                <button
                  disabled={!!busy || wish.trim().length < 3}
                  onClick={() => generate(false)}
                >
                  用模板试做
                </button>
              </nav>
              {busy && <p role="status">{busy}</p>}
              {error && <p role="alert">{error}</p>}
            </>
          ) : (
            <>
              <div className="wish-summary">
                <strong>{wish}</strong>
                <button
                  disabled={!!busy}
                  onClick={() => {
                    if (window.confirm("重新许愿会清空这份草稿，继续吗？"))
                      reset(wish);
                  }}
                >
                  重写愿望
                </button>
              </div>
              {!base && (
                <>
                  <div className="wish-itinerary">
                    <label>
                      世界名称
                      <input
                        maxLength={100}
                        value={title}
                        disabled={!!busy}
                        onChange={(e) => {
                          name(e.target.value);
                          review([]);
                        }}
                      />
                    </label>
                    <nav className="wish-route" aria-label="课程顺序">
                      {stations.map((s, i) => (
                        <button
                          key={i}
                          disabled={!!busy}
                          aria-pressed={current === i}
                          onClick={() => select(i)}
                        >
                          {checked.includes(i) ? <Check /> : i + 1}{" "}
                          {s.draft.name}
                        </button>
                      ))}
                    </nav>
                  </div>
                  <p>
                    {current
                      ? "前置课 · " + stations[current - 1]!.draft.title
                      : "第一站 · 无前置课"}
                    。试玩可直接查看任一站，正式学习按顺序解锁课程。
                  </p>
                </>
              )}
              <fieldset disabled={!!busy} className="wish-controls">
                <div className="wish-follow">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void follow(command.trim());
                    }}
                  >
                    <input
                      aria-label="继续许愿"
                      value={command}
                      maxLength={400}
                      placeholder="继续许愿，例如改名为落霞湾"
                      onChange={(e) => say(e.target.value)}
                    />
                    <button type="submit" disabled={!command.trim()}>
                      本地修改
                    </button>
                    {service && (
                      <button
                        type="button"
                        disabled={command.trim().length < 3}
                        onClick={() => follow(command.trim(), true)}
                      >
                        AI 改写文案
                      </button>
                    )}
                  </form>
                  <nav>
                    {[
                      ...(spatial ? ["加宽一点"] : []),
                      "改成夕阳",
                      "增加数学实验",
                    ].map((v) => (
                      <button key={v} onClick={() => follow(v)}>
                        {v}
                      </button>
                    ))}
                    <button disabled={!turns.length} onClick={undo}>
                      <Undo2 />
                      撤回上轮
                    </button>
                  </nav>
                  {service && (
                    <p>
                      AI 改写仅将要求、地名、课名、开场白和问题发给
                      {service.label}。本地修改不外发。
                    </p>
                  )}
                  {turns.length > 0 && (
                    <details>
                      <summary>最近一轮 · {turns.at(-1)!.text}</summary>
                      <ol>
                        {turns.map((t, i) => (
                          <li key={i}>
                            第 {t.index + 1} 站 ·{" "}
                            {t.ai ? "AI 文案" : "本地修改"} · {t.text}
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                  {busy && <p role="status">{busy}</p>}
                  {error && <p role="alert">{error}</p>}
                </div>
                <StationFields
                  item={item}
                  spatial={spatial}
                  ai={ai || turns.some((t) => t.ai && t.index === current)}
                  issue={result.issue}
                  scene={scene}
                  change={manualEdit}
                />
                <div className="wish-actions">
                  <label className="check">
                    <input
                      type="checkbox"
                      disabled={!pack}
                      checked={checked.includes(current)}
                      onChange={(e) =>
                        review(
                          e.target.checked
                            ? [...checked, current]
                            : checked.filter((i) => i !== current),
                        )
                      }
                    />
                    已核对{base ? "" : "这一站的"}场景、课程和答案
                  </label>
                  <nav>
                    <button disabled={!pack} onClick={() => test(true)}>
                      <Play />
                      试玩草稿
                    </button>
                    {!base && checked.length < stations.length && (
                      <button
                        onClick={() =>
                          select(
                            stations.findIndex((_, i) => !checked.includes(i)),
                          )
                        }
                      >
                        查看待核对站点（{checked.length}/3）
                      </button>
                    )}
                    <button
                      className="primary"
                      disabled={!pack || checked.length !== stations.length}
                      onClick={() => accept(pack!)}
                    >
                      <Check />
                      {base ? "采纳到地图" : "采纳为新世界"}
                    </button>
                    <button onClick={discard}>放弃草稿</button>
                  </nav>
                </div>
              </fieldset>
            </>
          )}
        </>
      )}
    </dialog>
  );
}
