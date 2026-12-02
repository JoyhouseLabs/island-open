import type { CreationDefinition } from "@island/contracts";
import { paths } from "../routes";

/** Opening this route only previews the account's saved version. The player still confirms on the ground. */
export function creationPlacementPath(creation: CreationDefinition) {
  const params = new URLSearchParams({
    placeCreation: creation.id,
    version: String(creation.version),
  });
  return `${paths.island}?${params}`;
}
