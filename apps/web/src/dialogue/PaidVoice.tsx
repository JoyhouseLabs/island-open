import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import type { VoiceQuote, VoiceTarget, VoiceTurn } from "@island/contracts";
import { api, RequestError } from "../api";
import { dictationSupported, startDictation, type DictationSession } from "../tutor/asr";
import { stopSpeaking } from "../tutor/speech";
import "./paid-voice.css";

async function postTurn(id: string, quote: VoiceQuote, target: VoiceTarget, blob: Blob, signal: AbortSignal) {
  const form = new FormData();
  form.append("target", JSON.stringify(target));
  form.append("version", String(quote.version));
  form.append("accountId", quote.accountId);
  form.append("recording", blob, blob.type === "audio/mp4" ? "voice.mp4" : "voice.webm");
  const response = await fetch(`/api/voice-chat/turns/${id}`, {
    method: "POST", body: form, credentials: "same-origin",
    signal: AbortSignal.any([signal, AbortSignal.timeout(95_000)]),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new RequestError(data?.error?.code, data?.error?.message ?? "语音暂时不可用。", response.status);
  if (!data?.state) throw new Error("暂时没有收到语音结果。");
  return data as VoiceTurn;
}

const pendingKey = (account: string, scope: string) => `island-voice-pending:${account}:${scope}`;
function pendingInBrowser(key: string, value?: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else if (value !== undefined) localStorage.setItem(key, value);
    else return localStorage.getItem(key);
  } catch { /* The active tab still retains the pending turn. */ }
  return null;
}

function quoteBlock(quote: VoiceQuote) {
  if (!quote.family.enabled) return "家庭语音聊天已关闭。";
  if (!quote.enabled || !quote.available) return "语音聊天暂时不可用，可以先打字。";
  if (quote.balance < quote.price) return "可用 Credit 不足，可以先打字。";
  if (quote.remainingToday < quote.price) return "今天的语音额度已用完，可以先打字。";
  return "";
}

type Props = {
  scope: string;
  target: () => VoiceTarget;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onResult: (turn: VoiceTurn) => void;
};

export function PaidVoice({ scope, target, disabled, onBusy, onResult }: Props) {
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [quote, setQuote] = useState<VoiceQuote | null>(null);
  const [loginNeeded, setLoginNeeded] = useState(false);
  const [message, setMessage] = useState("");
  const [phase, setPhase] = useState<"idle" | "preparing" | "recording" | "finishing" | "sending" | "waiting">("idle");
  const [draft, setDraft] = useState<{ blob: Blob; id: string; target: VoiceTarget } | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [result, setResult] = useState<VoiceTurn | null>(null);
  const [reauth, setReauth] = useState(false);
  const [familyBusy, setFamilyBusy] = useState(false);
  const recorder = useRef<DictationSession | null>(null);
  const playback = useRef<HTMLAudioElement | null>(null);
  const mounted = useRef(true);
  const generation = useRef(0);
  const arm = useRef(false);
  const request = useRef<AbortController | null>(null);
  const delivered = useRef<string | null>(null);
  const resultHandler = useRef(onResult);
  resultHandler.current = onResult;

  function stopMicrophone() {
    generation.current += 1;
    arm.current = false;
    recorder.current?.cancel();
    recorder.current = null;
  }

  useEffect(() => {
    mounted.current = true;
    const hidden = () => {
      if (document.visibilityState === "hidden" && (arm.current || recorder.current)) {
        stopMicrophone();
        setPhase("idle");
      }
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      mounted.current = false;
      stopMicrophone();
      request.current?.abort();
      document.removeEventListener("visibilitychange", hidden);
      onBusy(false);
    };
  }, [onBusy]);

  useEffect(() => { onBusy(phase !== "idle"); }, [onBusy, phase]);

  useEffect(() => {
    if (phase !== "recording" || !quote) return;
    const abort = new AbortController();
    const timer = window.setInterval(() => {
      void api<VoiceQuote>("/voice-chat/quote", {
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5000)]),
      }).then((current) => {
        if (abort.signal.aborted) return;
        if (current.accountId === quote.accountId && !quoteBlock(current)) return;
        stopMicrophone();
        setPhase("idle");
        setQuote(current);
        setMessage("当前账号的语音权限已变化，录音已停止。");
      }).catch((e) => {
        if (abort.signal.aborted || !(e instanceof RequestError) || (e.status !== 401 && e.status !== 403)) return;
        stopMicrophone();
        setPhase("idle");
        setQuote(null);
        setLoginNeeded(true);
        setMessage("登录已失效，录音已停止。");
      });
    }, 5000);
    return () => { window.clearInterval(timer); abort.abort(); };
  }, [phase, quote?.accountId]);

  async function loadQuote() {
    try {
      const current = await api<VoiceQuote>("/voice-chat/quote");
      if (!mounted.current) return null;
      setQuote(current);
      setLoginNeeded(false);
      return current;
    } catch (e) {
      if (!mounted.current) return null;
      setQuote(null);
      setDraft(null);
      setResult(null);
      if (e instanceof RequestError && (e.status === 401 || e.code === "VOICE_LOGIN_REQUIRED")) {
        setLoginNeeded(true);
        setMessage("请先登录正式账号，再使用语音聊天。");
      } else setMessage("暂时查不到语音设置，请稍后重试。");
      return null;
    }
  }

  function complete(turn: VoiceTurn, account: string) {
    if (delivered.current === turn.id) return;
    delivered.current = turn.id;
    pendingInBrowser(pendingKey(account, scope), turn.hasAudio ? `played:${turn.id}` : null);
    setResult(turn);
    setPending(null);
    setDraft(null);
    setPhase("idle");
    if (turn.transcript && turn.reply) resultHandler.current(turn);
    void loadQuote();
  }

  useEffect(() => {
    if (phase !== "waiting" || !pending || !quote) return;
    const abort = new AbortController();
    let timer: number;
    const check = async () => {
      try {
        const turn = await api<VoiceTurn>(`/voice-chat/turns/${pending}`, { signal: AbortSignal.any([abort.signal, AbortSignal.timeout(7000)]) });
        if (abort.signal.aborted) return;
        if (turn.state !== "processing") {
          complete(turn, quote.accountId);
          return;
        }
      } catch (e) {
        if (abort.signal.aborted) return;
        if (e instanceof RequestError && (e.status === 404 || e.status === 401 || e.status === 403)) {
          pendingInBrowser(pendingKey(quote.accountId, scope), null);
          setPending(null);
          setPhase("idle");
          if (e.status === 404) setMessage("服务器尚未收到这轮语音，可以重新发送。");
          else void loadQuote();
          return;
        }
      }
      timer = window.setTimeout(check, 1500);
    };
    timer = window.setTimeout(check, 1000);
    return () => { abort.abort(); window.clearTimeout(timer); };
  }, [pending, phase, quote?.accountId, scope]);

  async function show() {
    if (disabled) return;
    setOpen(true);
    setMessage("");
    const current = await loadQuote();
    if (!current) return;
    const earlier = pendingInBrowser(pendingKey(current.accountId, scope));
    if (earlier?.startsWith("played:")) {
      try {
        const turn = await api<VoiceTurn>(`/voice-chat/turns/${earlier.slice("played:".length)}`);
        if (!mounted.current) return;
        if (turn.hasAudio) setResult(turn);
        else pendingInBrowser(pendingKey(current.accountId, scope), null);
      } catch {
        /* The receipt remains available for a later reconnect. */
      }
    } else if (earlier) {
      setPending(earlier);
      setPhase("waiting");
    }
  }

  function stop() {
    const session = recorder.current;
    if (!session) return;
    const started = generation.current;
    recorder.current = null;
    setPhase("finishing");
    void session.stop().then((blob) => {
      if (!mounted.current || generation.current !== started) return;
      setPhase("idle");
      if (blob?.size) setDraft({ blob, id: crypto.randomUUID(), target: target() });
      else setMessage("录音太短，请再说一次。");
    });
  }

  async function record() {
    if (arm.current || disabled || phase !== "idle" || !quote || !consent) return;
    setDraft(null);
    setMessage("");
    const started = ++generation.current;
    arm.current = true;
    setPhase("preparing");
    try {
      const current = await loadQuote();
      if (generation.current !== started || !mounted.current) return;
      if (!current || current.accountId !== quote.accountId || quoteBlock(current)) {
        setPhase("idle");
        return;
      }
      if (current.version !== quote.version) {
        setPhase("idle");
        setMessage("语音设置已更新，请确认当前价格再开麦。");
        return;
      }
      stopSpeaking();
      playback.current?.pause();
      const session = await startDictation();
      if (generation.current !== started || !mounted.current) {
        session.cancel();
        return;
      }
      recorder.current = session;
      session.onAutoStop = stop;
      setPhase("recording");
    } catch (e) {
      if (generation.current !== started || !mounted.current) return;
      setPhase("idle");
      setMessage(e instanceof DOMException && e.name === "NotAllowedError"
        ? "麦克风未获授权，请家长检查浏览器权限。"
        : "这台设备暂时无法录音。");
    } finally {
      if (generation.current === started) arm.current = false;
    }
  }

  async function send() {
    if (!quote || !draft || disabled || request.current || phase !== "idle") return;
    setMessage("");
    setResult(null);
    setPending(draft.id);
    setPhase("sending");
    const key = pendingKey(quote.accountId, scope);
    pendingInBrowser(key, draft.id);
    const abort = new AbortController();
    request.current = abort;
    try {
      const turn = await postTurn(draft.id, quote, draft.target, draft.blob, abort.signal);
      if (!mounted.current || abort.signal.aborted) return;
      if (turn.state === "processing") setPhase("waiting");
      else complete(turn, quote.accountId);
    } catch (e) {
      if (!mounted.current || abort.signal.aborted) return;
      if (!(e instanceof RequestError) || e.status >= 500) {
        setPhase("waiting");
        return;
      }
      pendingInBrowser(key, null);
      setPending(null);
      setPhase("idle");
      setMessage(e.message);
      void loadQuote();
    } finally {
      if (request.current === abort) request.current = null;
    }
  }

  async function cancel() {
    if (!quote || !pending) return;
    try {
      const cancelled = await api<VoiceTurn>(`/voice-chat/turns/${pending}`, { method: "DELETE" });
      if (!mounted.current) return;
      request.current?.abort();
      complete(cancelled, quote.accountId);
    } catch {
      if (mounted.current) setMessage("还没确认取消，请稍等或重试。");
    }
  }

  async function saveFamily(enabled: boolean, dailyLimit: number | null) {
    setFamilyBusy(true);
    setReauth(false);
    setMessage("");
    try {
      setQuote(await api<VoiceQuote>("/voice-chat/family", {
        method: "PUT", body: JSON.stringify({ enabled, dailyLimit }),
      }));
      setMessage("已保存家庭语音设置。");
    } catch (e) {
      setReauth(e instanceof RequestError && e.code === "VOICE_REAUTH_REQUIRED");
      setMessage(e instanceof Error ? e.message : "未能保存设置。");
    } finally {
      setFamilyBusy(false);
    }
  }

  if (!open) return <button type="button" className="small-button" disabled={disabled} onClick={() => void show()}><Mic size={15} /> 语音聊天</button>;
  const block = quote ? quoteBlock(quote) : "";
  const working = phase === "sending" || phase === "waiting";
  return (
    <section className="paid-voice" aria-label="语音聊天">
      <div className="paid-voice-actions">
        <strong>语音聊天</strong>
        <button type="button" className="small-button" disabled={working} onClick={() => {
          stopMicrophone();
          setDraft(null);
          setPhase("idle");
          setOpen(false);
        }}>收起</button>
      </div>
      {loginNeeded && <a className="small-button" href="/island?voiceLogin=1">登录家园</a>}
      {!quote && !loginNeeded && <button type="button" className="small-button" onClick={() => void show()}>读取语音设置</button>}
      {quote && (
        <>
          <p>{quote.price} Credit／轮 · 可用 {quote.balance} · 今日剩余 {quote.remainingToday} Credit</p>
          {block && <p>{block}</p>}
          {quote.enabled && quote.available && quote.balance < quote.price &&
            <a className="small-button" href="/island?voiceCredits=1" target="_blank" rel="noopener">积分与订单</a>}
          {!block && !consent && !working && (
            <>
              <p>录音发送给语音服务处理。收到可播放的语音回复时扣费。</p>
              <button type="button" className="small-button" onClick={() => setConsent(true)}>了解，进入语音模式</button>
            </>
          )}
          {!working && consent && !block && !dictationSupported() && <p>此浏览器暂时无法录音，可以先打字。</p>}
          {consent && !block && dictationSupported() && (
            <div className="paid-voice-actions">
              {phase === "recording" && <button type="button" className="small-button" onClick={stop}><Square size={13} /> 停止录音</button>}
              {phase === "idle" && <button type="button" className="small-button" disabled={disabled} onClick={() => void record()}>
                <Mic size={15} /> {draft ? "重录" : "开始录音"}
              </button>}
              {draft && phase === "idle" && <button type="button" className="small-button" disabled={disabled} onClick={() => void send()}>
                发送语音 · {quote.price} Credit
              </button>}
              {phase === "preparing" && <p role="status">正在检查语音权限…</p>}
            </div>
          )}
          {working && (
            <div className="paid-voice-actions">
              <span role="status">{phase === "waiting" ? "正在查询这轮语音…" : "正在等语音回复…"}</span>
              <button type="button" className="small-button" onClick={() => void cancel()}>取消语音</button>
            </div>
          )}
          {result?.hasAudio && <audio ref={playback} controls preload="none" aria-label="播放语音回复" src={`/api/voice-chat/turns/${result.id}/audio`} />}
          {result?.credits ? <p role="status">本轮已用 {result.credits} Credit。</p> : null}
          {result?.message && <p role="status">{result.message}</p>}
          <details>
            <summary>家庭语音设置</summary>
            <form className="paid-voice-actions" key={`${quote.family.enabled}:${quote.family.dailyLimit}`} onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const limit = String(data.get("limit") ?? "");
              void saveFamily(data.has("enabled"), limit ? Number(limit) : null);
            }}>
              <label><input type="checkbox" name="enabled" defaultChecked={quote.family.enabled} /> 允许语音聊天</label>
              <label>家庭每日上限 <input type="number" name="limit" min={1} max={100_000_000} step={1}
                defaultValue={quote.family.dailyLimit ?? ""} placeholder="沿用后台上限" /></label>
              <button type="submit" className="small-button" disabled={familyBusy || working || phase !== "idle"}>保存</button>
            </form>
          </details>
        </>
      )}
      {message && <p role="status">{message}</p>}
      {reauth && <a className="small-button" href="/island?voiceLogin=1">家长重新登录</a>}
    </section>
  );
}
