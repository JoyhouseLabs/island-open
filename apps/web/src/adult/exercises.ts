import type { AdultPractice as Exercise } from "@island/contracts";

export function practiceGoals(catalog: readonly Exercise[]) {
  return [...new Set(catalog.flatMap((exercise) => exercise.goals))];
}

export function exercisesForGoal(
  catalog: readonly Exercise[],
  goal: string | null,
) {
  return goal
    ? catalog.filter((exercise) => exercise.goals.includes(goal))
    : catalog;
}

/** Invite transfer across topics, giving the player's stated intention first choice. */
export function transferExercise(
  catalog: readonly Exercise[],
  current: Exercise,
  preferred: string | null,
) {
  const goals =
    preferred && current.goals.includes(preferred)
      ? [preferred, ...current.goals.filter((goal) => goal !== preferred)]
      : current.goals;
  for (const goal of goals) {
    const next = catalog.find(
      (other) =>
        other.id !== current.id &&
        other.topic !== current.topic &&
        other.goals.includes(goal),
    );
    if (next) return { goal, next };
  }
  return null;
}
