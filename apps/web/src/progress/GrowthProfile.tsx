import { useEffect, useState } from "react";
import {
  Award,
  BookOpen,
  Bookmark,
  Lamp,
  Wind,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  studyCourseIds,
  studyCourses,
  type StudyCourseProgress,
} from "@island/contracts";
import { badgeStates, taskGoalCount, type BadgeDef } from "@island/world-core";
import { api } from "../api";
import { featuresStatus } from "../contentStore";
import { useGrowth } from "./store";
import "./growth-profile.css";

const icons: Record<string, LucideIcon> = {
  book: BookOpen,
  zap: Zap,
  wind: Wind,
  lamp: Lamp,
  bookmark: Bookmark,
};
const iconOf = (badge: BadgeDef) => icons[badge.icon] ?? Award;

const day = (at: number) =>
  new Date(at).toLocaleDateString("zh-CN", { month: "long", day: "numeric" });

/** How far the signed-in reader has got, as the server said when this opened.
 *  Null until it has said, and whenever it could not: the row then makes no
 *  claim about how far, and only offers the way in. */
function useCourse(signedIn: boolean) {
  const [course, setCourse] = useState<StudyCourseProgress | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    void featuresStatus()
      .then((flags) =>
        flags.study
          ? api<{ courses: StudyCourseProgress[] }>("/study/courses")
          : null,
      )
      .then((result) => {
        if (current && result) setCourse(result.courses[0] ?? null);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [signedIn]);
  return course;
}

/**
 * One person's growth: what is being learned, the badges earned, and the
 * trail of what was done. It reads the journal and decides nothing — whether
 * a badge is earned or a course finished is the server's to say, and is only
 * shown here. Stars are a currency, so they are not on it: they are in the
 * star shop.
 */
export default function GrowthProfile({
  signedIn,
  visiting = false,
  read,
}: {
  /** Whether to ask the server how far the reader has got. */
  signedIn: boolean;
  /** On somebody else's island. The course is read with a partner at home. */
  visiting?: boolean;
  /** What the course row's button does. */
  read: () => void;
}) {
  const { state, tasks, progress } = useGrowth();
  const course = useCourse(signedIn);
  const medals = badgeStates(state);
  const earned = medals.filter((medal) => medal.earned).length;
  const next = tasks.find((task) => !state.done[task.id]);
  // The only course there is. The row is written for one course, as is the reader.
  const title = course?.title ?? studyCourses[studyCourseIds[0]!]!.title;
  const total = course?.total ?? 0;
  const step = course?.step ?? 0;
  const finished = !!course && step >= total;
  return (
    <div className="profile">
      <p className="profile-next">
        {next ? (
          <>
            下一件小事：<strong>{next.title}</strong> · {progress(next.id)} /{" "}
            {taskGoalCount(next)} · {next.story}
          </>
        ) : (
          "列出来的小事都做完了。去岛上随便走走吧。"
        )}
      </p>

      <section className="profile-block" aria-label="在学什么">
        <h3>在学什么</h3>
        <div className="profile-course">
          <div>
            <strong>《{title}》</strong>
            <small>
              {!signedIn
                ? "登录后，伙伴会替你记下读到哪一句。"
                : finished
                  ? "已经从头读到了最后一句。"
                  : step > 0
                    ? `读到第 ${step} / ${total} 句，接着往下读。`
                    : `找一位伙伴，从头读，一句接一句。`}
            </small>
          </div>
          {course && step > 0 && !finished && (
            <progress
              className="profile-bar"
              max={total}
              value={step}
              aria-label={`读到第 ${step} 句，共 ${total} 句`}
            />
          )}
          {signedIn && !finished && (
            <button className="profile-read" onClick={read}>
              {visiting ? "回到自己的家园读" : step > 0 ? "接着读" : "找伙伴一起读"}
            </button>
          )}
        </div>
      </section>

      <section className="profile-block" aria-label="勋章">
        <h3>
          勋章<small>{earned} / {medals.length}</small>
        </h3>
        <ul className="profile-badges">
          {medals.map(({ reward, earned: has, at, how }) => {
            const Icon = iconOf(reward);
            return (
              <li key={reward.id} className={has ? "earned" : "locked"}>
                <span className="profile-medal" aria-hidden="true">
                  <Icon size={20} strokeWidth={1.8} />
                </span>
                <strong>{reward.title}</strong>
                <small>{has ? (at === null ? "已获得" : `${day(at)} 获得`) : how}</small>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="profile-block" aria-label="足迹">
        <h3>足迹</h3>
        {state.deeds.length === 0 ? (
          <p className="tiny-note">还没有记录。种一朵花、读一页书，都算数。</p>
        ) : (
          <ol className="profile-deeds">
            {state.deeds.map((deed, i) => (
              <li key={`${deed.at}:${i}`}>
                <time dateTime={new Date(deed.at).toISOString()}>{day(deed.at)}</time>
                <span>{deed.text}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
