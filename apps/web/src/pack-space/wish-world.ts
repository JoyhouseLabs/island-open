import { readWishDraft, type WishDraft } from "@island/contracts";
import {
  station,
  templateWish,
  type Station,
  type WishService,
} from "./wish-map";

export const worldExamples = [
  "给八岁的孩子设计一个学习分数的海盗岛。",
  "让孩子做几何建筑师，在岛上寻找立体的秘密。",
  "来一次林间考察，练习观察、比较和解释。",
];
export const labs = {
  none: "不加实验",
  geometry: "立体几何",
  balance: "杠杆平衡",
};
type LessonCard = [
  scene: string,
  title: string,
  mission: string,
  invitation: string,
  investigate: string,
  question: string,
  choices: [string, string],
  answer: 0 | 1,
  hint: string,
];
const fractions: LessonCard[] = [
  [
    "启航码头",
    "什么是一半",
    "把长方形纸的两条对边对齐后压出折痕，展开看看两部分。再试一次，这次故意不对齐。",
    "小船长要和伙伴平分一张航海图。把一张长方形纸对折，再展开。",
    "两块大小一样吗？如果折痕偏到一边呢？",
    "把一张海图分成两块，怎样才能说每块都是原图的 1/2？",
    ["只要有两块", "两块面积相等"],
    1,
    "分母是 2，别忘了要平均分。",
  ],
  [
    "补给小站",
    "认识四分之一",
    "画一张长方形面包图，把它平均分成四份，给其中一份涂上颜色。",
    "伙伴们在这里分面包。画一个长方形，把它平均分成四份。",
    "涂出一份，还剩下几份没有涂？",
    "一块面包平均分成四份，拿走一份，拿走的是整块的多少？",
    ["1/4", "1/3"],
    0,
    "分母看整块共分成几等份，分子看拿了几份。",
  ],
  [
    "藏宝望台",
    "换一种写法",
    "在第二站的面包图上再涂一份。把图对折成两半，比较涂色的面积与整张图的一半。",
    "到达藏宝地！把刚才的长方形再涂一份，和第一站对折的海图比一比。",
    "同样大的纸，涂四份中的两份和涂一半有什么关系？",
    "8 枚贝壳平均分进 4 个袋子。拿走其中 2 袋，占全部贝壳的多少？",
    ["1/4", "1/2"],
    1,
    "先算出两袋共有几枚，再和 8 枚比较。",
  ],
];
const geometry: LessonCard[] = [
  [
    "形状工坊",
    "找出圆形底面",
    "观察圆锥、圆柱、三棱锥和四棱锥的底面，把底面相同的放在一组。",
    "小建筑师收到一份灯塔图纸。先转动实验里的模型，看看各自的底面。",
    "哪两种立体从底下看都是圆？",
    "哪一对立体都有圆形底面？",
    ["圆锥和圆柱", "三棱锥和四棱锥"],
    0,
    "把每个模型的底面转向自己。",
  ],
  [
    "桥边画室",
    "从底面数到顶点",
    "画一个正方形，在它的上方画一个点。把这个点和四个角分别连起来，数一数顶点。",
    "伙伴想给塔尖换个造型。试着沿着四棱锥的底面走一圈。",
    "底面的四个角之外，还有哪个顶点？",
    "四棱锥一共有几个顶点？",
    ["4 个", "5 个"],
    1,
    "别漏掉底面上方的一个顶点。",
  ],
  [
    "灯塔顶台",
    "设计灯塔",
    "在纸上画灯塔，塔身的上、下底面是一样大的圆，塔顶有一个尖。标出每一部分像什么立体。",
    "把塔身和塔顶想象成两个立体。塔身上下都是一样大的圆，塔顶有一个尖。",
    "把哪个立体放在上方能搭出这样的灯塔？",
    "哪种组合符合这张图纸？",
    ["圆柱塔身，圆锥塔顶", "圆锥塔身，圆柱塔顶"],
    0,
    "先找上下两个底面相同的立体。",
  ],
];
const nature: LessonCard[] = [
  [
    "林间起点",
    "选择观察对象",
    "找一个不移动的目标，记下它相对入口的方向和位置。",
    "为同伴做一本岛屿观察手册。先找一个不会自己走动的物体。",
    "它离你近还是远？你能描述它的边缘吗？",
    "要让伙伴找到同一件物体，哪条记录更有用？",
    ["入口左边最近的那棵树", "一个很好看的东西"],
    0,
    "想一想伙伴要从哪里出发。",
  ],
  [
    "回声小径",
    "换一个位置",
    "站在两个位置看同一棵树，比较树在视野里占的大小。",
    "选定一个目标，先在入口看它，再走近一些。",
    "它看起来有多大？你的位置有什么变化？",
    "走近一棵树时，它在视野里变大了，能说明什么？",
    ["树一下子长高了", "观察距离改变了"],
    1,
    "想想刚刚移动的是谁。",
  ],
  [
    "晚霞营地",
    "留下发现",
    "画出两次观察的位置和目标，让伙伴沿同样的路线观察一次。",
    "到了写手册的最后一页。把刚才的两次观察画下来，标出站的位置。",
    "如果伙伴按你的图走一遍，怎样比较两个人的发现？",
    "哪一种方法能让伙伴复查你的观察？",
    ["到相同位置看同一个目标", "换个目标，只凭印象猜"],
    0,
    "让两次观察的条件尽量相同。",
  ],
];
export function curriculum(wish: string) {
  if (/分数|平分|等分|几分之|分之一/.test(wish))
    return { title: "海盗岛的分数航线", cards: fractions };
  if (/立体|几何|圆柱|圆锥|棱锥/.test(wish))
    return { title: "几何建筑师的灯塔", cards: geometry };
  return { title: "林间观察手册", cards: nature };
}
export function itinerary(wish: string): Station[] {
  const { cards } = curriculum(wish);
  return cards.map(
    (
      [
        name,
        title,
        mission,
        invitation,
        investigate,
        question,
        options,
        correctIndex,
        hint,
      ],
      i,
    ) => ({
      draft: {
        name,
        title,
        invitation,
        investigate,
        layout: i === 1 ? "bridge" : "terrace",
        theme: i === 2 ? "sunset" : i === 0 ? "pond" : "forest",
      },
      mission,
      lab: cards === geometry && i === 0 ? "geometry" : "none",
      span: i === 2 ? 5 : 3,
      quiz: { title, question, options: [...options], correctIndex, hint },
    }),
  );
}
export async function rewrite(
  service: WishService,
  wish: string,
  spatial: boolean,
  item: Station,
) {
  const draft = readWishDraft(JSON.stringify(item.draft));
  // Only creative fields cross the model boundary. Ignore everything except the two story fields.
  const { invitation, investigate } = readWishDraft(
    JSON.stringify(await service.generate({ wish, spatial, draft })),
  );
  return { ...item, draft: { ...draft, invitation, investigate } };
}
export async function startWish(
  wish: string,
  spatial: boolean,
  service?: WishService,
) {
  const req = { wish, spatial };
  const draft = service
    ? readWishDraft(JSON.stringify(await service.generate(req)))
    : templateWish(req);
  if (/桥/.test(wish)) draft.layout = "bridge";
  else if (/平台|露台/.test(wish)) draft.layout = "terrace";
  if (!spatial && /池|倒影|湖/.test(wish)) draft.theme = "pond";
  if (/夕阳|傍晚|晚霞|日落/.test(wish)) draft.theme = "sunset";
  const item = station(draft, wish);
  if (/杠杆|跷跷板/.test(wish)) item.lab = "balance";
  else if (/(数学|几何|立体)实验/.test(wish)) item.lab = "geometry";
  return item;
}

// Local edits operate on the current station, never rebuild unrelated story fields.
export function revise(item: Station, command: string, spatial: boolean) {
  const text = command.trim();
  if (!text || text.length > 400) throw Error("请填写 1 至 400 字的修改要求。");
  const next = structuredClone(item);
  const plan = next.draft;
  const renamed =
    /^(?:地点|地名|名字)?(?:改名为|改名叫|改叫|取名为|改名)[「“]?([^」”]+?)[」”]?[。！]?$/.exec(
      text,
    );
  if (renamed) plan.name = renamed[1]!.trim();
  else {
    if (/不要|别改|不想|保持|取消/.test(text))
      throw Error("请直接说要改成什么。移除实验可以说「去掉实验」。");
    const theme: WishDraft["theme"] | undefined = /夕阳|傍晚|晚霞|日落/.test(
      text,
    )
      ? "sunset"
      : /森林|林间|树林/.test(text)
        ? "forest"
        : /湖绿|池塘|水边/.test(text)
          ? "pond"
          : undefined;
    if (theme) plan.theme = theme;
    const wider = /加宽|更宽|宽一点|拓宽|变宽/.test(text),
      narrower = /收窄|变窄|窄一点|缩窄/.test(text);
    if (!spatial && (wider || narrower || /桥|平台/.test(text)))
      throw Error("平地场景没有楼梯或桥面。可以修改环境、名称或实验。");
    if (spatial && /换成.*桥|改成.*桥|变成.*桥/.test(text))
      plan.layout = "bridge";
    else if (spatial && /(?:换成|改成|变成).*平台/.test(text))
      plan.layout = "terrace";
    if (wider || narrower) {
      if (wider && narrower) throw Error("请一次选择加宽或收窄。");
      if (/桥/.test(text) && plan.layout !== "bridge")
        throw Error("这里是高台。请先改成木桥。");
      next.span += wider ? 2 : -2;
      if (next.span < 3 || next.span > 7)
        throw Error("通行宽度支持 3、5、7 格。");
    }
    if (/(?:去掉|删除|移除)实验/.test(text)) next.lab = "none";
    else if (/杠杆|跷跷板|平衡实验/.test(text)) next.lab = "balance";
    else if (/几何|数学实验|立体实验/.test(text)) next.lab = "geometry";
  }
  readWishDraft(JSON.stringify(plan));
  if (JSON.stringify(item) === JSON.stringify(next))
    throw Error(
      "没有可应用的变化。试试改名、换配色或增加实验，也可以手动编辑。",
    );
  return next;
}
