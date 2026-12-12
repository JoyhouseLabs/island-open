import { useEffect, useRef, useState, type ReactNode } from "react";
import { Glasses, Mic, X } from "lucide-react";
import { pairingCode } from "./readingDrafts";
export type ReadingVoice = {
  enabled: boolean;
  id?: string;
  status?: string;
  passageId?: string;
  version?: number;
};
type Props = {
  feedback: ReactNode;
  startPage?: () => Promise<string | undefined>;
  pageKey?: string;
  pageUnavailable?: boolean;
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
  feedback,
  startPage,
  pageKey,
  pageUnavailable,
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
  const nativeSettings = !!native && Number(native[1]) >= 4;
  const [panel, setPanel] = useState<"devices" | "voice" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const showSettings = (event: Event) => {
      event.preventDefault();
      setPanel("devices");
    };
    window.addEventListener("island-reading-settings", showSettings);
    return () =>
      window.removeEventListener("island-reading-settings", showSettings);
  }, []);
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal();
  }, [panel]);
  const startUrl =
    voice?.enabled &&
    canStart &&
    !differentPassage &&
    !pageUnavailable &&
    (!voice.status || voice.status === "requested")
      ? "island-reading://voice?" +
        new URLSearchParams({
          book,
          passage,
          title,
          version: String(version),
          ...(voice.id ? { request: voice.id } : {}),
        })
      : undefined;
  const [prepared, setPrepared] = useState<{ url: string; key?: string }>();
  const preparedUrl = prepared && prepared.key === pageKey &&
    voice?.status === "requested" && new URL(prepared.url).searchParams.get("request") === voice.id ? prepared.url : undefined;
  async function prepare() {
    setPanel("voice");
    const url = await startPage?.();
    if (url) setPrepared({ url, key: pageKey });
  }
  const micTitle =
    voice?.status === "requested"
      ? "确认通话请求"
      : voice?.status
        ? "查看通话状态"
        : startPage ? "和小墨聊这一页" : "和小墨聊本段";
  const voiceText: Record<string, string> = {
    requested: "等待安卓确认麦克风和播放设备。",
    starting: "小墨正在加入频道。",
    active: "声网会话已创建。声音接通后，安卓会提示小墨已入会。",
    closing: "正在结束会话，请稍候。",
  };
  return (
    <>
      {native?.[1] !== "4" && (
        <button
          className="reader-device-trigger"
          onClick={() => setPanel("devices")}
          aria-label="眼镜与连接设置"
          title="眼镜与连接设置"
          aria-haspopup="dialog"
        >
          <Glasses size={19} aria-hidden="true" />
        </button>
      )}
      <div className="reader-mic">
        {startUrl && startPage && !voice?.status ? (
          <button disabled={busy} onClick={() => void prepare()} aria-label={micTitle} title={micTitle}><Mic aria-hidden="true" /></button>
        ) : startUrl && !voice?.status ? (
          <a href={startUrl} aria-label={micTitle} title={micTitle}>
            <Mic aria-hidden="true" />
          </a>
        ) : (
          <button
            aria-label={micTitle}
            title={micTitle}
            aria-haspopup="dialog"
            onClick={() => setPanel("voice")}
          >
            <Mic aria-hidden="true" />
            {voice?.status && <span>{micTitle}</span>}
          </button>
        )}
      </div>
      {panel && (
        <dialog
          ref={dialog}
          className="reader-tools-dialog"
          data-reading-tools=""
          aria-labelledby="reader-tools-title"
          onClose={() => {
            setPanel(null);
            setPrepared(undefined);
            confirm(false);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
        >
          <div className="reader-tools-body">
            <div className="reader-tools-heading">
              <h2 id="reader-tools-title">
                {panel === "devices" ? "连接设置" : "和小墨聊本段"}
              </h2>
              <button aria-label="关闭" onClick={() => dialog.current?.close()}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {panel === "devices" ? (
              <>
                <div className="reader-pair-state">
                  <Glasses size={20} aria-hidden="true" />
                  Rokid 眼镜
                  <span>{paired ? `已配对 ${paired} 台` : "未配对"}</span>
                </div>
                <p>
                  打开眼镜里的「岛上精读」，把八位码填到这里。配对码五分钟有效。手机也可以独立阅读。
                </p>
                <form
                  className="pair-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (code.length === 8 && !busy && (await pair(code)))
                      setCode("");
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
                      <p>
                        断开本次登录为这本书配对的所有眼镜，同时结束相关语音会话？
                      </p>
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
                {nativeSettings && (
                  <a
                    className="reader-server-settings"
                    href="island-reading://settings"
                  >
                    服务地址
                  </a>
                )}
              </>
            ) : (
              <>
                <p>
                  {!voice?.enabled
                    ? "实时语音暂未开放。你可以先回答小墨的问题，保存私人笔记。"
                    : pageUnavailable && !voice.status
                      ? "本页的伴读材料暂未就绪，请稍后重试或从目录选择精读页。"
                    : differentPassage
                      ? "还有另一段的对话请求或会话。回到那一段继续，或在这里取消后重新开始。"
                      : voice.status
                        ? voiceText[voice.status] || "正在更新会话状态。"
                        : canStart
                          ? "可以用眼镜或手机交谈。下一步会请你确认麦克风和播放设备。"
                          : "请在 Island 安卓应用打开本书，即可选择眼镜或手机通话。"}
                </p>
                {startUrl && startPage && !preparedUrl && <button className="guided-cta" disabled={busy} onClick={() => void prepare()}>准备当前书页</button>}
                {startUrl && (!startPage || preparedUrl) && (
                  <a className="guided-cta" href={preparedUrl ?? startUrl}>
                    打开安卓语音对话
                  </a>
                )}
                {voice?.id && voice.status !== "closing" && (
                  <button disabled={busy} onClick={() => void stop(voice.id!)}>
                    {voice.status === "requested" ? "取消对话请求" : "结束对话"}
                  </button>
                )}
              </>
            )}
            {feedback}
          </div>
        </dialog>
      )}
    </>
  );
}
