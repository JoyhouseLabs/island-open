import { ResidentMemory } from "../animals/mind";
import { animalDetails } from "../animals/detailsStore";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Send, Volume2, X } from "lucide-react";
import type { Season, VoiceTarget, VoiceTurn, Weather } from "@island/contracts";
import { streamChat } from "../tutor/chatClient";
import { speak, stopSpeaking } from "../tutor/speech";
import { PaidVoice } from "./PaidVoice";
import { proximity } from "./proximity";
import { dialogue, useNpcChat } from "./store";

type Message = { role: "user" | "assistant"; content: string };

/**
 * The deep-chat panel behind the scripted greeting's 「再多聊聊」: a small
 * streaming conversation with any speaker that has a persona — an admin
 * companion, a built-in resident or a talking sign. The server keeps
 * per-account memory. Voice turns use the same conversation through PaidVoice.
 */
export default function NpcChat() {
  const session = useNpcChat(),
    [messages, setMessages] = useState<Message[]>([]),
    [input, setInput] = useState(""),
    [streaming, setStreaming] = useState(false),
    [error, setError] = useState(""),
    [voiceBusy, setVoiceBusy] = useState(false);
  const memoryGeneration = useSyncExternalStore(animalDetails.subscribe, () =>
    animalDetails.historyToken(),
  );
  const request = useRef<AbortController | null>(null);
  const currentSession = useRef(session);
  currentSession.current = session;
  const discussionUsed = useRef(false);
  const [showMemory, setShowMemory] = useState(false);
  useEffect(() => {
    request.current?.abort();
    request.current = null;
    setStreaming(false);
    setMessages([]);
    stopSpeaking();
  }, [memoryGeneration]);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Closing or switching partners cancels the old text stream.
    request.current?.abort();
    request.current = null;
    setStreaming(false);
    setMessages([]);
    setShowMemory(false);
    discussionUsed.current = false;
    setInput("");
    setError("");
    stopSpeaking();
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [session]);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages, streaming]);
  useEffect(() => {
    if (!session) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        dialogue.closeNpc();
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [session]);
  useEffect(() => () => stopSpeaking(), []);
  if (!session) return null;
  const send = (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || streaming || voiceBusy) return;
    setInput("");
    setError("");
    setMessages((m) => [...m, { role: "user", content: text }]);
    setStreaming(true);
    const abort = new AbortController();
    request.current = abort;
    const historyToken = animalDetails.historyToken();
    animalDetails.append(
      session.speakerId,
      { role: "user", text, source: "ai" },
      historyToken,
    );
    const env = {
      weather: proximity.env.weather as Weather,
      season: proximity.env.season as Season,
      hour: proximity.env.night ? 21 : 10,
    };
    setMessages((m) => [...m, { role: "assistant", content: "" }]);
    // The discussion this chat was opened from rides along once, with the
    // child's first message, and never after.
    const discussionId = discussionUsed.current ? undefined : session.discussionId;
    discussionUsed.current = true;
    let reply = "";
    void streamChat(
      "/api/npc/chat",
      {
        speakerId: session.subject,
        message: text,
        env,
        ...(session.world?.worldId
          ? { world: session.world.worldId, token: session.world.token }
          : {}),
        ...(discussionId ? { discussionId } : {}),
      },
      {
        delta: (chunk) => {
          if (
            request.current !== abort ||
            abort.signal.aborted ||
            currentSession.current !== session
          )
            return;
          reply += chunk;
          setMessages((m) => {
            const last = m[m.length - 1]!;
            return last.role === "assistant"
              ? [
                  ...m.slice(0, -1),
                  { role: "assistant", content: last.content + chunk },
                ]
              : [...m, { role: "assistant", content: chunk }];
          });
        },
        done: () => {
          if (
            request.current !== abort ||
            abort.signal.aborted ||
            currentSession.current !== session
          )
            return;
          request.current = null;
          animalDetails.append(
            session.speakerId,
            { role: "assistant", text: reply, source: "ai" },
            historyToken,
          );
          setStreaming(false);

        },
        error: (code, message) => {
          if (
            request.current !== abort ||
            abort.signal.aborted ||
            currentSession.current !== session
          )
            return;
          request.current = null;
          setStreaming(false);
          setError(message);
          setMessages((m) => {
            const last = m[m.length - 1]!;
            return last.role === "assistant" && !last.content
              ? m.slice(0, -1)
              : m;
          });
        },
      },
      abort.signal,
      session.name,
    );
  };

  const voiceTarget = (): VoiceTarget => ({
    kind: "npc",
    speakerId: session.subject,
    env: {
      weather: proximity.env.weather as Weather,
      season: proximity.env.season as Season,
      hour: proximity.env.night ? 21 : 10,
    },
    ...(session.world?.worldId ? { world: session.world.worldId, token: session.world.token } : {}),
    ...(!discussionUsed.current && session.discussionId ? { discussionId: session.discussionId } : {}),
  });
  const addVoiceReply = (turn: VoiceTurn) => {
    if (!turn.transcript || !turn.reply || currentSession.current !== session) return;
    discussionUsed.current = true;
    const user: Message = { role: "user", content: turn.transcript };
    const assistant: Message = { role: "assistant", content: turn.reply };
    setMessages((previous) => [...previous, user, assistant]);
    const token = animalDetails.historyToken();
    for (const item of [user, assistant])
      animalDetails.append(session.speakerId, { role: item.role, text: item.content, source: "ai" }, token);
  };

  return (
    <div
      className="npc-chat"
      role="dialog"
      aria-label={`和${session.name}聊天`}
    >
      <header>
        <strong>{session.name}</strong>
        <span className="npc-chat-hint">智能对话</span>
        {!session.subject.startsWith("device:") && (
          <button
            aria-label="记忆与技能"
            onClick={() => setShowMemory(!showMemory)}
          >
            记忆
          </button>
        )}
        <button
          aria-label="结束聊天"
          onClick={() => dialogue.closeNpc()}
        >
          <X size={15} />
        </button>
      </header>
      {showMemory && (
        <ResidentMemory key={session.speakerId} agentId={session.speakerId} />
      )}
      <div className="npc-chat-log" ref={scroller}>
        {messages.map((m, i) => (
          <p key={i} className={m.role}>
            {m.content || (streaming && i === messages.length - 1 ? "…" : "")}
            {m.role === "assistant" && m.content && !streaming &&
              <button type="button" className="small-button" aria-label="朗读这条回复" onClick={() => speak(m.content)}><Volume2 size={14} /></button>}
          </p>
        ))}
        {!messages.length && (
          <p className="assistant">
            打个招呼吧。{session.name}会参考已有的对话记忆来回应你。
          </p>
        )}
      </div>
      {error && <p className="npc-chat-error">{error}</p>}
      <PaidVoice key={`${session.subject}:${session.world?.worldId ?? ""}:${memoryGeneration}`}
        scope={`npc:${session.subject}:${session.world?.worldId ?? ""}`}
        target={voiceTarget} disabled={streaming} onBusy={setVoiceBusy} onResult={addVoiceReply} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`跟${session.name}说点什么…`}
          maxLength={400}
          autoFocus
        />
        <button
          type="submit"
          disabled={!input.trim() || streaming || voiceBusy}
          aria-label="发送"
        >
          <Send size={15} />
        </button>
      </form>
    </div>
  );
}
