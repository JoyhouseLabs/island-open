import type { PlaceConfig } from "@island/contracts";
import { placeWalkSpec, walkSpecs, type WalkSpec } from "@island/world-core";

/** Every published place is addressed by the scene key "place-<id>". */
export const placeSceneId = (id: string) => `place-${id}`;

const specs = new Map<string, WalkSpec>();

export { placeWalkSpec } from "@island/world-core";

export function registerPlaces(places: PlaceConfig[]) {
  specs.clear();
  for (const place of places)
    specs.set(placeSceneId(place.id), placeWalkSpec(place));
}

/** Built-in scenes come from world-core; places from the registry above. */
export function specFor(scene: string): WalkSpec {
  return (
    walkSpecs[scene as keyof typeof walkSpecs] ??
    specs.get(scene) ??
    walkSpecs.island
  );
}
