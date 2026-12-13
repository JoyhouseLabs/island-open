import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ScanLine, Mic, X } from "lucide-react";
import { IslandGuideContext } from "../companion/IslandGuide";
export type ReadingVoice = {
  enabled: boolean;
  id?: string;
  status?: string;
  transport?: "glasses";
  passageId?: string;
  version?: number;
};
type Props = {
  focusTools?: ReactNode;
  focusRevision?: number;
  androidVersion: number;
  feedback: ReactNode;
  voice?: ReadingVoice;
  busy: boolean;
  book: string;
  passage: string;
  version: number;
  title: string;
  stop: (id: string) => Promise<boolean>;
};
export function ReadingDevices({
  focusTools,
  focusRevision,
  androidVersion,
  feedback,
  voice,
  busy,
  book,
  passage,
  version,
  title,
  stop,
}: Props) {
  const guide = useContext(IslandGuideContext);
  const canStart = androidVersion >= 2;
  const differentPassage =
    !!voice?.status &&
    (voice.version !== version || voice.passageId !== passage);
  const nativeSettings = androidVersion >= 4;
  const [panel, setPanel] = useState<"devices" | "voice" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.close(); }, [focusRevision]);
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
    voice.transport !== "glasses" &&
    !differentPassage &&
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
  const micTitle =
    voice?.transport === "glasses" ? "查看眼镜通话" : voice?.status === "requested"
      ? "确认通话请求"
      : voice?.status
        ? "查看通话状态"
        : "和小墨聊本段";
  const voiceText: Record<string, string> = {
    requested: voice?.transport === "glasses" ? "眼镜正在连接语音。" : "等待安卓确认麦克风和播放设备。",
    starting: "小墨正在加入频道。",
    active: voice?.transport === "glasses" ? "小墨正在眼镜端通话。" : "声网会话已创建。声音接通后，安卓会提示小墨已入会。",
    closing: "正在结束会话，请稍候。",
  };
  return (
    <>
      {androidVersion !== 4 && (focusTools || nativeSettings) && (
        <button
          className="reader-device-trigger"
          onClick={() => setPanel("devices")}
          aria-label="卡片与阅读工具"
          title="卡片与阅读工具"
          aria-haspopup="dialog"
        >
          <ScanLine size={19} aria-hidden="true" />
        </button>
      )}
      <div className="reader-mic">
        {startUrl && !voice?.status ? (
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
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
        >
          <div className="reader-tools-body">
            <div className="reader-tools-heading">
              <h2 id="reader-tools-title">
                {panel === "devices" ? "阅读工具" : "和小墨聊本段"}
              </h2>
              <button aria-label="关闭" onClick={() => dialog.current?.close()}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {panel === "devices" ? (
              <>
                {focusTools}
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
                  {!canStart && !voice?.status
                    ? guide?.active
                      ? "对眼镜说「乐奇」，再说「开始对话」。小墨会跟随当前书页。"
                      : "请先在主岛开启「岛上向导」，再用眼镜和小墨聊这页。"
                    : !voice?.enabled
                    ? "实时语音暂未开放。你可以先回答小墨的问题，保存私人笔记。"
                    : differentPassage
                      ? "还有另一段的对话请求或会话。回到那一段继续，或在这里取消后重新开始。"
                      : voice.status
                        ? voiceText[voice.status] || "正在更新会话状态。"
                        : canStart
                          ? "可以用眼镜或手机交谈。下一步会请你确认麦克风和播放设备。"
                          : "请在眼镜上开始对话。"}
                </p>
                {startUrl && (
                  <a className="guided-cta" href={startUrl}>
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
