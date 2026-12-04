import { describe, expect, it } from "vitest";
import { SPECIES, interestLabels, speciesProfiles } from "./species.js";

describe("the species registry", () => {
  it("has a profile for every species, and no other", () => {
    expect(Object.keys(speciesProfiles).sort()).toEqual([...SPECIES].sort());
  });
  it("says of every species whether it is born on its own and goes out", () => {
    // Not left to a default: a species added as a placed companion has to
    // say no, or it quietly changes the friends existing players already have.
    for (const species of SPECIES) {
      const { naturalBirth, encounters } = speciesProfiles[species].ecology;
      expect(typeof naturalBirth, species).toBe("boolean");
      expect(typeof encounters, species).toBe("boolean");
    }
  });
  it("names every preference a player may read", () => {
    for (const species of SPECIES)
      expect(interestLabels[speciesProfiles[species].ecology.prefer], species).toBeTruthy();
  });
  it("gives a spring in the step only to the fighting bird, for six seconds", () => {
    const greeting = SPECIES.filter((s) => speciesProfiles[s].behavior.greeting);
    expect(greeting).toEqual(["zapfist"]);
    expect(speciesProfiles.zapfist.behavior.greeting).toEqual({ seconds: 6 });
  });
});
