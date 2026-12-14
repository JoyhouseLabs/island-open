import type { WishDraft } from "@island/contracts";
import type { Scene } from "./map-state";
import type { Station } from "./wish-map";
import { labs } from "./wish-world";
import EditorGrid from "./EditorGrid";

export default function StationFields({
  item,
  scene,
  ai,
  spatial,
  issue,
  change,
}: {
  item: Station;
  scene?: Scene;
  ai: boolean;
  spatial: boolean;
  issue?: string;
  change: (item: Station) => void;
}) {
  const { draft: plan, quiz } = item;
  const adjust = (patch: Partial<WishDraft>) =>
    change({ ...item, draft: { ...plan, ...patch } });
  return (
    <div className="wish-result">
      <div>
        <h3>{ai ? "AI 建议" : "内置模板"} · 可修改</h3>
        <div className="wish-properties">
          <label>
            新地点
            <input
              value={plan.name}
              maxLength={12}
              onChange={(e) => adjust({ name: e.target.value })}
            />
          </label>
          <label>
            配色与环境
            <select
              value={plan.theme}
              onChange={(e) =>
                adjust({
                  theme: e.target.value as WishDraft["theme"],
                })
              }
            >
              <option value="forest">林间</option>
              <option value="pond">{spatial ? "湖绿色" : "池塘"}</option>
              <option value="sunset">晚霞</option>
            </select>
          </label>
          {spatial && (
            <label>
              结构
              <select
                value={plan.layout}
                onChange={(e) =>
                  adjust({
                    layout: e.target.value as WishDraft["layout"],
                  })
                }
              >
                <option value="bridge">双向木桥</option>
                <option value="terrace">高处平台</option>
              </select>
            </label>
          )}
          <label>
            动手实验
            <select
              value={item.lab}
              onChange={(e) =>
                change({ ...item, lab: e.target.value as Station["lab"] })
              }
            >
              {Object.entries(labs).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {item.lab === "balance" && <p>站点需要启用 balance-lab@1。</p>}
        <label>
          课程标题
          <input
            maxLength={60}
            value={plan.title}
            onChange={(e) => adjust({ title: e.target.value })}
          />
        </label>
        <label>
          开场白
          <textarea
            value={plan.invitation}
            maxLength={120}
            onChange={(e) => adjust({ invitation: e.target.value })}
          />
        </label>
        <label>
          观察问题
          <textarea
            value={plan.investigate}
            maxLength={100}
            onChange={(e) => adjust({ investigate: e.target.value })}
          />
        </label>
      </div>
      <div>
        <h3>路线与练习 {spatial && <small> · 梯宽 {item.span} 格</small>}</h3>
        {scene && (
          <div style={{ pointerEvents: "none" }}>
            <EditorGrid
              scene={scene}
              selection={null}
              layer="all"
              place={() => {}}
              choose={() => {}}
            />
          </div>
        )}
        <p role={issue ? "alert" : "status"}>
          {issue || "通路已校验 · 有回程出口"}
        </p>
        {item.mission && (
          <p>
            <b>本站任务</b>　{item.mission}
          </p>
        )}
        <strong>内置题 · {quiz.title}</strong>
        <p>{quiz.question}</p>
        <p>选项 · {quiz.options.join("　/　")}</p>
        <p>正确选项 · {quiz.options[quiz.correctIndex]}</p>
        <p>提示 · {quiz.hint}</p>
        {ai && <p>请检查故事是否符合教学任务，改掉重复或不准确的表述。</p>}
      </div>
    </div>
  );
}
