import { sceneRegistry, type SubSceneId } from "@island/contracts";

const roomPaths = Object.fromEntries(
  sceneRegistry
    .filter((scene) => scene.kind === "room")
    .map((scene) => [scene.id, `/${scene.id}`]),
) as Record<SubSceneId, string>;

// Only implemented scenes are routable. New modules get their own page and path.
export const paths: {
  island: string;
  lamp: string;
  books: string;
  studio: string;
  stories: string;
  adult: string;
  wilderness: string;
} & Record<SubSceneId, string> = {
  island: "/island",
  lamp: "/journey/lamp",
  wilderness: "/dinosaur/explore",
  books: "/books",
  studio: "/studio",
  stories: "/stories",
  adult: "/adult",
  ...roomPaths,
};

export const pageTitles: Record<string, string> = {
  [paths.lamp]: "给远方的朋友留一盏灯 · 心灵家园",
  [paths.wilderness]: "外围探索 · 心灵家园",
  "/read-along": "林间书屋 · 心灵家园",
  [paths.books]: "林间书屋 · 心灵家园",
  [paths.adult]: "成人练习室 · 心灵家园",
  [paths.stories]: "故事工坊 · 心灵家园",
  [paths.studio]: "AI 工坊 · 心灵家园",
};
for (const scene of sceneRegistry)
  pageTitles[scene.kind === "world" ? paths.island : `/${scene.id}`] =
    `${scene.name} · 心灵家园`;

/** Read-only visit links (param routes cannot be literal keys above). */
export const visitIslandPath = (worldId: string, t: string) =>
  `/visit/${worldId}?t=${encodeURIComponent(t)}`;
export const visitScenePath = (worldId: string, scene: SubSceneId, t: string) =>
  `/visit/${worldId}/${scene}?t=${encodeURIComponent(t)}`;

export const packPlacePath = (
  releaseId: string,
  placeId: string,
  worldId?: string | null,
  anchorId?:string,
) =>
  `/packs/${encodeURIComponent(releaseId)}/${encodeURIComponent(placeId)}${worldId ? "?world=" + encodeURIComponent(worldId) : ""}${anchorId?"#"+encodeURIComponent(anchorId):""}`;
