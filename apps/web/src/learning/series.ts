import type { LearningCatalog } from "@island/contracts";
import { legacySeriesDescription } from "./legacy";

export type Series = {
  id: string;
  title: string;
  /** What the series is about, if its lessons say; a series whose published
   *  version predates the field is read the old way. */
  description: string | undefined;
  lessons: LearningCatalog["lessons"];
};

/** The series among a catalogue's lessons, each with the name and the
 *  introduction its lessons agree on, and its lessons in order. A lesson
 *  without a series is not listed here. */
export function seriesOf(
  lessons: LearningCatalog["lessons"],
): Series[] {
  const series = new Map<string, Series>();
  for (const entry of lessons) {
    const of = entry.lesson.series;
    if (!of) continue;
    const got = series.get(of.id) ?? {
      id: of.id,
      title: of.title,
      description: of.description ?? legacySeriesDescription(of.id),
      lessons: [],
    };
    got.lessons.push(entry);
    series.set(of.id, got);
  }
  for (const of of series.values())
    of.lessons.sort(
      (a, b) => a.lesson.series!.order - b.lesson.series!.order,
    );
  return [...series.values()];
}
