import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthConfig, Book, ReadingPassage, User } from "@island/contracts";
import { api, RequestError } from "../api";
import EmailLoginForm from "../auth/EmailLoginForm";
import LocalSource from "./LocalSource";
import "./guided.css";

type ShelfBook = Pick<Book, "id" | "title" | "author"> & {count:number};
type Note = {
  id: string;
  version: number;
  passage_id: string;
  title: string;
  body: string;
};
type Reading = {
  title: string;
  version: number;
  passages: ReadingPassage[];
  passageId: string;
  revision: number;
  notes: Note[];
  voice?: { enabled: boolean; id?: string; status?: string };
};
const message = (e: unknown) =>
  e instanceof Error ? e.message : "读取失败，请重试。";
const send = (method: string, data: unknown) => ({
  method,
  body: JSON.stringify(data),
});

export default function GuidedReader() {
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<AuthConfig>();
  const [books, setBooks] = useState<ShelfBook[]>([]);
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
        const {books:shelf} = await api<{ books: ShelfBook[] }>("/guided/books");
        setBooks(shelf);
        const last = localStorage.getItem("guided-book:" + me.id);
        select(shelf.some((b) => b.id === last) ? last! : "");
      }
    } catch (e) {
      fail(message(e));
    } finally {
      setReady(true);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  function choose(id: string) {
    if (user) localStorage.setItem("guided-book:" + user.id, id);
    select(id);
  }
  return (
    <main className="guided">
      <header>
        <a href="/books">林间书屋</a>
        <span>岛上精读</span>
      </header>
      {error && (
        <p role="alert">
          {error} <button onClick={() => void load()}>重试</button>
        </p>
      )}
      {!ready ? (
        <p>正在打开书架…</p>
      ) : !user || user.provider === "guest" ? (
        <section>
          <h1>登录你的精读书架</h1>
          <p>阅读位置和私人笔记只对你可见。</p>
          {config?.joyhouse && (
            <a href="/api/auth/joyhouse/start?returnTo=%2Fread-along">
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
          bookId={selected}
          back={() => choose("")}
        />
      ) : (
        <section>
          <h1>精读书架</h1>
          {books.map((b) => (
            <button
              key={b.id}
              className="book-choice"
              onClick={() => choose(b.id)}
            >
              <b>{b.title}</b>
              <small>
                {b.author} · {b.count} 段
              </small>
            </button>
          ))}
          {!books.length && <p>暂无已发布的精读书。</p>}
        </section>
      )}
    </main>
  );
}

function Reader({ bookId, back }: { bookId: string; back: () => void }) {
  const path = "/guided/books/" + encodeURIComponent(bookId);
  const [state, setState] = useState<Reading>();
  const [notice, say] = useState("");
  const [busy, working] = useState(false);
  const [code, setCode] = useState("");
  const [drafts, setDrafts] = useState<
    Record<string, { id: string; text: string }>
  >({});
  const seq = useRef(0),
    writing = useRef(false);
  const refresh = useCallback(async () => {
    const ticket = ++seq.current;
    const next = await api<Reading>(path);
    if (ticket === seq.current) setState(next);
  }, [path]);
  useEffect(() => {
    const update = () => {
      if (!document.hidden && !writing.current)
        void refresh().catch((e) => {
          if (e instanceof RequestError && [401, 403, 404].includes(e.status))
            setState(undefined);
          say(message(e));
        });
    };
    update();
    const timer = setInterval(update, 5000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      seq.current++;
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [refresh]);
  async function perform(action: () => Promise<unknown>, success = "") {
    if (writing.current) return;
    writing.current = true;
    working(true);
    seq.current++;
    say("");
    try {
      await action();
      await refresh();
      say(success);
    } catch (e) {
      say(message(e));
      if (e instanceof RequestError && e.status === 409)
        await refresh().catch(() => {});
    } finally {
      writing.current = false;
      working(false);
    }
  }
  if (!state)
    return (
      <section>
        <button onClick={back}>回到精读书架</button>
        <p role="status">{notice || "正在读取…"}</p>
      </section>
    );
  const index = state.passages.findIndex((p) => p.id === state.passageId);
  const passage = state.passages[index]!;
  const key = state.version + "/" + passage.id;
  const draft = drafts[key];
  const target = { version: state.version, passageId: passage.id };
  const move = (id: string) =>
    perform(() =>
      api(
        path + "/position",
        send("PUT", { ...target, passageId: id, revision: state.revision }),
      ),
    );
  return (
    <article>
      <button onClick={back}>‹ 精读书架</button>
      <h1>{state.title}</h1>
      <label>
        目录
        <select
          disabled={busy}
          value={passage.id}
          onChange={(e) => void move(e.target.value)}
        >
          {state.passages.map((p, i) => (
            <option key={p.id} value={p.id}>
              {i + 1}. {p.title}
            </option>
          ))}
        </select>
      </label>
      <section>
        <small>
          {passage.source} · PDF 第 {passage.page} 页
        </small>
        <h2>{passage.title}</h2>
        {passage.text && <blockquote>{passage.text}</blockquote>}
        <p>{passage.guide}</p>
        <h3>小墨问</h3>
        <p>{passage.question}</p>
        {state.voice?.enabled && <aside aria-label="声网实时伴读">
          <strong>和小墨聊本段</strong>
          <p>{state.voice.status==="requested" ? "已收到对话请求，请在安卓应用里确认使用麦克风。" :
            state.voice.status==="active" ? "声网会话已创建。" : "确认后，麦克风音频将由声网和配置的语音、模型服务处理。私人笔记需另行确认保存。"}
          </p>
          {navigator.userAgent.includes("IslandReadingAndroid/2") && (!state.voice.status || state.voice.status==="requested")
            ? <a href={"island-reading://voice?"+new URLSearchParams({book:bookId,passage:passage.id,version:String(state.version),...(state.voice.id?{request:state.voice.id}:{})})}>打开安卓语音对话</a>
            : !navigator.userAgent.includes("IslandReadingAndroid/2") && <small>请在新版 Island 安卓应用里使用实时语音。</small>}
          {state.voice.id && <button disabled={busy} onClick={()=>void perform(()=>api(path+"/voice/"+state.voice!.id,{method:"DELETE"}))}>结束或取消对话</button>}
        </aside>}

        <div className="reading-actions">
          <button
            disabled={busy || index === 0}
            onClick={() => void move(state.passages[index - 1]!.id)}
          >
            上一段
          </button>
          <button
            disabled={busy || index === state.passages.length - 1}
            onClick={() => void move(state.passages[index + 1]!.id)}
          >
            下一段
          </button>
        </div>
      </section>
      <LocalSource
        passage={passage}
        busy={busy}
        share={(text) =>
          perform(
            () => api(path + "/excerpt", send("PUT", { ...target, text })),
            "已发送到配对眼镜，十分钟内可朗读。",
          )
        }
      />
      <section>
        <h2>私人笔记</h2>
        <label>
          这一段让我想到
          <textarea
            maxLength={1000}
            value={draft?.text ?? ""}
            onChange={(e) =>
              setDrafts({
                ...drafts,
                [key]: { id: crypto.randomUUID(), text: e.target.value },
              })
            }
          />
        </label>
        <button
          disabled={busy || !draft?.text.trim()}
          onClick={() =>
            void perform(async () => {
              await api(
                path + "/notes",
                send("POST", { ...target, id: draft!.id, text: draft!.text }),
              );
              setDrafts((d) => ({
                ...d,
                [key]: { id: crypto.randomUUID(), text: "" },
              }));
            }, "已保存私人笔记。")
          }
        >
          保存感想
        </button>
        {state.notes.map((n) => (
          <div className="reading-note" key={n.id}>
            <small>
              {n.title} · 版本 {n.version}
            </small>
            <p>{n.body}</p>
          </div>
        ))}
      </section>
      <details>
        <summary>连接 Rokid 眼镜</summary>
        <p>
          打开眼镜里的「岛上精读」，输入屏幕上的八位配对码。眼镜将能读取这本书、同步段落和保存你的感想。
        </p>
        <label>
          配对码
          <input
            inputMode="numeric"
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          />
        </label>
        <button
          disabled={busy || code.length !== 8}
          onClick={() =>
            void perform(async () => {
              await api(path + "/pair", send("POST", { code }));
              setCode("");
            }, "眼镜已连接此书。")
          }
        >
          确认配对
        </button>
        <button
          disabled={busy}
          onClick={() =>
            void perform(
              () => api(path + "/devices", send("DELETE", {})),
              "此书的眼镜连接已解除。",
            )
          }
        >
          断开此书的眼镜
        </button>
      </details>
      <p role="status" aria-live="polite">
        {notice}
      </p>
    </article>
  );
}
