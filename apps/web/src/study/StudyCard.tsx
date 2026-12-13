import { useInputLayer } from "../navigation/inputLayers";
import { useEffect, useRef, useState } from "react";
import { Volume2, X } from "lucide-react";
import { isSpeaking, speak, stopSpeaking } from "../tutor/speech";
import { growth } from "../progress/store";
import QuestionView, { studyHeading } from "./QuestionView";
import { study, useStudy, type StudyCard as Card } from "./store";
import "./study.css";

/** Everything the card reads aloud for a question still to be answered. */
function readAloud(card: Card) {
  const q = card.offer.question;
  const options = q.options.map((o, i) => `${"一二三四"[i]}，${o}`).join("。");
  const ask =
    q.kind === "arithmetic"
      ? `${q.story} ${q.a}${q.op === "add" ? "加" : q.op === "sub" ? "减" : "乘以"}${q.b}，等于多少？`
      : q.kind === "recite"
        ? `${q.given} ${q.mode === "next" ? "下一句是什么？" : "哪一句写在书里？"}`
        : q.prompt;
  // The speech service takes 300 characters at most.
  return `${card.name}说，${card.offer.greeting} ${ask} ${options}`.slice(0, 300);
}

/** How far the journal is towards the next star, in a sentence. */
function nextStarLine(judged: Extract<Card, { step: "answered" }>) {
  const next = judged.result.tally.nextStar;
  if (!next) return "学习小星的星星都拿到啦。";
  const left = next.needs - next.towards;
  return left <= 0
    ? `「${next.title}」的星星马上就到。`
    : `再答对 ${left} 道题，就能完成「${next.title}」。`;
}

/** Where the course stands, as a line: "《千字文》 37 / 249". */
const courseLine = (course: { title: string; step: number; total: number }) =>
  `《${course.title}》 ${course.step} / ${course.total}`;

/** The thin bar under the question of a course: how much of the book is read. */
function CourseBar({ course }: { course: { title: string; step: number; total: number; marks: number[] } }) {
  const percent = Math.min(100, Math.round((course.step / course.total) * 100));
  return (
    <div className="study-course" role="group" aria-label="读书进度">
      <p className="study-course-line">{courseLine(course)}</p>
      <div
        className="study-course-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={course.total}
        aria-valuenow={course.step}
        aria-label={`《${course.title}》读到第 ${course.step} 句`}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/**
 * The question an animal just asked, over a dimmed island. It reads the
 * question out if asked to, takes a choice, and shows what the server
 * judged: the right answer either way, and a star if one was earned. Under
 * the answer, "继续学习" has the same partner ask the next question at once.
 *
 * The card never knows the answer before the server says. It puts itself
 * away if nobody answers: a question goes stale after two minutes.
 */
export default function StudyCard() {
  const store = useStudy();
  const card = store.card;
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [speaking, setSpeaking] = useState(false);

  // Reading aloud stops when the card goes.
  useEffect(() => {
    if (!card) return;
    return () => stopSpeaking();
  }, [card?.offer.offerId]);

  useEffect(() => {
    if (!card) return;
    closeRef.current?.focus();
    setSpeaking(false);
  }, [card]);

  // A question nobody answers is put away once it has gone stale.
  useEffect(() => {
    if (!card || card.step !== "asking") return;
    const timer = setTimeout(
      () => study.close(),
      Math.max(0, card.offer.expiresAt - Date.now()) + 800,
    );
    return () => clearTimeout(timer);
  }, [card]);

  // The server wrote the star: the browser's copy of the journal is read
  // again, so the growth book shows the task as done without a reload.
  useEffect(() => {
    if (!card || card.step !== "answered") return;
    growth.refresh();
  }, [card]);

  const leave = () => {
    stopSpeaking();
    study.close();
  };
  useInputLayer("question", !!card, cardRef, leave);
  if (!card) return null;
  const q = card.offer.question;
  // Narrowed once: from here a question on screen is either being asked or
  // has been judged, and the parts below take the one they mean.
  const judged: Extract<Card, { step: "answered" }> | null =
    card.step === "answered" ? card : null;
  // Under an answer: why the partner could not go on, if it could not. While
  // the next question is on its way — which, under an answer, is only from
  // "继续学习" — the answer stays on screen until the question takes its place.
  const stop = store.stopped;
  const nothingLeft = stop?.reason === "empty" || stop?.reason === "finished";

  const read = () => {
    if (isSpeaking()) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    void speak(readAloud(card), { onEnd: () => setSpeaking(false) });
  };

  return (
    <div
      className="modal-backdrop study-backdrop"
      onClick={leave}
    >
      <div
        className="study-card"
        role="dialog"
        aria-modal="true"
        aria-label={`${card.name}的小问题`}
        // The card takes focus itself, so that it can take it back: keys
        // are handled here, and that only works while focus is inside.
        tabIndex={-1}
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        // A click on something that does not take focus — a corner of the
        // figure — would leave focus on the body, where no key of the card
        // arrives. So a click anywhere in the card keeps focus in it.
        onPointerUp={() => {
          if (!cardRef.current?.contains(document.activeElement)) cardRef.current?.focus();
        }}
        onKeyDown={e => e.stopPropagation()}
      >
        <header className="study-head">
          <p className="study-who">
            <strong>{card.name}</strong>
            <span>{studyHeading(q)}</span>
          </p>
          <button
            ref={closeRef}
            type="button"
            className="modal-close study-close"
            aria-label="先不答这道题"
            onClick={leave}
          >
            <X size={22} />
          </button>
        </header>

        {!judged && <p className="study-greeting">{card.offer.greeting}</p>}
        {!judged && card.offer.course && <CourseBar course={card.offer.course} />}

        <div className={judged ? "study-body is-dim" : "study-body"}>
          <QuestionView
            question={q}
            dim={judged !== null || store.sending}
            onChoose={(option) => void study.answer(option)}
          />
        </div>

        {store.unsent && (
          <p className="study-unsent" role="alert">
            回答没有送出去。再点一次你的答案试试。
          </p>
        )}

        {judged && (
          <section className="study-result" aria-live="polite">
            <p className={judged.result.correct ? "study-verdict is-right" : "study-verdict"}>
              {judged.result.correct ? "答对啦" : "差一点点"}
            </p>
            <p className="study-remark">{judged.result.remark}</p>
            {judged.result.completed.map((task) => (
              <p className="study-stars" key={task.id}>完成「{task.title}」 · +{task.stars} ★{task.badges?.length ? ` · 勋章「${task.badges.join("」「")}」` : ""}</p>
            ))}
            {judged.result.course && judged.result.correct && (
              <p className="study-course-step" key={judged.result.course.step}>
                {judged.result.course.step >= judged.result.course.total
                  ? `《${judged.result.course.title}》从头读完啦！`
                  : `读到第 ${judged.result.course.step} 句了，一共 ${judged.result.course.total} 句。`}
              </p>
            )}
            {(judged.result.course ?? judged.offer.course) && (
              <CourseBar course={(judged.result.course ?? judged.offer.course)!} />
            )}
            <p className="study-stars">{nextStarLine(judged)}</p>
            <dl className="study-tally">
              <div>
                <dt>答对</dt>
                <dd>{judged.result.tally.right}</dd>
              </div>
              <div>
                <dt>一共答了</dt>
                <dd>{judged.result.tally.answered}</dd>
              </div>
            </dl>
            {stop?.reason === "cooldown" && (
              <p className="study-stop">
                再等约 {Math.max(1, Math.ceil((stop.retryAt - Date.now()) / 1000))} 秒，就能和
                {card.name} 继续学。
              </p>
            )}
            {stop?.reason === "empty" && (
              <p className="study-stop">能问的题刚才都问过啦，过一会儿再来找 {card.name} 吧。</p>
            )}
            {stop?.reason === "finished" && (
              <p className="study-stop">《千字文》已经从头读到最后啦。可以点「先去玩」，或者让伙伴再出别的题。</p>
            )}
            {stop?.reason === "failed" && (
              <p className="study-stop" role="alert">
                下一道题没拿到，再试一次。
              </p>
            )}
            <div className="study-go-on">
              {nothingLeft || (
                <button
                  type="button"
                  className="study-again"
                  disabled={store.pending}
                  onClick={() => {
                    stopSpeaking();
                    study.goOn();
                  }}
                >
                  {store.pending ? "正在找下一道题…" : "继续学习"}
                </button>
              )}
              <button
                type="button"
                className={nothingLeft ? "study-again" : "study-leave"}
                onClick={leave}
              >
                先去玩
              </button>
            </div>
          </section>
        )}

        {!judged && (
          <button type="button" className="study-read" onClick={read}>
            <Volume2 size={17} />
            {speaking ? "停一下" : "读给我听"}
          </button>
        )}
      </div>
    </div>
  );
}
