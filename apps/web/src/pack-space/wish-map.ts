import {
  type CoursePack,
  type LessonStep,
  type WishDraft,
  type WishRequest,
  type PackSpace,
  readWishDraft,
} from "@island/contracts";
import { tidy, unique, validateDraft, type Scene } from "./map-state";
export type WishService = {
  label: string;
  generate: (req: WishRequest) => Promise<WishDraft>;
};
export function templateWish({ wish, spatial }: WishRequest): WishDraft {
  const theme = /夜|星|傍晚|夕阳/.test(wish)
    ? "sunset"
    : /水|池|湖|河/.test(wish)
      ? "pond"
      : "forest";
  const layout = /平台|楼|台阶/.test(wish) ? "terrace" : "bridge";
  const name = spatial
    ? layout === "bridge"
      ? "木桥观察站"
      : "高低观察台"
    : theme === "pond"
      ? "池边观察站"
      : theme === "sunset"
        ? "晚霞小径"
        : "树影小径";
  return {
    name,
    theme,
    layout,
    title: "观察与比较",
    invitation: "来" + name + "一起留下观察记录。",
    investigate: "先找一个固定的参照物，换一个位置后，你发现了什么？",
  };
}
// Reviewed examples. Model output never becomes a key to a scored question.
export function practice(wish: string) {
  if (/影子|光影|阴影|遮光/.test(wish))
    return {
      title: "影子从哪里来",
      question: "晴天里，桥板为什么会在桥下留下影子？",
      options: ["桥板挡住了直射的阳光", "桥板把阳光变成黑色"],
      correctIndex: 0,
      hint: "从太阳到地面，光经过的路上有什么？",
    };
  if (/倒影|反射/.test(wish))
    return {
      title: "水面上的图像",
      question: "平静的水面为什么能映出树的倒影？",
      options: ["水底长着一棵倒过来的树", "树反射来的光又被水面反射进眼睛"],
      correctIndex: 1,
      hint: "想想镜子怎样让你看见自己的脸。",
    };
  if (/对称|镜像/.test(wish))
    return {
      title: "寻找对称",
      question: "把一个平面图形沿一条直线对折，怎样判断这条线是对称轴？",
      options: ["两边能完全重合", "两边颜色相同就行"],
      correctIndex: 0,
      hint: "比较边缘和角的位置。",
    };
  return {
    title: "比较两次观察",
    question: "怎样让同伴了解你从两个位置看到的差别？",
    options: ["只说我喜欢这里", "说明在哪儿看，并描述两次看到的细节"],
    correctIndex: 1,
    hint: "选择同一件物体，比较两次观察。",
  };
}
export type Station = {
  draft: WishDraft;
  quiz: ReturnType<typeof practice>;
  span: number;
  mission?: string;
  lab: "none" | "geometry" | "balance";
};

export function applyWish(
  base: CoursePack,
  index: number,
  input: WishDraft,
  wish: string,
) {
  return assemble([station(input, wish)], { base, index });
}

export function station(draft: WishDraft, wish: string): Station {
  return { draft, quiz: practice(wish), span: 3, lab: "none" };
}

export type Target =
  | { base: CoursePack; index: number }
  | { id: string; title: string; spatial: boolean };
function emptyWorld({
  id,
  title,
  spatial,
}: Extract<Target, { id: string }>): CoursePack {
  const meta = {
    id,
    title,
    version: "1.0.0",
    author: "本地创作者",
    license: "仅供本地试用，发布前请核对授权",
    lessons: [],
    map: { entry: "", scenes: [] },
  };
  return {
    scenes: [],
    lessons: [],
    manifest: spatial
      ? {
          ...meta,
          schemaVersion: 2,
          requires: ["lessons@1", "places@1", "surfaces@1"],
        }
      : { ...meta, schemaVersion: 1, requires: ["lessons@1", "places@1"] },
  };
}
export function assemble(stations: Station[], target: Target) {
  const extending = "base" in target;
  const d = extending ? structuredClone(target.base) : emptyWorld(target);
  let from = extending ? target.index : undefined;
  for (const item of stations) {
    append(d, from, item, extending ? null : (d.lessons.at(-1)?.id ?? null));
    from = d.scenes.length - 1;
  }
  const issue = validateDraft(tidy(d));
  if (issue) throw Error(issue);
  return d;
}

function append(
  d: CoursePack,
  index: number | undefined,
  { draft, quiz, span, lab, mission }: Station,
  prerequisite: string | null,
) {
  const plan = readWishDraft(JSON.stringify(draft));
  const observation = plan.invitation + " " + plan.investigate;
  const map = d.manifest.map!,
    from = index === undefined ? undefined : map.scenes[index]!;
  const spatial = d.manifest.schemaVersion === 2;
  if (
    d.lessons.length >= 32 ||
    d.scenes.length >= (spatial ? 4 : 16) ||
    (from && from.exits.length >= 16)
  )
    throw Error("地图或课程已满，请先腾出一个位置。");
  const id = unique("wish", d.scenes),
    lesson = unique("observe", d.lessons);
  const offset = -Math.floor(span / 2);
  const bridge = plan.layout === "bridge";
  const colors = {
    forest: ["#a4cc81", "#b8e4ef", "#24644d"],
    pond: ["#96cbb5", "#b3e7f4", "#236675"],
    sunset: ["#ccbb77", "#ffd2ae", "#85472d"],
  } as const;
  const [color, day, accent] = colors[plan.theme];
  const space: PackSpace = {
    entry: "gate",
    structures: [
      {
        kind: "stairs",
        id: "steps",
        x: -7,
        z: offset,
        width: span,
        rise: 3,
        rotation: 1,
      },
      {
        kind: "platform",
        id: "deck",
        x: -4,
        z: offset,
        width: bridge ? 9 : 6,
        depth: bridge ? span : span + 3,
        top: 3,
      },
      { kind: "pillar", id: "west", x: -4, z: 0, top: 2 },
      { kind: "pillar", id: "east", x: bridge ? 4 : 1, z: 0, top: 2 },
      ...(bridge
        ? [
            {
              kind: "stairs" as const,
              id: "east-stairs",
              x: 7,
              z: offset,
              width: span,
              rise: 3,
              rotation: 3 as const,
            },
          ]
        : []),
    ],
    anchors: [
      { id: "gate", x: 0, z: 8, label: "探索入口", surface: "ground" },
      {
        id: "below",
        x: 0,
        z: 0,
        label: bridge ? "桥下" : "平台下方",
        surface: "ground",
      },
      { id: "above", x: 0, z: 0, label: plan.name, surface: "deck", lesson },
    ],
  };
  const s: Scene = {
    id,
    name: plan.name,
    tagline: plan.title.slice(0, 40),
    eyebrow: "一起去发现",
    accent,
    ground: { color, size: spatial ? 30 : 40, shape: "square" },
    sky: { day, night: "#172943", stars: plan.theme === "sunset" ? 1400 : 350 },
    ambience: { volume: 0.5 },
    props: spatial
      ? []
      : [
          { kind: "tree", scale: 1, x: -10, z: -6 },
          { kind: "flower", scale: 1, x: 5, z: 3 },
          { kind: "bench", scale: 1, x: -6, z: 6 },
          {
            kind:
              plan.theme === "pond"
                ? "pond"
                : plan.theme === "sunset"
                  ? "lamp"
                  : "tree",
            scale: 1,
            x: 7,
            z: -6,
          },
        ],
    ...(spatial ? { space } : {}),
  };
  d.scenes.push(s);
  d.manifest.lessons.push(lesson);
  const experiments: LessonStep[] =
    lab === "geometry"
      ? [
          {
            id: "shapes",
            kind: "geometry-lab",
            title: "转一转，找底面",
            text: "转动四种立体，找出底面是圆的两种形状，比较它们的顶端。",
            geometry: { mode: "observe" },
          },
        ]
      : lab === "balance"
        ? [
            {
              id: "balance",
              kind: "balance-lab",
              title: "让跷跷板平衡",
              text: "试着改变右边的重量和离支点的距离，让横杆保持水平。",
              balance: { mass: 3, arm: 2 },
            },
          ]
        : [];
  d.lessons.push({
    id: lesson,
    title: plan.title,
    description: mission ?? observation,
    trigger: "anywhere",
    minutes: 4,
    prerequisite,
    steps: [
      { id: "look", kind: "reading", title: "先观察", text: observation },
      ...(mission
        ? [
            {
              id: "mission",
              kind: "reading" as const,
              title: "动手试一试",
              text: mission,
            },
          ]
        : []),
      ...experiments,
      {
        id: "choose",
        kind: "choice",
        title: quiz.title,
        text: quiz.question,
        options: quiz.options,
        correctIndex: quiz.correctIndex,
      },
    ],
  });
  (d.manifest.hints ??= []).push({ lesson, fallback: quiz.hint });
  if (from) from.exits.push(id);
  else map.entry = id;
  map.scenes.push({
    id,
    lessons: [lesson],
    exits: from ? [from.id, "island"] : ["island"],
  });
}
