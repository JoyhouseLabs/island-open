import { Link, Navigate, useNavigate } from "react-router";
import LibraryShelf, { useLibraryBooks, usesGuide } from "./LibraryShelf";
import { useGuideReading } from "../companion/IslandGuide";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, NotebookPen } from "lucide-react";
import { readingPageRange } from "@island/contracts";
import type {
  CompanionFocus,
  AuthConfig,
  ReadingPassage,
  User,
} from "@island/contracts";
import { api, RequestError } from "../api";
import EmailLoginForm from "../auth/EmailLoginForm";
import HostedSource from "./HostedSource";
import LocalSource from "./LocalSource";
import { ReadingDevices, type ReadingVoice } from "./ReadingDevices";
import { persistDrafts, readDrafts, type ReadingDrafts } from "./readingDrafts";
import { PassageDirectory } from "./PassageDirectory";
import "./guided.css";

type Note = {
  id: string;
  version: number;
  passage_id: string;
  title: string;
  body: string;
};
type Reading = {
  readerPdf?: string | null;
  pdfPage?: number | null;
  unguided?: boolean;
  title: string;
  version: number;
  passages: ReadingPassage[];
  passageId: string;
  revision: number;
  notes: Note[];
  dictations?: {
    id: string;
    version: number;
    passageId: string;
    text: string;
  }[];
  focus?: CompanionFocus;
  pairedDevices?: number;
  voice?: ReadingVoice;
};
const message = (e: unknown) =>
  e instanceof RequestError
    ? e.message
    : "暂时连接不上 Island，请检查网络后重试。";
const send = (method: string, data: unknown) => ({
  method,
  body: JSON.stringify(data),
});

function pendingBook() {
  try {
    return sessionStorage.getItem("guided-open-book");
  } catch {
    return null;
  }
}

// Old browser bookmarks and login callbacks use the same shelf and reader.
// Installed Android clients need the original URL for their native voice bridge.
export default function GuidedReader({ bookId }: { bookId?: string }) {
  const android = /IslandReadingAndroid\/\d+/.test(navigator.userAgent);
  const [linked] = useState(
    () => new URLSearchParams(location.search).get("book") || pendingBook(),
  );
  useEffect(() => {
    try {
      sessionStorage.removeItem("guided-open-book");
    } catch {
      /* optional */
    }
  }, []);
  if (!bookId && !android) {
    return (
      <Navigate
        replace
        to={
          linked && /^[a-z0-9-]{2,40}$/.test(linked)
            ? "/books/" + linked
            : "/books"
        }
      />
    );
  }
  return <ReadingSession bookId={bookId ?? linked ?? ""} android={android} />;
}

function InstalledShelf({
  userId,
  choose,
}: {
  userId: string;
  choose: (id: string) => void;
}) {
  const books = useLibraryBooks(userId);
  const navigate = useNavigate();
  return (
    <>
      <h1>林间书屋</h1>
      <LibraryShelf
        books={books}
        open={(book) =>
          usesGuide(book)
            ? choose(book.id)
            : navigate("/books/" + encodeURIComponent(book.id))
        }
      />
    </>
  );
}

function ReadingSession({
  bookId,
  android,
}: {
  bookId: string;
  android: boolean;
}) {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<AuthConfig>();
  const [selected, select] = useState("");
  const [error, fail] = useState("");
  const [ready, setReady] = useState(false);
  const load = async () => {
    setReady(false);
    fail("");
    try {
      const [auth, me] = await Promise.all([
        api<AuthConfig>("/auth/config"),
        api<User>("/auth/me").catch((e) => {
          if (e instanceof RequestError && e.status === 401) return null;
          throw e;
        }),
      ]);
      setConfig(auth);
      setUser(me);
      if (me && me.provider !== "guest") {
        let initial = bookId;
        if (android && !initial) {
          try {
            initial = localStorage.getItem("guided-book:" + me.id) ?? "";
          } catch {
            /* optional */
          }
        }
        select(initial);
      } else select("");
    } catch (e) {
      fail(message(e));
    } finally {
      setReady(true);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  function choose(id: string, account = user) {
    if (account && android) {
      try {
        const key = "guided-book:" + account.id;
        if (id) localStorage.setItem(key, id);
        else localStorage.removeItem(key);
      } catch {
        /* Continue in memory. */
      }
    }
    if (!id && !android) navigate("/books", { replace: true });
    else select(id);
  }
  return (
    <main className="guided">
      {!selected && !android && (
        <header>
          <Link to="/books">返回书架</Link>
        </header>
      )}
      {error && (
        <p role="alert">
          {error} <button onClick={() => void load()}>重试</button>
        </p>
      )}
      {error ? null : !ready ? (
        <p>正在打开书架…</p>
      ) : !user || user.provider === "guest" ? (
        <section>
          <small className="guided-eyebrow">林间书屋 · 小墨书童</small>
          <h1>读一段，记下自己的想法</h1>
          <p>登录后可读原书、查看导读和保存私人笔记。</p>
          {config?.joyhouse && (
            <a
              href="/api/auth/joyhouse/start?returnTo=%2Fread-along"
              onClick={() => {
                try {
                  if (bookId)
                    sessionStorage.setItem("guided-open-book", bookId);
                } catch {
                  /* optional */
                }
              }}
            >
              使用微信登录
            </a>
          )}
          {config?.email && (
            <EmailLoginForm reset={!!config.emailReset} onSignedIn={load} />
          )}
          {config?.development && (
            <button
              onClick={() =>
                void api("/auth/development", send("POST", { name: "demo" }))
                  .then(load)
                  .catch((e) => fail(message(e)))
              }
            >
              本地开发账号登录
            </button>
          )}
        </section>
      ) : selected ? (
        <Reader
          key={user.id + selected}
          userId={user.id}
          reauthenticate={() => void load()}
          bookId={selected}
          back={() => choose("")}
        />
      ) : (
        <InstalledShelf userId={user.id} choose={choose} />
      )}
    </main>
  );
}

function Reader({
  bookId,
  userId,
  back,
  reauthenticate,
}: {
  bookId: string;
  userId: string;
  back: () => void;
  reauthenticate: () => void;
}) {
  const androidVersion = Number(/IslandReadingAndroid\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0);
  const showGuide = androidVersion === 0;
  const path = "/guided/books/" + encodeURIComponent(bookId);
  const draftStore = "island:reading-draft:" + userId + ":" + bookId;
  const [state, setState] = useState<Reading>();
  const [notice, say] = useState(""),
    [problem, fail] = useState(""),
    [connection, network] = useState("");
  const [expired, expire] = useState(false),
    [busy, working] = useState(false),
    [review, setReview] = useState(false);
  const [drafts, setDrafts] = useState<ReadingDrafts>(() => {
    try {
      return readDrafts(sessionStorage, draftStore);
    } catch {
      return {};
    }
  });
  const [jump, jumpTo] = useState<{ page: number }>();
  const guideCard = useRef<HTMLElement>(null);
  const [draftStored, stored] = useState(true);
  const cursor = useRef(0),
    writing = useRef(false),
    notebook = useRef<HTMLTextAreaElement>(null),
    top = useRef<HTMLElement>(null);
  const currentReading = useRef<Reading | undefined>(undefined);
  useEffect(() => {
    currentReading.current = state;
  }, [state]);
  const focusNote = useCallback(() => {
    setReview(false);
    requestAnimationFrame(() => {
      notebook.current?.focus();
      notebook.current?.scrollIntoView({ block: "center" });
    });
  }, []);
  useEffect(() => {
    try {
      stored(persistDrafts(sessionStorage, draftStore, drafts));
    } catch {
      stored(false);
    }
  }, [drafts, draftStore]);
  const update = useCallback(async () => {
    const ticket = ++cursor.current;
    try {
      const next = await api<Reading>(path);
      if (ticket !== cursor.current) return;
      setState(next);
      network("");
      expire(false);
    } catch (e) {
      if (ticket !== cursor.current) return;
      if (e instanceof RequestError && [401, 403, 404].includes(e.status)) {
        setState(undefined);
        expire(e.status === 401 || e.status === 403);
      }
      network(message(e));
    }
  }, [path]);
  useEffect(() => {
    let polling = false;
    const poll = () => {
      if (!document.hidden && !writing.current && !polling) {
        polling = true;
        void update().finally(() => {
          polling = false;
        });
      }
    };
    poll();
    const timer = setInterval(poll, 5000);
    window.addEventListener("focus", poll);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    const returnToNote = (event: Event) => {
      const detail = (
        event as CustomEvent<{ book: string; passage: string; version: number }>
      ).detail;
      const current = currentReading.current;
      if (!detail || !current) return;
      if (
        detail.book !== bookId ||
        current.passageId !== detail.passage ||
        current.version !== detail.version
      ) {
        setReview(false);
        fail("阅读位置已经改变。请打开刚才对话的书和段落，再保存感想。");
        return;
      }
      focusNote();
    };
    window.addEventListener("island-reading-note", returnToNote);
    return () => {
      clearInterval(timer);
      cursor.current++;
      window.removeEventListener("focus", poll);
      window.removeEventListener("online", poll);
      document.removeEventListener("visibilitychange", poll);
      window.removeEventListener("island-reading-note", returnToNote);
    };
  }, [update, focusNote, bookId]);
  async function perform(action: () => Promise<unknown>, success = "") {
    if (writing.current) return false;
    writing.current = true;
    working(true);
    cursor.current++;
    fail("");
    say("");
    try {
      await action();
      say(success);
      await update();
      return true;
    } catch (e) {
      fail(message(e));
      if (e instanceof RequestError && [401, 403, 404, 409].includes(e.status))
        await update();
      return false;
    } finally {
      writing.current = false;
      working(false);
    }
  }
  useEffect(() => {
    if (!state?.title) return;
    const originalTitle = document.title;
    document.title = state.title + " · 小墨书童";
    return () => { document.title = originalTitle; };
  }, [state?.title]);
  const active = state?.passages.find(p=>p.id===state.passageId);
  useGuideReading(
    !state?.readerPdf && !state?.focus?.card ? state?.title : undefined,
    active?.page,
    undefined,
    active?.question,
    bookId,
  );
  if (!state)
    return (
      <section>
        <button onClick={back}>返回书架</button>
        <p role="status">{connection || "正在读取…"}</p>
        {connection && (
          <button onClick={expired ? reauthenticate : () => void update()}>
            {expired ? "重新登录" : "重新连接"}
          </button>
        )}
      </section>
    );
  const index = state.passages.findIndex((p) => p.id === state.passageId),
    passage = state.passages[index];
  if (!passage)
    return (
      <section>
        <p>这本书的导读发生变化。</p>
        <button onClick={back}>返回书架</button>
      </section>
    );
  const key = state.version + "/" + passage.id,
    draft = drafts[key],
    target = { version: state.version, passageId: passage.id };
  const move = async (id: string, study = false) => {
    const next = state.passages.find(p => p.id === id);
    if (!next) return;
    const resetPage = !showGuide && state.readerPdf && state.pdfPage !== next.page;
    if ((id !== passage.id || resetPage) && !await perform(() =>
      api(path + "/position", send("PUT", { ...target, passageId: id, revision: state.revision })),
    )) return;
    if (study) {
      if (showGuide) guideCard.current?.scrollIntoView({ block: "start" });
    } else {
      jumpTo({ page: next.page });
      top.current?.scrollIntoView({ block: "start" });
    }
  };
  const shareExcerpt = (text: string) => perform(
    () => api(path + "/excerpt", send("PUT", { ...target, text })),
    "摘选已发送，已配对的眼镜可在十分钟内读取。",
  );
  const card = state.focus?.card;
  const chooseCard = (code: string | null) => perform(() => api(path + "/focus", send("PUT", {
    card: code, revision: state.focus?.revision ?? 0,
  })));
  const count = state.pairedDevices ?? 0;
  const incoming = state.dictations?.find(item => item.version === state.version && item.passageId === passage.id);
  const alreadyImported = !!incoming && draft?.received?.includes(incoming.id);
  const combined = incoming && !alreadyImported
    ? [draft?.text, incoming.text].filter(Boolean).join("\n")
    : draft?.text ?? "";
  const clearIncoming = () => incoming && api(path + "/dictations/" + incoming.id, { method: "DELETE" });
  const receive = () => {
    if (!incoming || combined.length > 1000) return;
    void perform(async () => {
      if (!alreadyImported) {
        setDrafts(d => ({ ...d, [key]: { id: crypto.randomUUID(), text: combined,
          received: [...(draft?.received ?? []), incoming.id] } }));
      }
      await clearIncoming();
    }, "口述已填入，核对后点「保存感想」。");
  };
  const noticeArea = (
    <div className="reading-feedback" aria-live="polite">
      {problem && <p role="alert">{problem}</p>}
      {notice && <p role="status">{notice}</p>}
      {connection && (
        <p role="alert">
          {connection} <button onClick={() => void update()}>重新连接</button>
        </p>
      )}
    </div>
  );
  const bookNotes = (
    <>
      {!state.notes.length && (
        <p>还没有已保存的笔记。可以回到任一段，记下一件想亲自尝试的事。</p>
      )}
      {state.notes.map((n) => (
        <div className="reading-note" key={n.id}>
          <small>
            {n.title} · 版本 {n.version}
          </small>
          <p>{n.body}</p>
        </div>
      ))}
    </>
  );
  return (
    <article ref={top} className="reading-workspace">
      <nav aria-label="本书导航" className="reader-top">
        <button
          aria-label={review ? "继续阅读当前段" : "返回书架"}
          title={review ? "继续阅读当前段" : "返回书架"}
          onClick={review ? () => setReview(false) : back}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <h1 title={card?.title || state.title}>{card?.title || state.title}</h1>
        {!card && !review && <button
          aria-label={`本书笔记（${state.notes.length}）`}
          title="本书笔记"
          onClick={() => {
            jumpTo(undefined);
            setReview(true);
            top.current?.scrollIntoView();
          }}
        >
          <NotebookPen size={21} aria-hidden="true" />
        </button>}
        <ReadingDevices
          androidVersion={androidVersion}
          focusRevision={state.focus?.revision}
          focusTools={state.focus && <form className="pair-form" onSubmit={event => {
            event.preventDefault();
            const value = new FormData(event.currentTarget).get("cardCode");
            if (typeof value === "string" && value.trim()) void chooseCard(value.trim().toUpperCase());
          }}>
            <label>实体卡编号<input name="cardCode" placeholder="XM-001" maxLength={32} required /></label>
            <button disabled={busy || !!state.voice?.status}>打开卡片</button>
            <a href="/cards/XM-001.html" download="XM-001.html">下载可打印示例卡</a>
          </form>}
          feedback={noticeArea}
          paired={count}
          title={card?.title || passage.title}
          voice={!card && state.unguided ? { enabled: false } : state.voice}
          busy={busy}
          book={bookId}
          passage={passage.id}
          version={state.version}
          pair={(code) =>
            perform(
              () => api(path + "/pair", send("POST", { code })),
              "配对成功，可以从眼镜翻段。",
            )
          }
          disconnect={() =>
            perform(
              () => api(path + "/devices", send("DELETE", {})),
              "已断开本次登录配对的眼镜。",
            )
          }
          stop={(id) =>
            perform(
              () =>
                api(
                  path + "/voice/" + encodeURIComponent(id),
                  send("DELETE", {}),
                ),
              "已提交结束请求。",
            )
          }
        />
      </nav>
      {card ? <section className="reading-card">
        <small>{card.source}</small>
        <h2>{card.title}</h2><p>{card.evidence}</p>
        <p>{card.guide}</p><div className="reading-prompt"><h3>小墨问</h3><p>{card.question}</p></div>
        <button disabled={busy || !!state.voice?.status} onClick={() => void chooseCard(null)}>
          回到《{state.title}》{state.pdfPage ? `第 ${state.pdfPage} 页` : ""}
        </button>
        {noticeArea}
      </section> : review ? <section>
        <h2>本书笔记 · {state.notes.length} 条</h2>
        {bookNotes}
      </section> : <>

      {state.readerPdf && <HostedSource bookId={bookId} title={state.title} key={state.readerPdf}
        url={"/api" + path + "/pdf"} bookmark={draftStore + ":page:" + state.readerPdf}
        sharedPage={state.pdfPage ?? null} startPage={passage.page}
        syncPage={page => perform(() => api(path + "/position", send("PUT", { page, version: state.version, revision: state.revision })))}
        showGuide={showGuide} activePassage={passage.id} paired={count > 0} share={shareExcerpt}
        passages={state.passages} jump={jump} busy={busy} study={id => void move(id, true)} />}
      <div className="reading-progress">
        <span>
          第 {index + 1} / {state.passages.length} 段
        </span>
        <progress
          max={state.passages.length}
          value={index + 1}
          aria-label="段落位置"
        />
      </div>
      <PassageDirectory passages={state.passages} current={passage} busy={busy} onChoose={move} />
      {noticeArea}
      {state.unguided && !showGuide && <p>本页暂无导读。</p>}
      {showGuide && <section ref={guideCard} className="reading-card">
        <small className="guided-eyebrow">
          {passage.source} · PDF 第 {readingPageRange(passage)} 页
        </small>
        <h2>{passage.title}</h2>
        {passage.text && <blockquote>{passage.text}</blockquote>}
        <p>{passage.guide}</p>
        <div className="reading-prompt">
          <h3>小墨问</h3>
          <p>{passage.question}</p>
          <button onClick={focusNote}>记下我的想法</button>
        </div>
        <div className="reading-actions">
          <button
            disabled={busy || index === 0}
            onClick={() => void move(state.passages[index - 1]!.id)}
          >
            上一段
          </button>
          {index + 1 === state.passages.length ? (
            <button
              onClick={() => {
                jumpTo(undefined);
                setReview(true);
                top.current?.scrollIntoView();
              }}
            >
              回顾本书笔记
            </button>
          ) : (
            <button
              className="guided-primary"
              disabled={busy}
              onClick={() => void move(state.passages[index + 1]!.id)}
            >
              下一段
            </button>
          )}
        </div>
      </section>}
      {!showGuide && !state.readerPdf && passage.text && <section aria-label="本段原文"><p>{passage.text}</p></section>}
      {!state.readerPdf && <LocalSource passage={passage} busy={busy} paired={count > 0} share={shareExcerpt} />}
      {(!state.unguided || showGuide) && <section>
        <h2>私人笔记</h2>
        {incoming && <div className="reading-note" aria-live="polite">
          <small>眼镜发来的口述</small>
          <p>{incoming.text}</p>
          {combined.length > 1000 && <p>合并后超过 1000 字，请先保存或缩短输入框中的文字。</p>}
          <button disabled={busy || combined.length > 1000} onClick={receive}>
            {alreadyImported ? "确认已接收" : draft?.text ? "追加到草稿" : "填入私人笔记"}
          </button>
          <button disabled={busy} onClick={() => void perform(async () => { await clearIncoming(); })}>忽略这条口述</button>
        </div>}
        <label>
          这一段让我想到
          <textarea
            data-passage={passage.id}
            data-version={state.version}
            ref={notebook}
            maxLength={1000}
            disabled={busy}
            value={draft?.text ?? ""}
            onChange={(e) => {
              const text = e.target.value;
              setDrafts((d) => {
                const next = { ...d };
                if (text) next[key] = { ...d[key], id: crypto.randomUUID(), text };
                else delete next[key];
                return next;
              });
            }}
          />
        </label>
        <small>
          {draft?.text
            ? draftStored
              ? "草稿保留在本标签页，刷新后可以继续。"
              : "暂时只能在当前页面保留草稿，请先保存。"
            : "点击保存后才会写入你的账号。"}
        </small>
        <button
          disabled={busy || !draft?.text.trim()}
          onClick={() =>
            void perform(async () => {
              await api(
                path + "/notes",
                send("POST", { ...target, ...draft! }),
              );
              setDrafts((d) => {
                if (d[key]?.id !== draft!.id) return d;
                const next = { ...d };
                delete next[key];
                return next;
              });
            }, "已保存私人笔记。")
          }
        >
          保存感想
        </button>
        {state.notes
          .filter(
            (n) => n.version === state.version && n.passage_id === passage.id,
          )
          .map((n) => (
            <div key={n.id} className="reading-note">
              <small>本段已保存</small>
              <p>{n.body}</p>
            </div>
          ))}
      </section>}
      </>}
    </article>
  );
}
