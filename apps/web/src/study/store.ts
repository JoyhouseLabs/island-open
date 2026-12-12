/**
 * Study: the learning question an island animal now and then asks the child
 * who pats it.
 *
 * The rules that matter are the server's: who is asked, which question, the
 * cooldown, whether an answer was right, the star. This store holds what the
 * browser keeps between one click and the next — whether this pat is one
 * that asks, the question on screen, and the result until it is put away.
 */
import { useSyncExternalStore } from "react";
import {
  STUDY_RULES,
  type StudyAnswer,
  type StudyCourseProgress,
  type StudyOffer,
  type StudyResult,
  type StudyUnavailable,
} from "@island/contracts";
import { api } from "../api";
import { featuresStatus } from "../contentStore";

/** Who is playing, as the page knows when it mounts the card. The browser
 *  gates on it only to save requests: the server decides for itself. */
export type StudySession = {
  /** Signed in, and not as a visitor: only an owner is asked. */
  owner: boolean;
  player?: string;
  /** The island's record id, which the server checks is the owner's own. */
  world?: string;
};

/** What the browser knows that decides whether a pat may bring a question. */
export type StudyGate = {
  /** Whether the feature is switched on for this deployment. */
  enabled: boolean;
  /** Signed in, and not as a visitor: only an owner is asked. */
  owner: boolean;
  /** Nothing else has the foreground (a chat, a panel). */
  quiet: boolean;
};

/** Whether a pat may ask at all just now. */
export const studyMayAsk = (gate: StudyGate) => gate.enabled && gate.owner && gate.quiet;
type StudyPartner = { animalId: string; name: string; species: string };

/**
 * Whether this particular pat is one that asks. One pat in five, decided
 * here — which only saves a request: the server enforces the cooldown and
 * decides whether a question comes at all, whatever the browser decides.
 *
 * `sinceLast` is how long ago (ms) this animal last asked in this visit, or
 * null if it did not. The browser's own cooldown is a courtesy, so that a
 * child patting the same friend again and again is not kept waiting on a
 * request that can bring nothing; the server's is the rule.
 */
export function patAsks(
  gate: StudyGate,
  sinceLast: number | null,
  random: () => number = Math.random,
): boolean {
  if (!studyMayAsk(gate)) return false;
  if (sinceLast !== null && sinceLast < STUDY_RULES.cooldownMs) return false;
  return random() < STUDY_RULES.chance;
}

/** What is on screen: the partner asking, and what it asked. */
export type StudyCard =
  | { step: "asking"; offer: StudyOffer; animalId: string; name: string; species: string }
  | {
      step: "answered";
      offer: StudyOffer;
      animalId: string;
      name: string;
      species: string;
      choice: StudyAnswer;
      result: StudyResult;
    };

/** Why there is no next question under the answer on screen. The answer
 *  stays, and says so. */
export type StudyStop =
  | { reason: "cooldown"; retryAt: number }
  | { reason: "empty" }
  | { reason: "finished" }
  | { reason: "failed" };

export class StudyStore {
  card: StudyCard | null = null;
  /** A question is on its way: the pat counts, and nothing else opens. */
  pending = false;
  /** The answer is being sent. */
  sending = false;
  /** The answer could not be sent; the card says so and offers to try again. */
  unsent = false;
  /** Why the partner could not go on under the answer on screen; null while
   *  the next question is on its way, and whenever there is none to say. */
  stopped: StudyStop | null = null;
  /** How far this person has read the 《千字文》, as last heard from the
   *  server; null until it has said. Only ever shown, never decided on. */
  course: StudyCourseProgress | null = null;
  private lastAsked = new Map<string, number>();
  private listeners = new Set<() => void>();
  private version = 0;
  /** Counts every request, so a reply to a pat since put away is dropped. */
  private generation = 0;
  /** Whether the server switched the feature on: null until it has answered. */
  private enabled: boolean | null = null;
  /** Who is playing and on which island, as last told by the page. */
  private session: StudySession = { owner: false };
  /** What the page says may hold the foreground instead (a chat, a panel). */
  private quiet: () => boolean = () => true;

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };
  getVersion = () => this.version;
  private emit() {
    this.version++;
    for (const listener of this.listeners) listener();
  }

  /** Asks the server whether the feature is on, and remembers the answer: a
   *  pat needs to know it at once, and cannot wait on a request. Until it is
   *  known, a pat does not ask. */
  async load() {
    const flags = await featuresStatus();
    if (this.enabled !== flags.study) {
      this.enabled = flags.study;
      this.emit();
    }
  }

  /** Asks the server how far this person has read, for the entry's label.
   *  A failure leaves the label plain: the course itself does not depend on it. */
  async loadCourse() {
    if (!this.canPractice) return;
    const generation = this.generation;
    try {
      const { courses } = await api<{ courses: StudyCourseProgress[] }>("/study/courses");
      if (generation !== this.generation) return;
      this.course = courses.find((c) => c.course === "qianziwen") ?? null;
      this.emit();
    } catch {
      /* the entry reads "从头读" without a count */
    }
  }

  get canPractice() {
    return this.enabled === true && this.session.owner;
  }

  /** Forgets every animal's last question and puts any card away: another
   *  island was opened, or the person signed out. */
  reset() {
    this.generation++;
    this.lastAsked.clear();
    this.course = null;
    this.card = null;
    this.pending = false;
    this.sending = false;
    this.unsent = false;
    this.stopped = null;
    this.emit();
  }

  /** How long ago this animal last asked in this visit, or null if it did not. */
  sinceLast(animalId: string): number | null {
    const at = this.lastAsked.get(animalId);
    return at === undefined ? null : Date.now() - at;
  }

  /**
   * A pat on an animal. Returns true when this pat is one that asks: the
   * caller then leaves its details card closed, and the question — when the
   * server sends one — takes its place.
   */
  pat(input: StudyPartner, openDetails: () => void): boolean {
    if (this.card || this.pending) return false;
    const gate: StudyGate = {
      enabled: this.enabled === true,
      owner: this.session.owner,
      quiet: this.quiet(),
    };
    if (!patAsks(gate, this.sinceLast(input.animalId))) return false;
    void this.request(input, undefined, this.quiet, (offer) => {
      if (!offer || "reason" in offer) openDetails();
    });
    return true;
  }

  practice(
    input: StudyPartner,
    stillSelected: () => boolean,
    closeDetails: () => void,
    feedback: (text: string) => void,
  ) {
    if (!this.canPractice || this.card || this.pending || !stillSelected()) return;
    feedback("伙伴正在找一道题…");
    void this.request(input, "practice", stillSelected, (offer, failed) => {
      if (offer && !("reason" in offer)) closeDetails();
      else if (offer?.reason === "cooldown") {
        const seconds = Math.max(1, Math.ceil((offer.retryAt - Date.now()) / 1000));
        feedback(`再等约 ${seconds} 秒，就能和这位伙伴再学一题。也可以换一位伙伴。`);
      } else {
        feedback(failed ? "刚才没拿到题，请再试一次。" : "这会儿没有新题，可以过一会儿再来。");
      }
    });
  }

  /** The partner reads the course from where this person left off: the next
   *  line of the book, whatever this animal asked a moment ago. */
  readCourse(
    input: StudyPartner,
    stillSelected: () => boolean,
    closeDetails: () => void,
    feedback: (text: string) => void,
  ) {
    if (!this.canPractice || this.card || this.pending || !stillSelected()) return;
    feedback("伙伴正在翻开书…");
    void this.request(input, "course", stillSelected, (offer, failed) => {
      if (offer && !("reason" in offer)) closeDetails();
      else if (offer?.reason === "finished") feedback("《千字文》已经从头读到最后啦。");
      else feedback(failed ? "刚才没翻开书，请再试一次。" : "这会儿读不了，可以过一会儿再来。");
    });
  }

  private async request(
    input: StudyPartner,
    intent: "practice" | "course" | undefined,
    canShow: () => boolean,
    onResult: (offer: StudyOffer | StudyUnavailable | null, failed: boolean) => void,
  ) {
    this.pending = true;
    this.unsent = false;
    const generation = ++this.generation;
    this.emit();
    const world = this.session.world;
    const query = world ? `?world=${encodeURIComponent(world)}` : "";
    let offer: StudyOffer | StudyUnavailable | null = null;
    let failed = false;
    try {
      offer = await api(`/study/offer${query}`, {
        method: "POST",
        body: JSON.stringify({ animalId: input.animalId, species: input.species, intent }),
      });
    } catch {
      failed = true;
    }
    if (generation !== this.generation) return;
    this.pending = false;
    const question = offer && !("reason" in offer) ? offer : null;
    if (question) {
      this.lastAsked.set(input.animalId, Date.now());
      this.stopped = null;
    }
    if (canShow()) {
      if (question)
        this.card = {
          step: "asking",
          offer: question,
          animalId: input.animalId,
          name: input.name,
          species: input.species,
        };
      onResult(offer, failed);
    }
    this.emit();
  }

  /** Asks the partner on screen for the next question, to go straight on from
   *  the answer: no cooldown, and no going back to the details card first.
   *  The answer stays until the question arrives in its place. When none
   *  comes, it stays on with the reason, and can be tried again or left. */
  goOn() {
    const card = this.card;
    if (!card || card.step !== "answered" || this.pending) return;
    void this.request(
      { animalId: card.animalId, name: card.name, species: card.species },
      // A reader going through a course goes on through it.
      card.offer.course ? "course" : "practice",
      () => this.card === card,
      (offer) => {
        if (offer && !("reason" in offer)) return;
        this.stopped =
          offer?.reason === "cooldown"
            ? { reason: "cooldown", retryAt: offer.retryAt }
            : offer?.reason === "empty"
              ? { reason: "empty" }
              : offer?.reason === "finished"
                ? { reason: "finished" }
                : { reason: "failed" };
      },
    );
  }

  /** Sends the choice and shows what the server judges of it. Resolves when
   *  the card shows the result, or was put away meanwhile. */
  async answer(choice: StudyAnswer): Promise<void> {
    const card = this.card;
    if (!card || card.step !== "asking" || this.sending) return;
    const generation = this.generation;
    this.sending = true;
    this.unsent = false;
    this.emit();
    try {
      const result = await api<StudyResult>("/study/answer", {
        method: "POST",
        body: JSON.stringify({ offerId: card.offer.offerId, answer: choice }),
      });
      // Put away, or replaced, while the answer was on its way.
      if (this.card !== card) return;
      this.card = {
        step: "answered",
        offer: card.offer,
        animalId: card.animalId,
        name: card.name,
        species: card.species,
        choice,
        result,
      };
      this.stopped = null;
      if (result.course) this.course = result.course;
    } catch {
      if (this.card !== card) return;
      // Not sent. The question is still open, so it can be tried again.
      this.unsent = true;
    } finally {
      if (generation === this.generation) {
        this.sending = false;
        this.emit();
      }
    }
  }

  /** The page says who is playing, on which island, and what else may hold
   *  the foreground. A question on screen was asked of somebody on an
   *  island; when either changes, it is put away. */
  bind(session: StudySession, quiet: () => boolean) {
    const before = this.session;
    this.session = session;
    this.quiet = quiet;
    if (before.owner !== session.owner || before.player !== session.player || before.world !== session.world)
      this.reset();
  }

  /** Puts the question away, answered or not. */
  close() {
    if (!this.card && !this.pending) return;
    this.generation++;
    this.card = null;
    this.pending = false;
    this.sending = false;
    this.unsent = false;
    this.stopped = null;
    this.emit();
  }
}

export const study = new StudyStore();

export function useStudy(): StudyStore {
  useSyncExternalStore(study.subscribe, study.getVersion);
  return study;
}
