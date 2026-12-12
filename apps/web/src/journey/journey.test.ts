import { it, expect } from "vitest";
import { islandViewSchema } from "@island/contracts";
import {
  initial,
  restore,
  advance,
  guideView,
  lampRequest,
  swatches,
  verses,
  type Action,
} from "./journey";
it("reads the actual opening and gates each transition on a player action", () => {
  expect(verses).toHaveLength(3);
  expect(restore('{"at":5}')).toEqual(initial);
  for (const first of [0, 1] as const) {
    let s = initial;
    const run = (a: Action) => {
      s = advance(s, a);
      expect(restore(JSON.stringify(s))).toEqual(s);
      islandViewSchema.parse(guideView(s));
    };
    run("go");
    run({ verse: 0 });
    run("make");
    expect(s.at).toBe(1);
    run({ verse: 1 });
    run("make");
    run("home");
    expect(s.at).toBe(2);
    run("night");
    run("night");
    run({ color: 2 });
    run("home");
    expect(s.at).toBe(2);
    run("night");
    run("home");
    run("see");
    expect(s.at).toBe(3);
    run({ spot: first });
    run("see");
    run({ confirm: 1 });
    expect(s.at).toBe(4);
    run("compare");
    expect(s.spot).not.toBe(first);
    run({ confirm: 0 });
    expect(s.at).toBe(4);
    run({ confirm: 1 });
    expect(s.at).toBe(5);
    run("restart");
    expect(s).toEqual(initial);
  }
});
it("keeps the chosen colour in the real workshop model", () => {
  swatches.forEach((swatch, i) => {
    const part = lampRequest(i).blueprint.parts.find((p) => p.light)!;
    expect(part.color).toBe(swatch.color);
    expect(part.light?.color).toBe(swatch.color);
  });
});
