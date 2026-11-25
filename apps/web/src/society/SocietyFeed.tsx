import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ChevronDown,
  ChevronUp,
  MapPin,
  MessageCircle,
  Pause,
  Play,
} from "lucide-react";
import {
  societySpots,
  societyTimeline,
  type SocietyDiscussion,
} from "@island/contracts";
import { animalDetails } from "../animals/detailsStore";
import { personaFor } from "../animals/personas";
import { dialogue, useDialogue, useNpcChat } from "../dialogue/store";
import { menus, useMenuPanel } from "../navigation/store";
import { societyAgentId, societyNow } from "./runtime";
import { useSociety } from "./store";
import "./society.css";

const ago = (iso: string) => {
  const minutes = Math.max(1, Math.round((societyNow() - Date.parse(iso)) / 60_000));
  return minutes < 60 ? `${minutes} 分钟前` : `${Math.round(minutes / 60)} 小时前`;
};

/** One earlier discussion: folded to its topic until it is opened. */
function PastDiscussion({
  discussion,
  open,
  onToggle,
}: {
  discussion: SocietyDiscussion;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <section className={`society-card${open ? " society-card-open" : ""}`}>
      <button className="society-card-head" onClick={onToggle} aria-expanded={open}>
        <span>
          <strong>{discussion.topic}</strong>
          <small>
            {discussion.participants.join("、")} ·{" "}
            {societySpots.find((s) => s.id === discussion.spot)?.name} ·{" "}
            {ago(discussion.startAt)}
          </small>
        </span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {open && (
        <ol className="society-lines">
          {discussion.turns.map((t, i) => (
            <li key={i}>
              <b>{t.speaker}</b>
              <span>{t.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/**
 * The island's discussion feed: the exchange on now, line by line, over the
 * earlier ones. It only exists while someone is on the main island and the
 * server switched the society on; the animals need nothing from it.
 */
export default function SocietyFeed({ active }: { active: boolean }) {
  const { state, pause } = useSociety(active);
  const menu = useMenuPanel(),
    chat = useNpcChat(),
    scripted = useDialogue();
  const detailsOpen = useSyncExternalStore(
    animalDetails.subscribe,
    () => animalDetails.selected !== null,
  );
  const [folded, setFolded] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 900,
  );
  const [opened, setOpened] = useState<string | null>(null);
  const [now, setNow] = useState(societyNow);
  const [switching, setSwitching] = useState(false),
    [error, setError] = useState("");
  const current = state?.current,
    currentId = current?.id;
  // The live card follows the discussion line by line.
  useEffect(() => {
    if (!currentId) return;
    setNow(societyNow());
    const timer = setInterval(() => setNow(societyNow()), 300);
    return () => clearInterval(timer);
  }, [currentId]);
  // The owner pauses or resumes; a refusal or a network slip shows here.
  const flip = async (paused: boolean) => {
    setSwitching(true);
    setError("");
    try {
      await pause(paused);
    } catch (e) {
      setError(e instanceof Error ? e.message : "切换没有成功，请稍后再试。");
    } finally {
      setSwitching(false);
    }
  };
  // The right side of the page is shared: step aside for menus, chats and
  // the animal details rather than pile up on them.
  if (!active || !state || menu || chat || scripted || detailsOpen) return null;
  const spot = current && societySpots.find((s) => s.id === current.spot);
  const lines = current ? societyTimeline(current) : [];
  const line = lines.find((l) => l.from <= now && now < l.to);
  if (folded)
    return (
      <button
        className="society-chip"
        onClick={() => setFolded(false)}
        aria-label="展开岛上的讨论"
      >
        <MessageCircle size={16} />
        <span>
          {state.paused
            ? "岛上的讨论已暂停"
            : line
              ? `${line.speaker}：${line.text}`
              : current
                ? spot && now < Date.parse(current.startAt)
                  ? `正在赶去${spot.name}…`
                  : `正在聊：${current.topic}`
                : "岛上的讨论"}
        </span>
      </button>
    );
  // Only a resident that can deep-chat can be spoken to; the others still play.
  const partners = (current?.participants ?? []).filter((name) =>
    personaFor(societyAgentId(name)),
  );
  const visit = menus.actions?.().visit;
  return (
    <aside className="society-feed" aria-label="岛上的讨论">
      <header>
        <strong>岛上的讨论</strong>
        <div className="society-feed-tools">
          {state.canPause && (
            <button
              className="society-switch"
              disabled={switching}
              onClick={() => void flip(!state.paused)}
            >
              {state.paused ? <Play size={14} /> : <Pause size={14} />}
              {state.paused ? "继续讨论" : "暂停讨论"}
            </button>
          )}
          <button onClick={() => setFolded(true)} aria-label="收起岛上的讨论">
            <ChevronDown size={16} />
          </button>
        </div>
      </header>
      <div className="society-feed-scroll">
        {error && (
          <p className="society-error" role="alert">
            {error}
          </p>
        )}
        {state.paused ? (
          <p className="society-quiet" role="status">
            {state.canPause
              ? "讨论已暂停。点「继续讨论」，伙伴们会再聚到一起。"
              : "岛主暂停了讨论，这里暂时安静。"}
          </p>
        ) : current && spot ? (
          <section className="society-card society-live" aria-live="polite">
            <p className="society-kicker">
              {now < Date.parse(current.startAt) ? "正在赶来" : "正在讨论"} ·{" "}
              {spot.name}
            </p>
            <h3>{current.topic}</h3>
            <ol className="society-lines">
              {lines.map((l, i) =>
                l.from > now ? null : (
                  <li
                    key={i}
                    className={line?.from === l.from ? "society-speaking" : ""}
                  >
                    <b>{l.speaker}</b>
                    <span>{l.text}</span>
                  </li>
                ),
              )}
            </ol>
            <div className="society-actions">
              {visit && (
                <button onClick={() => visit(spot.view.x, spot.view.z, spot.x, spot.z)}>
                  <MapPin size={14} />
                  去看看
                </button>
              )}
              {partners.length > 0 && (
                <>
                  <span className="society-ask">我也想说说</span>
                  {partners.map((name) => (
                    <button
                      key={name}
                      onClick={() =>
                        dialogue.openNpcChat(societyAgentId(name), current.id)
                      }
                    >
                      和{name}说说
                    </button>
                  ))}
                </>
              )}
            </div>
          </section>
        ) : (
          <p className="society-quiet" role="status">
            {state.pending
              ? "伙伴们正要凑到一起…"
              : "现在很安静，大家各自在忙。过一会儿会有新的讨论。"}
          </p>
        )}
        {state.recent.map((d) => (
          <PastDiscussion
            key={d.id}
            discussion={d}
            open={opened === d.id}
            onToggle={() => setOpened(opened === d.id ? null : d.id)}
          />
        ))}
      </div>
    </aside>
  );
}
