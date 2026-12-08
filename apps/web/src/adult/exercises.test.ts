import { expect, it } from "vitest";
import { sampleStory, type AdultPractice } from "@island/contracts";
import { exercisesForGoal, practiceGoals, transferExercise } from "./exercises";

it("discovers new intents and carries the selected intention to another topic", () => {
  const make = (id: string, topic: string, goals: string[]): AdultPractice => ({
    id,
    topic,
    goals,
    sortOrder: 10,
    story: sampleStory(),
  });
  const music = make("practice-music", "合奏", ["合作", "好奇观察"]);
  const reef = make("practice-reef", "海洋生态", ["好奇观察"]);
  const catalog = [music, reef];
  expect(practiceGoals(catalog)).toEqual(["合作", "好奇观察"]);
  expect(exercisesForGoal(catalog, "合作")).toEqual([music]);
  expect(transferExercise(catalog, music, "好奇观察")).toEqual({
    goal: "好奇观察",
    next: reef,
  });
  expect(transferExercise([music], music, null)).toBeNull();
});
