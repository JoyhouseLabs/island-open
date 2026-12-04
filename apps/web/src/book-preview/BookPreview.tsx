import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Leaf,
  List,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import {
  chapters,
  initialDraft,
  initialHeight,
  parseDraft,
  predictions,
  spreads,
  storageKey,
  type Draft,
} from "./content";
import "./book.css";
const ExperimentStage = lazy(() => import("./ExperimentStage"));

function load() {
  try {
    const raw = localStorage.getItem(storageKey),
      draft = parseDraft(raw);
    return {
      draft: draft ?? initialDraft(),
      notice:
        raw && !draft
          ? "旧样机记录无法恢复，已打开新实验。"
          : "仅保存在本浏览器",
    };
  } catch {
    return {
      draft: initialDraft(),
      notice: "浏览器存储不可用，请导出发现留存。",
    };
  }
}
function BookPreview() {
  const [boot] = useState(load),
    [draft, setDraft] = useState(boot.draft);
  const [opened, setOpened] = useState(false),
    [contents, setContents] = useState(false),
    [parent, setParent] = useState(false);
  const [flat, setFlat] = useState(false),
    [closeup, setCloseup] = useState(false),
    [cameraKey, setCameraKey] = useState(0);
  const [notice, setNotice] = useState(boot.notice),
    [turn, setTurn] = useState<"next" | "prev" | null>(null);
  const [still, setStill] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const dialog = useRef<HTMLDialogElement>(null),
    lastFocus = useRef<HTMLElement | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const page = spreads[draft.page]!,
    compare = draft.page === 3,
    cylinder = draft.page === 4;
  const height = cylinder
    ? draft.transferHeight
    : compare || draft.page === 5
      ? (draft.result ?? initialHeight)
      : draft.page === 2
        ? draft.height
        : initialHeight;
  const completed =
    draft.result !== null &&
    draft.transferChecked &&
    draft.note.trim().length > 0;
  const change = (patch: Partial<Draft>) =>
    setDraft((d) => ({ ...d, ...patch }));
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(draft));
      setNotice("本机记录已保存");
    } catch {
      setNotice("无法保存到本浏览器，请导出发现留存。");
    }
  }, [draft]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    if (opened && window.matchMedia("(max-width: 700px)").matches)
      window.scrollTo({ top: 76, behavior: "instant" });
  }, [draft.page, opened]);
  const navigate = (target: number) => {
    if (target < 0 || target >= spreads.length || target === draft.page || turn)
      return;
    setCloseup(false);
    if (still) {
      change({ page: target });
      return;
    }
    setTurn(target > draft.page ? "next" : "prev");
    timer.current = setTimeout(() => {
      change({ page: target });
      setTurn(null);
    }, 380);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        !opened ||
        contents ||
        parent ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof HTMLElement &&
          e.target.closest(
            "input,textarea,select,button,[contenteditable],canvas,.stage",
          ))
      )
        return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        navigate(draft.page + 1);
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        navigate(draft.page - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (contents || parent) {
      lastFocus.current = document.activeElement as HTMLElement;
      if (!dialog.current?.open) dialog.current?.showModal();
    } else if (dialog.current?.open) {
      dialog.current.close();
      lastFocus.current?.focus();
    }
  }, [contents, parent]);
  const closeDialog = () => {
    setContents(false);
    setParent(false);
  };
  const exportDiscovery = () => {
    const data = {
      type: "interactive-book-design-preview",
      exportedAt: new Date().toISOString(),
      book: "形状的秘密",
      chapter: "会变高的圆锥",
      ...draft,
      before: { solid: "cone", radius: 1, height: initialHeight },
      note: draft.note,
      boundary: "本机设计样机记录；不是正式学习评价或真实课堂验收。",
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "形状的秘密-我的发现.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const start = () => {
    change({ started: true });
    navigate(2);
  };
  return (
    <div
      className={`book-app ${still ? "still" : ""} ${opened ? "is-open" : "is-closed"}`}
    >
      <header className="topbar">
        <button
          className="brand"
          onClick={() => setOpened(false)}
          aria-label="回到封面"
        >
          <span className="brand-mark">
            <Leaf size={20} />
          </span>
          <span>
            小小造型实验室<small>一本可以动手的书</small>
          </span>
        </button>
        <div className="header-actions">
          <span className="preview-tag">设计样机</span>
          <button onClick={() => setParent(true)}>家长带课</button>
        </div>
      </header>
      {!opened ? (
        <main className="cover-scene">
          <div className="cover-caption">
            <span className="eyebrow">THE LITTLE MAKER’S LIBRARY / 01</span>
            <h1>
              让好奇心，
              <br />
              翻开下一页。
            </h1>
            <p>
              从一个形状开始，
              <br />
              猜一猜，动手试，留下自己的发现。
            </p>
            <button className="primary" onClick={() => setOpened(true)}>
              <BookOpen size={18} />
              {draft.started ? "继续这本书" : "打开这本书"}
              <ArrowRight size={18} />
            </button>
            <span className="cover-note">亲子共读 · 观察、实验与创造</span>
          </div>
          <button
            className="closed-book"
            onClick={() => setOpened(true)}
            aria-label="打开形状的秘密"
          >
            <div className="cover-border">
              <span className="cover-series">小 小 造 型 实 验 室</span>
              <span className="cover-number">第一册</span>
              <span className="cover-title">
                形状的
                <br />
                秘密
              </span>
              <span className="cover-subtitle">从看见，到创造</span>
              <svg
                className="cover-art"
                viewBox="0 0 320 190"
                aria-hidden="true"
              >
                <ellipse cx="158" cy="165" rx="120" ry="12" fill="#16372f" />
                <path
                  d="M55 135 L110 45 L163 136 Q110 169 55 135"
                  fill="#cc9a79"
                />
                <ellipse cx="217" cy="139" rx="39" ry="14" fill="#9eaf97" />
                <path
                  d="M178 139 L178 89 L256 89 L256 139 Q217 165 178 139"
                  fill="#9eaf97"
                />
                <ellipse cx="217" cy="89" rx="39" ry="14" fill="#c2cbb1" />
                <circle cx="154" cy="157" r="21" fill="#d5bc7e" />
                <path
                  d="M74 146 L105 94"
                  stroke="#e8c5a9"
                  strokeWidth="2"
                  fill="none"
                />
              </svg>
              <span className="cover-footer">观察 · 猜想 · 试验 · 发现</span>
            </div>
          </button>
          <div className="desk-label">
            <span>01 — 08</span>
            <p>
              一册八章的设计
              <br />
              当前可体验第 1 章
            </p>
          </div>
        </main>
      ) : (
        <main className={`reading-desk ${closeup ? "closeup" : ""}`}>
          <div className="reader-heading">
            <button className="quiet" onClick={() => setContents(true)}>
              <List size={16} />
              全书目录
            </button>
            <span>
              第一章 <i>／</i> 会变高的圆锥
            </span>
            <button className="quiet" onClick={() => setOpened(false)}>
              合上书 <BookOpen size={16} />
            </button>
          </div>
          <div className="open-book" aria-busy={!!turn}>
            <div className="book-spine" aria-hidden="true" />
            {turn && (
              <div className={`turning-leaf ${turn}`} aria-hidden="true">
                <span>形状的秘密</span>
              </div>
            )}
            <section className="paper left-paper" aria-labelledby="page-title">
              <div className="running-head">
                <span>形状的秘密</span>
                <span>CHAPTER 01</span>
              </div>
              <div className="page-copy" key={draft.page}>
                <div className="section-mark">
                  <span>{String(draft.page + 1).padStart(2, "0")}</span>
                  <i />
                  {page.label}
                </div>
                <h1 id="page-title">
                  {page.title.split("\n").map((line, i) => (
                    <span key={line}>
                      {i > 0 && <br />}
                      {line}
                    </span>
                  ))}
                </h1>
                <p className="intro">{page.text}</p>
                {draft.page === 0 && (
                  <div className="field-note">
                    <span>今天的小问题</span>
                    <p>
                      变高的是外形，
                      <br />
                      还是连“名字”也变了？
                    </p>
                    <div className="note-line" />
                  </div>
                )}
                {draft.page === 1 && (
                  <fieldset
                    className="prediction-list"
                    disabled={draft.started}
                  >
                    <legend>
                      {draft.started ? "你实验前的猜想" : "我猜……"}
                    </legend>
                    {predictions.map((p, i) => (
                      <label
                        className={draft.prediction === p ? "selected" : ""}
                        key={p}
                      >
                        <input
                          type="radio"
                          name="prediction"
                          value={p}
                          checked={draft.prediction === p}
                          onChange={() => change({ prediction: p })}
                        />
                        <span className="pick-letter">
                          {String.fromCharCode(65 + i)}
                        </span>
                        {p}
                        {draft.prediction === p && <Check size={17} />}
                      </label>
                    ))}
                  </fieldset>
                )}
                {draft.page === 2 && (
                  <div className="prediction-memory">
                    <span>实验前，我猜</span>
                    <p>{draft.prediction ?? "还没有留下猜想"}</p>
                    <small>这条猜想会保留，不用担心猜错。</small>
                  </div>
                )}
                {draft.page === 3 && (
                  <div className="observation-list">
                    <p>
                      <span className="dot warm" />
                      高：{initialHeight.toFixed(1)} →{" "}
                      {draft.result?.toFixed(1) ?? "尚未记录"}
                    </p>
                    <p>
                      <span className="dot green" />
                      底面半径：保持 1
                    </p>
                    <p>
                      <span className="dot gold" />
                      一个圆底面，一个尖顶
                    </p>
                    <small>数值是模型单位，不是真实厘米。</small>
                  </div>
                )}
                {draft.page === 4 && (
                  <div className="transfer">
                    <p className="mini-label">我的发现</p>
                    {(
                      [
                        ["height", "高变了，底面大小没有变"],
                        ["base", "高和底面大小都变了"],
                      ] as const
                    ).map(([value, text]) => (
                      <label
                        key={value}
                        className={
                          draft.transferChoice === value ? "selected" : ""
                        }
                      >
                        <input
                          type="radio"
                          name="transfer"
                          checked={draft.transferChoice === value}
                          onChange={() =>
                            change({
                              transferChoice: value,
                              transferChecked: false,
                            })
                          }
                        />
                        {text}
                      </label>
                    ))}
                    <button
                      className="ink-link"
                      disabled={
                        !draft.transferChoice ||
                        Math.abs(draft.transferHeight - initialHeight) < 0.05
                      }
                      onClick={() => change({ transferChecked: true })}
                    >
                      看看这次的证据 <ArrowRight size={16} />
                    </button>
                    {draft.transferChecked && (
                      <p className="feedback" role="status">
                        {draft.transferChoice === "height"
                          ? "你的选择与模型一致：只改了高，两个圆形底面大小都没变。"
                          : "再看底面的边界：这次它没有变大。旋钮只改变了高，你可以再观察一次。"}
                      </p>
                    )}
                  </div>
                )}
                {draft.page === 5 && (
                  <div className="reflection">
                    <label htmlFor="discovery-note">我看到……所以我觉得……</label>
                    <textarea
                      id="discovery-note"
                      maxLength={500}
                      rows={3}
                      value={draft.note}
                      onChange={(e) => change({ note: e.target.value })}
                      placeholder="说一句发现，请家长帮你记下来。"
                    />
                    <label className="author">
                      这句话由{" "}
                      <select
                        value={draft.author}
                        onChange={(e) =>
                          change({ author: e.target.value as Draft["author"] })
                        }
                      >
                        <option value="parent-scribed">家长代记</option>
                        <option value="self">自己填写</option>
                      </select>
                    </label>
                    <div className="export-actions">
                      <button className="ink-link" onClick={exportDiscovery}>
                        <Download size={16} />
                        导出发现
                      </button>
                      <button
                        className="ink-link"
                        onClick={() => window.print()}
                      >
                        打印发现卡
                      </button>
                    </div>
                  </div>
                )}
                <p className="page-whisper">{page.prompt}</p>
                {draft.page === 0 && (
                  <button className="ink-link" onClick={() => navigate(1)}>
                    翻页，猜一猜 <ArrowRight size={17} />
                  </button>
                )}
                {draft.page === 1 && (
                  <button
                    className="primary"
                    disabled={!draft.prediction}
                    onClick={start}
                  >
                    {draft.started ? "回到我的实验" : "带着猜想试一试"}
                    <ArrowRight size={17} />
                  </button>
                )}
                {draft.page === 2 && !draft.started && (
                  <button className="primary" onClick={() => navigate(1)}>
                    先留一个猜想 <ArrowLeft size={17} />
                  </button>
                )}
                {draft.page === 3 && draft.result === null && (
                  <button className="ink-link" onClick={() => navigate(2)}>
                    返回实验，记下变化 <ArrowLeft size={16} />
                  </button>
                )}
              </div>
              <footer className="page-footer">
                <span>小小造型实验室</span>
                <b>{draft.page * 2 + 4}</b>
              </footer>
            </section>
            <section className="paper right-paper" aria-label={page.figure}>
              <div className="running-head">
                <span>立体观察室</span>
                <span>图 1.{draft.page + 1}</span>
              </div>
              <div className="figure-caption">
                <span className="figure-line" />
                <span>{page.figure}</span>
              </div>
              <div
                className={`stage ${compare ? "comparison" : ""}`}
                aria-label="可旋转的立体模型"
                tabIndex={0}
              >
                <Suspense
                  fallback={
                    <div className="stage-loading">正在把形状放到书页上…</div>
                  }
                >
                  <ExperimentStage
                    height={height}
                    compare={compare}
                    cylinder={cylinder}
                    flat={flat}
                    cameraKey={cameraKey}
                  />
                </Suspense>
              </div>
              {compare && (
                <div className="compare-labels">
                  <span>
                    原来 <b>高 1.4</b>
                  </span>
                  <span>
                    {draft.result === null ? "等待你的实验" : "这一次"}
                    <b>高 {(draft.result ?? initialHeight).toFixed(1)}</b>
                  </span>
                </div>
              )}
              <div className="model-tools">
                <span>
                  {flat
                    ? "平面示意"
                    : compare
                      ? "同尺度、同基线对比"
                      : "拖动模型，换个角度看"}
                </span>
                <button
                  aria-label="恢复观察角度"
                  onClick={() => setCameraKey((k) => k + 1)}
                  disabled={flat}
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  aria-label={closeup ? "回到书页" : "靠近实验"}
                  onClick={() => setCloseup((c) => !c)}
                >
                  {closeup ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
              </div>
              {draft.page === 2 || draft.page === 4 ? (
                <div className="experiment-controls">
                  <label htmlFor="height-slider">
                    <span>改变高</span>
                    <output>
                      {height.toFixed(1)}
                      <small> 模型单位</small>
                    </output>
                  </label>
                  <input
                    id="height-slider"
                    type="range"
                    min="0.8"
                    max="3.2"
                    step="0.1"
                    value={height}
                    disabled={!cylinder && !draft.started}
                    onChange={(e) =>
                      change(
                        cylinder
                          ? {
                              transferHeight: Number(e.target.value),
                              transferChecked: false,
                            }
                          : { height: Number(e.target.value) },
                      )
                    }
                  />
                  <div className="range-ends">
                    <span>矮一些</span>
                    <span>高一些</span>
                  </div>
                  <p>
                    <span className="fixed-dot" />
                    底面大小保持不变
                  </p>
                  {!cylinder && (
                    <button
                      className="record-button"
                      disabled={
                        !draft.started ||
                        Math.abs(draft.height - initialHeight) < 0.05
                      }
                      onClick={() => {
                        change({ result: draft.height });
                        navigate(3);
                      }}
                    >
                      记下这次变化 <ArrowRight size={16} />
                    </button>
                  )}
                </div>
              ) : draft.page === 5 ? (
                <div className="discovery-stamp">
                  <Sparkles size={22} />
                  <div>
                    <strong>
                      {completed ? "留下了一个发现" : "发现，正在发生"}
                    </strong>
                    <p>
                      {completed
                        ? "这枚印章纪念本次探索。"
                        : "完成实验、换个对象试试，再留一句发现。"}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="figure-note">
                  <span>{compare ? "观察笔记" : "观察提示"}</span>
                  <p>
                    {compare
                      ? draft.result === null
                        ? "还没有结果。回到实验，改变一次高并留下记录。"
                        : "它们的高不同，圆形底面和尖顶的关系还在。"
                      : "底面像一个圆，顶端收成一个尖点。"}
                  </p>
                </div>
              )}
              <footer className="page-footer">
                <span>
                  {cylinder ? "换个对象，检验想法" : "每一次观察，都是一个开始"}
                </span>
                <b>{draft.page * 2 + 5}</b>
              </footer>
            </section>
          </div>
          <nav className="reading-controls" aria-label="书页导航">
            <button
              className="icon-button"
              aria-label="上一跨页"
              disabled={draft.page === 0 || !!turn}
              onClick={() => navigate(draft.page - 1)}
            >
              <ChevronLeft size={20} />
            </button>
            <div className="chapter-progress">
              {spreads.map((s, i) => (
                <button
                  key={s.label}
                  aria-label={`第${i + 1}跨页：${s.label}`}
                  aria-current={i === draft.page ? "step" : undefined}
                  className={i === draft.page ? "active" : ""}
                  onClick={() => navigate(i)}
                >
                  <i />
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
            <button
              className="icon-button"
              aria-label="下一跨页"
              disabled={draft.page === spreads.length - 1 || !!turn}
              onClick={() => navigate(draft.page + 1)}
            >
              <ChevronRight size={20} />
            </button>
          </nav>
          <div className="reader-status">
            <span role="status">{notice}</span>
            <span>
              <button onClick={() => setFlat((f) => !f)} aria-pressed={flat}>
                {flat ? "切回立体" : "平面示意"}
              </button>
              <i>·</i>
              <button onClick={() => setStill((s) => !s)} aria-pressed={still}>
                {still ? "开启动画" : "减少动画"}
              </button>
            </span>
          </div>
        </main>
      )}
      <dialog ref={dialog} className="book-dialog" onCancel={closeDialog}>
        <div className="dialog-top">
          <span className="eyebrow">
            {contents ? "CONTENTS" : "FOR PARENTS"}
          </span>
          <button
            className="icon-button"
            aria-label="关闭面板"
            onClick={closeDialog}
          >
            <X size={22} />
          </button>
        </div>
        {contents ? (
          <>
            <h2>形状的秘密</h2>
            <p>一册八章，慢慢发现。</p>
            <ol className="contents-list">
              {chapters.map(([title, desc], i) => (
                <li key={title}>
                  <button
                    disabled={i !== 0}
                    onClick={() => {
                      change({ page: 0 });
                      setOpened(true);
                      closeDialog();
                    }}
                  >
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <strong>{title}</strong>
                      <small>{desc}</small>
                    </div>
                    <em>{i === 0 ? "体验样板章" : "规划中"}</em>
                  </button>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <>
            <h2>陪孩子，找到证据。</h2>
            <p>本章只研究：改变高度后，直圆锥的哪些特征保持不变。</p>
            <div className="parent-sections">
              <section>
                <h3>怎么问</h3>
                <p>
                  “你猜会怎样？”“你改了哪里？”“能指给我看，哪些地方没变吗？”先听孩子解释，再补充名称。
                </p>
              </section>
              <section>
                <h3>怎么做</h3>
                <p>
                  约 12
                  分钟屏幕探索后，离开屏幕，用黏土捏两个高矮不同的圆锥。接受孩子自己的配色与造型。
                </p>
              </section>
              <section>
                <h3>模型的边界</h3>
                <p>
                  只改变直圆锥的高，底面半径固定为
                  1。单位是模型单位，网格片不是数学上的面。这里没有学习体积公式。
                </p>
              </section>
              <section>
                <h3>记录意味着什么</h3>
                <p>
                  印章表示完成本次探索。文字由孩子或家长填写，不自动评判理解质量。样机只在本机保存，不连接正式学习账号。
                </p>
              </section>
            </div>
            <button className="primary" onClick={closeDialog}>
              回到孩子的书页 <ArrowRight size={17} />
            </button>
          </>
        )}
      </dialog>
      <article className="print-card">
        <p>小小造型实验室 · 第一册</p>
        <h1>我的发现：会变高的圆锥</h1>
        <p>我的猜想：{draft.prediction ?? "还没有记录"}</p>
        <p>
          原来的高：1.4；这次的高：{draft.result?.toFixed(1) ?? "还没有记录"}
          ；底面半径：1（模型单位）
        </p>
        <p>
          我看到：
          {draft.note || "________________________________________________"}
        </p>
        <p>
          记录方式：
          {draft.author === "parent-scribed" ? "家长代记" : "自己填写"}
        </p>
        <p>画一画，或捏两个高矮不同的圆锥。它们有哪些地方一样？</p>
        <div className="drawing-space" />
        <p>
          孩子的话 / 家长观察：________________________________________________
        </p>
        <small>
          设计样机 · 本次探索记录，不代表能力评价。日期：____________
        </small>
      </article>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<BookPreview />);
