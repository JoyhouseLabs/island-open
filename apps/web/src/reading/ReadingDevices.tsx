import { useState } from "react";
import { pairingCode } from "./readingDrafts";
export type ReadingVoice = {
  enabled: boolean;
  id?: string;
  status?: string;
  passageId?: string;
  version?: number;
};
type Props = {
  paired: number;
  voice?: ReadingVoice;
  busy: boolean;
  book: string;
  passage: string;
  version: number;
  title: string;
  pair: (code: string) => Promise<boolean>;
  disconnect: () => Promise<boolean>;
  stop: (id: string) => Promise<boolean>;
};
export function ReadingDevices({
  paired,
  voice,
  busy,
  book,
  passage,
  version,
  title,
  pair,
  disconnect,
  stop,
}: Props) {
  const [code, setCode] = useState("");
  const [confirming, confirm] = useState(false);
  const native = /IslandReadingAndroid\/(\d+)/.exec(navigator.userAgent);
  const canStart = !!native && Number(native[1]) >= 2;
  const differentPassage =
    !!voice?.status &&
    (voice.version !== version || voice.passageId !== passage);
  const voiceText: Record<string, string> = {
    requested: "等待安卓确认麦克风和播放设备。",
    starting: "小墨正在加入频道。",
    active: "声网会话已创建。声音接通后，安卓会提示小墨已入会。",
    closing: "正在结束会话，请稍候。",
  };
  return (
    <div className="reading-devices">
      <details>
        <summary>
          连接 Rokid 眼镜{" "}
          <span className="reading-badge">
            {paired ? "已配对 " + paired + " 台" : "未配对"}
          </span>
        </summary>
        <p>
          打开眼镜里的「岛上精读」，把八位码填到这里。配对码五分钟有效。手机也可以独立阅读。
        </p>
        <form
          className="pair-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (code.length === 8 && !busy && (await pair(code))) setCode("");
          }}
        >
          <label>
            配对码
            <input
              inputMode="numeric"
              autoComplete="off"
              placeholder="0000 0000"
              value={code}
              onChange={(e) => setCode(pairingCode(e.target.value))}
            />
          </label>
          <button disabled={busy || code.length !== 8}>确认配对</button>
        </form>
        {paired > 0 &&
          (confirming ? (
            <div>
              <p>断开本次登录为这本书配对的所有眼镜，同时结束相关语音会话？</p>
              <button
                disabled={busy}
                onClick={async () => {
                  if (await disconnect()) confirm(false);
                }}
              >
                确认断开
              </button>
              <button onClick={() => confirm(false)}>保留连接</button>
            </div>
          ) : (
            <button disabled={busy} onClick={() => confirm(true)}>
              断开此书的眼镜
            </button>
          ))}
      </details>
      <aside className="reading-voice" aria-label="实时语音">
        <strong>和小墨聊本段</strong>
        <p>
          {!voice?.enabled
            ? "实时语音暂未开放。你可以先回答小墨的问题，保存私人笔记。"
            : differentPassage
              ? "还有另一段的对话请求或会话。回到那一段继续，或在这里取消后重新开始。"
              : voice.status
                ? voiceText[voice.status] || "正在更新会话状态。"
                : canStart
                  ? "可以用眼镜或手机交谈。下一步会请你确认麦克风和播放设备。"
                  : "请在 Island 安卓应用打开本书，即可选择眼镜或手机通话。"}
        </p>
        {voice?.enabled &&
          canStart &&
          !differentPassage &&
          (!voice.status || voice.status === "requested") && (
            <a
              className="guided-cta"
              href={
                "island-reading://voice?" +
                new URLSearchParams({
                  book,
                  passage,
                  title,
                  version: String(version),
                  ...(voice.id ? { request: voice.id } : {}),
                })
              }
            >
              打开安卓语音对话
            </a>
          )}
        {voice?.id && voice.status !== "closing" && (
          <button disabled={busy} onClick={() => void stop(voice.id!)}>
            {voice.status === "requested" ? "取消对话请求" : "结束对话"}
          </button>
        )}
      </aside>
    </div>
  );
}
