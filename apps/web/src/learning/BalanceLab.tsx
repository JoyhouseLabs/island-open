import {
  balanceActivity,
  type BalanceWork,
  type LessonStepOf,
} from "@island/contracts";
import type { Activity } from "./activities";

export const balanceLab = {
  finish: "检查平衡",
  response: balanceActivity.work,
  start: () => ({ type: "balance", mass: 1, arm: 1 }),
  Work: ({ step, response, onChange, disabled }) => {
    const left = step.balance;
    const difference = response.arm * response.mass - left.mass * left.arm;
    const state =
      difference === 0 ? "两边平衡" : difference > 0 ? "右边下沉" : "左边下沉";
    return (
      <section className="model-lab" aria-label="杠杆平衡实验">
        <svg
          role="img"
          aria-label={state}
          viewBox="0 0 400 180"
          width="100%"
          style={{ maxHeight: 260, background: "#e9f4eb", borderRadius: 20 }}
        >
          <path d="M200 99L168 160H232Z" fill="#236854" />
          <rect x="140" y="158" width="120" height="7" rx="3" fill="#174535" />
          <g
            transform={
              "rotate(" +
              Math.max(-13, Math.min(13, difference * 2)) +
              " 200 100)"
            }
          >
            <rect x="28" y="94" width="344" height="13" rx="6" fill="#95633d" />
            {[-1, 1].map((side, i) => {
              const { mass, arm } = i ? response : left;
              return (
                <g key={side}>
                  {Array.from({ length: 6 }, (_, j) => (
                    <circle
                      key={j}
                      cx={200 + side * 26 * (j + 1)}
                      cy="100"
                      r="3"
                      fill="#fff4de"
                    />
                  ))}
                  <rect
                    x={184 + side * arm * 26}
                    width="32"
                    rx="5"
                    height={20 + mass * 5}
                    y={74 - mass * 5}
                    fill={i ? "#bb592e" : "#236854"}
                  />
                  <text
                    textAnchor="middle"
                    x={200 + side * arm * 26}
                    y="86"
                    fill="white"
                    fontSize="15"
                  >
                    {mass}
                  </text>
                </g>
              );
            })}
          </g>
          <circle cx="200" cy="100" r="7" fill="#f5d785" />
        </svg>
        <p aria-live="polite">
          {state} · 左边放了 {left.mass} 份，离支点 {left.arm} 格
        </p>
        {(["mass", "arm"] as const).map((key) => (
          <label key={key}>
            {key === "mass" ? "右边重量" : "右边距离"} · {response[key]}
            <input
              type="range"
              min={1}
              max={6}
              value={response[key]}
              disabled={disabled}
              onChange={(e) =>
                onChange({ ...response, [key]: Number(e.target.value) })
              }
            />
          </label>
        ))}
      </section>
    );
  },
  show: {
    place: "card",
    View: ({ response }) => (
      <p>
        我的平衡方案 · 右边 {response.mass} 份，离支点 {response.arm} 格
      </p>
    ),
  },
} satisfies Activity<LessonStepOf<"balance-lab">, BalanceWork>;
