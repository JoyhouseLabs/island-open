import type { ReadingDemo } from "@island/contracts";

/** The first published version of two lessons predates two fields: a reading
 *  step's `demo` and a series' `description`. Back then the client worked out
 *  what to show from the lesson's id. A lesson someone has started stays on
 *  the version it began with, so those versions are read for as long as such
 *  sessions exist, and the old connection lives here, and only here. It can
 *  go once no session is left on a version without the fields. */

/** The picture a reading step of lesson `lessonId` showed before steps
 *  could say which one they wanted. */
export function legacyReadingDemo(lessonId: string): ReadingDemo | undefined {
  return lessonId === "cat-shape-lab" ? "cat-parts" : undefined;
}

/** What the series `seriesId` was about before lessons could say it. */
export function legacySeriesDescription(
  seriesId: string,
): string | undefined {
  return seriesId === "geometry-ai"
    ? "先观察与描述，再调整参数，最后用样例训练和检验。前三课自由探索，后两课按前置任务解锁；可以和家长一起完成。"
    : undefined;
}
