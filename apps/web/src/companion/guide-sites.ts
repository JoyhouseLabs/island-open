import type { IslandView, SubSceneId } from "@island/contracts";
import {
  beachFeatures,
  dinosaurHabitats,
  forestTrail,
  gardenBeds,
  gardenGreenhouse,
  gardenPond,
  homeFeatures,
  labFeatures,
  libraryFeatures,
  meadowFeatures,
  mountainFeatures,
  nurseryFeatures,
  pondFeatures,
  pondShape,
  starlightFeatures,
} from "@island/world-core";
import { sceneConfig } from "../sceneConfig";

type Point = { x: number; z: number };
type Spot = Point & { spot: string; radius: number; hint?: string };
const at = (p: Point, spot: string, radius = 8, hint?: string): Spot => ({
  x: p.x,
  z: p.z,
  spot,
  radius,
  hint,
});
const gate = (z: number) => at({ x: 0, z }, "入口", 9);
const sites: Record<SubSceneId, Spot[]> = {
  library: [
    gate(libraryFeatures.gate),
    at(
      libraryFeatures.pavilion,
      "书墙旁",
      13,
      "点书墙选一本书。读完一段，试着用自己的话讲给小墨听。",
    ),
    at(
      libraryFeatures.table,
      "阅读角",
      8,
      "找找桌上悬浮的书。猜一猜，故事会从哪里开始？",
    ),
    ...libraryFeatures.lamps.map((p) =>
      at(p, "落地灯旁", 5, "跟着灯光找一找，书墙和阅读角各在哪里？"),
    ),
  ],
  dinosaur: dinosaurHabitats.map((p) =>
    at(
      p,
      p.title,
      p.r,
      {
        pterosaur: "观察翅膀的轮廓。翼龙和今天的鸟，飞起来有什么不同？",
        raptor: "看看脚印的间距，哪些线索能帮你判断它走得快不快？",
        nest: "观察蛋巢，想想什么样的位置适合保护幼崽？",
        peacock: "等孔雀展开尾羽，看看花纹是怎样排列的。",
      }[p.id],
    ),
  ),
  garden: [
    at(gardenPond, "睡莲池边", 13, "轻触水面，看看涟漪怎么扩散。"),
    at(gardenGreenhouse, "温室旁", 13),
    ...gardenBeds.map((p) => at(p, "花床旁", 11)),
  ],
  home: [
    gate(homeFeatures.gate),
    at(homeFeatures.plaza, "庭院中心"),
    at(homeFeatures.well, "水井旁", 6),
    ...homeFeatures.cabins.map((p) => at(p, "小屋旁")),
  ],
  meadow: [gate(meadowFeatures.gate), at(meadowFeatures.blanket, "野餐垫旁")],
  forest: forestTrail.map((p) => at(p, "林间小径", 10)),
  lab: [
    gate(labFeatures.gate),
    at(labFeatures.armillary, "浑天仪旁"),
    at(labFeatures.dome, "穹顶旁"),
    ...labFeatures.benches.map((p) => at(p, "实验台旁")),
    ...labFeatures.beds.map((p) => at(p, "试验田旁")),
  ],
  nursery: [
    gate(nurseryFeatures.gate),
    at(nurseryFeatures.greenhouse, "温室旁", 16),
    at(nurseryFeatures.barrel, "水桶旁"),
    ...nurseryFeatures.beds.map((p) => at(p, "苗床旁")),
  ],
  mountain: [
    gate(mountainFeatures.gate),
    at(mountainFeatures.platform, "观景台"),
    at(mountainFeatures.bench, "长椅旁"),
  ],
  beach: [
    gate(beachFeatures.gate),
    at(beachFeatures.umbrella, "遮阳伞旁"),
    at(beachFeatures.driftwood, "漂流木旁"),
    ...beachFeatures.palms.map((p) => at(p, "棕榈树旁")),
  ],
  pond: [
    gate(pondFeatures.gate),
    at({ x: pondFeatures.bridge.x2, z: pondFeatures.bridge.z }, "木桥旁"),
    at(pondShape, "水边", pondShape.rx + 4),
  ],
  starlight: [
    at(starlightFeatures.cave, "洞口"),
    ...starlightFeatures.stones.map((p) => at(p, "星石旁")),
  ],
};

export function roomSite(room: SubSceneId, player: Point | null) {
  let closest: Spot | undefined,
    distance = Infinity;
  if (player)
    for (const site of sites[room]) {
      const d = Math.hypot(player.x - site.x, player.z - site.z);
      if (d <= site.radius && d < distance) {
        closest = site;
        distance = d;
      }
    }
  const config = sceneConfig[room];
  return {
    area: "room" as const,
    room,
    spot: closest?.spot,
    hint: closest?.hint ?? config.hints.explore + "。" + config.noteHint,
  };
}

export type GuideSite =
  | "island"
  | SubSceneId
  | Omit<Extract<IslandView, { area: "wilderness" }>, "nearby" | "facing">
  | Omit<Extract<IslandView, { area: "place" }>, "nearby" | "facing">;
