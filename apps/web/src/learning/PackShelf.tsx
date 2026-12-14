import { Link } from "react-router";
import { packPlacePath } from "../routes";
import { useEffect, useState } from "react";
import type { PackOffer, LearningSession } from "@island/contracts";
import { api } from "../api";

export default function PackShelf({
  sessions,
  reload,
  start,
  busy,
}: {
  sessions: LearningSession[];
  reload: () => void;
  start: (id: string) => void;
  busy: boolean;
}) {
  const [items, setItems] = useState<PackOffer[]>([]);
  const [error, setError] = useState("");
  const [changing, setChanging] = useState(false);
  async function load() {
    setError("");
    try {
      setItems(await api<PackOffer[]>("/learning/packs"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "暂时无法读取扩展课程。");
    }
  }
  useEffect(() => {
    void load();
  }, [sessions]);
  async function claim(row: PackOffer) {
    setChanging(true);
    setError("");
    try {
      const result = await api<{ granted: boolean }>(
        "/learning/packs/" + row.id + "/claim",
        { method: "POST", body: "{}" },
      );
      if (result.granted) await load();
      else
        setError("成长册已满，完成记录已保留。请联系本站管理员处理后再领取。");
    } catch (e) {
      setError(e instanceof Error ? e.message : "领取失败，请重试。");
    } finally {
      setChanging(false);
    }
  }
  async function toggle(row: PackOffer) {
    if (
      row.added &&
      !window.confirm("移除《" + row.title + "》？重新添加时会恢复原版和进度。")
    )
      return;
    setChanging(true);
    setError("");
    try {
      await api("/learning/packs/" + row.id + "/change", {
        method: "POST",
        body: JSON.stringify({
          action: row.added ? "remove" : "add",
          revision: row.revision,
          operation: crypto.randomUUID(),
        }),
      });
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败，请刷新后重试。");
    } finally {
      setChanging(false);
    }
  }
  if (!items.length && !error) return null;
  return (
    <section aria-label="扩展课程">
      {error && (
        <p role="alert" className="learn-error">
          {error} <button onClick={reload}>刷新列表</button>
        </p>
      )}
      {[true, false].map((added) => {
        const group = items.filter((r) => r.added === added);
        return !group.length ? null : (
          <section key={String(added)}>
            <h2>{added ? "我的内容" : "可添加"}</h2>
            <div className="learn-grid">
              {group.map((row) => {
                const session = sessions.find(
                  (s) => s.lessonId === row.lessonId,
                );
                return (
                  <article key={row.id} className="learn-card learn-pack">
                    <span className="learn-eyebrow">
                      {row.author} · v{row.version}
                    </span>
                    <h3>{row.title}</h3>
                    <p>{row.name} · {row.source==="local-file"?"本站":row.source.slice(4)}</p>
                    {row.disabled ? (
                      <p>本站已停用此版本，原进度仍保留。</p>
                    ) : (
                      <>
                        {row.completion === "granted" && (
                          <p>整张地图已完成 · 探索足迹勋章已入册</p>
                        )}
                        {row.added && row.completion === "pending" && (
                          <button
                            disabled={changing}
                            onClick={() => void claim(row)}
                          >
                            领取探索足迹勋章
                          </button>
                        )}
                        {row.hint && <p>{row.hint}</p>}
                        {session && (
                          <p>
                            已完成 {session.completedSteps.length} /{" "}
                            {session.lesson.steps.length} 项活动
                          </p>
                        )}
                        {row.mapEntry && (
                          <Link
                            className="learn-primary"
                            to={packPlacePath(row.id, row.mapEntry)}
                          >
                            进入地图
                          </Link>
                        )}
                        {row.lessonId && (
                          <button
                            className="learn-primary"
                            disabled={busy || changing}
                            onClick={() => start(row.lessonId!)}
                          >
                            {session
                              ? session.status === "completed"
                                ? "查看成果"
                                : "接着学习"
                              : "开始学习"}
                          </button>
                        )}
                      </>
                    )}
                    {(!row.disabled || added) && (
                      <button
                        disabled={busy || changing}
                        onClick={() => void toggle(row)}
                      >
                        {added
                          ? "移除"
                          : row.revision
                            ? "恢复原版"
                            : "添加到我的岛"}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </section>
  );
}
