import { subSceneIds, type SubSceneId } from "@island/contracts";

/** A scene the game itself opens: the island, or one of its rooms. A
 *  published place is known by no id here. */
export type SceneId = "island" | SubSceneId;

/** Whether `scene` names such a scene. Tables keyed by scene take only these
 *  ids, so that a misspelled one does not compile; a scene that came in as
 *  text at runtime is asked with this first. */
export function isSceneId(scene: string): scene is SceneId {
  return scene === "island" || (subSceneIds as readonly string[]).includes(scene);
}
