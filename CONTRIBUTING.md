参与贡献
========

感谢你愿意让这座岛变得更好。

从零开始可先构建共享包，运行 `pnpm island world`，逐站核对任务、练习与回程后导出。第一次改已有地图可以在构建共享包后运行 `pnpm island edit examples/geometry-kingdom`。打开「许愿生成」用模板试做木桥，检查题目和路线，试玩、采纳并导出。作为子模块时在外层根目录运行并在示例路径前加 `open/`。增加受审查的互动能力见[活动 SDK 与杠杆示例](packages/pack-tools/ACTIVITY-SDK.md)。

只想用已有活动编写新课，可以从[本机制作课程包](packages/pack-tools/README.md)开始。小猫模板适合单课，[林间观察站](examples/forest-study/)展示了两处场景如何连接。要做多层地图，可复制[木桥上的几何课](examples/bridge-lab/)，按[楼梯与平台指南](packages/pack-tools/README.md#用楼梯把两层课连起来)编辑 JSON、校验通路和试玩。跨场景多层地图参考[几何王国](examples/geometry-kingdom/)。单课包、格式 1 和格式 2 地图包可交给支持对应能力的站点管理员审核。多层地图要求站点和客户端支持 `surfaces@1`。包内含答案，分发前请核对授权。增加全新的互动类型仍按下文的代码贡献流程进行。

这个仓库是什么
--------------

这里是**客户端与共享规则**：

| 目录 | 放什么 |
|---|---|
| `apps/web` | React 界面、R3F 三维场景、音频、本地草稿与同步客户端 |
| `packages/contracts` | 接口协议与运行时校验（Zod）：课程、物种、场景、玩法请求的形状都在这里声明 |
| `packages/world-core` | 世界规则：确定性生成、摆放、行走、生态、跟随、精灵球；都是纯函数并有测试 |
| `scripts/prepare-assets.mjs` | 生成声音素材与清单 |

服务端、管理台、数据库迁移和设计文档在另一个公开仓库 [`island`](https://github.com/JoyhouseLabs/island)，那边有自己的[贡献指南](https://github.com/JoyhouseLabs/island/blob/main/CONTRIBUTING.md)。两条边界：

- 这个仓库**不得引用**那边的代码、配置或密钥。
- 权限、权益和摆放结果都以服务端为准。客户端用这里的规则预检，服务端用同样的规则再校验一次。

开始之前
--------

- 较大的改动请先开议题讨论方向，避免白费工夫。加动物、加场景这类内容贡献，也建议先说一声。
- 安全问题请不要公开提交议题，通过仓库 Security 页面的 **Report a vulnerability** 私下报告，见 [SECURITY](SECURITY.md)。
- 合并任何外部代码、文档或素材之前，需要签署[个人贡献者许可协议（CLA）](CLA.md)：在你的第一个拉取请求中按 CLA 末尾的说明留言即可。它与 `island` 仓库的 CLA 是同一份协议。

跑起来与检查
------------

单独克隆这个仓库就能跑，不需要数据库：

```bash
pnpm install
pnpm assets:prepare
pnpm dev            # http://localhost:5178/island
```

没有后端时以游客身份运行，登录、云存档和在线功能不可用。要联调服务端，按 `island` 仓库的指南在那边的根目录安装和运行；**不要在作为子模块的 `open/` 里再执行 `pnpm install`。

提交前通过：

```bash
pnpm typecheck
pnpm test
pnpm build
```

- 测试写在被测代码旁边（`*.test.ts`）。`pnpm test` 自动运行源码目录下的全部测试，新加的目录不用登记。
- 持续集成在每次推送和每个拉取请求上跑同一套检查。
- 作为 `island` 的子模块改动时，先在这里提交并推送，再回那边提交子模块指针；两边各开一个拉取请求，互相链接。

可以怎么贡献
------------

### 加一种动物

一种内置动物登记在几张编译期强制的表里，漏一张编译不过：

1. **物种表**：`packages/contracts/src/species.ts` 的 `SPECIES` 加编号，`speciesProfiles` 加一条：中文名、人设、走近时的台词、叫声素材编号、行为参数、生态选项。**生态的两项要写明**（`naturalBirth`、`encounters`）：作为固定伙伴加进来的写 `false`，否则会改变老玩家已经出生的生态朋友。
2. **造型**：`apps/web/src/animals/meshes/<物种>.tsx` 一个组件，共用的嘴、腿、姿势表和「减少动态效果」的判断在 `meshes/shared.tsx`；再到 `apps/web/src/animals/AnimalMesh.tsx` 的 `meshes` 表加一行。
3. **叫声**：`scripts/prepare-assets.mjs` 的 `voiceRecipes` 加一条，运行 `pnpm assets:prepare`，把重新生成的 `apps/web/public/assets/manifest.json` 和 `voice-<物种>.wav` 一起提交。
4. **住处**：要住在岛上的，在 `packages/world-core/src/residents.ts` 加一行：物种、名字、住处、偏好、能否被精灵球收服（`catchId`）、一句「在哪里找它」（`hint`）。写死名单的两份测试要同步：`packages/world-core/src/ecology.test.ts`、`birds.test.ts`。
5. **署名**：`apps/web/public/assets/CREDITS.md`。

按需再加：参加全岛讨论（`packages/contracts/src/society.ts` 的名单，以及服务端为每位成员写的讨论台词）、知识卡片（`packages/contracts/src/cards.ts`）、成长解锁（`packages/world-core/src/growth.ts`）。

新增内置动物要整体发布：物种表在编译时就固定在客户端、服务端和管理台三处。只想在某个家园里放一只模型动物，用管理台的「动物」页面上传模型，不用改代码。

动物的动作、跟随、收服、飞行都是通用逻辑，按数据走：会不会飞看它是不是野鸟，打招呼会不会让玩家步子变快看 `behavior.greeting`。不要在代码里按物种编号写特判。

### 加一种物体（能碰、能站、能穿过）

- 新的物体类型必须登记 `packages/world-core/src/surfaces.ts` 对应的注册表（实体 `entitySurfaces`、场所道具 `placePropSurfaces`、家具 `furnitureSurfaces`、蓝图 `playSurfaces`，都是 `Record` 类型，漏写编译报错）。
- 场景里的静态物一律写进 `packages/world-core/src/statics.ts` 的 `sceneStatics`，渲染与碰撞共用这份数据；不要再把坐标手工抄到碰撞表或渲染组件里。
- 相邻或叠放的几何体**不得共面**：贴合处留约 0.02 的偏移，否则相机移动时会闪烁。
- 发布场所里的道具种类在 `packages/contracts/src/content.ts`，渲染在 `apps/web/src/places/PlaceVisual.tsx`。

### 加一个场景或房间

前半段是编译期强制的，漏一步编译不过；后半段靠约定，逐项对照：

1. `packages/contracts/src/scenes.ts`：`subSceneIds` 加编号，`roomNames` 加名字。路由、服务端、在线状态会自动跟上。
2. `packages/world-core/src/scenes.ts` 的 `subScenes`：生成器与摆放规则；`walk.ts`：可行走范围、出生点、门。
3. `packages/world-core/src/collectibles.ts` 的 `zones`：这个房间的采集区（没有采集物也要写一行，种类留空）；有静态物的话 `statics.ts` 的 `sceneStatics` 加一行。
4. `apps/web/src/sceneConfig.ts`：界面的名称与提示；`apps/web/src/scenes/<场景>Scene.tsx`：场景组件，并在 `scenes/index.tsx` 登记。
5. `packages/world-core/src/index.ts` 的 `landmarks`：主岛上的地标，`labelled` 写明名字要不要浮在岛上。
6. 只在这个场景里有的行为，目前写在 `apps/web/src/SceneExperience.tsx` 按场景名的分支里；加新分支时尽量把逻辑放进场景自己的文件。
7. 这个场景能做的事要登记到底栏：在场景代码里调用 `useSceneActivities([...])`（`apps/web/src/navigation/store.ts`），每项写名称、图标和做什么；开关型的写 `on`，暂时做不了的写 `disabled` 和原因。底栏先画这些，再接地图、背包、更多；建造和伙伴只在主岛留在底栏，别的场景由「更多」收着，不用单独登记。不要再给场景另画一条活动栏。房间的登记在 `apps/web/src/SceneExperience.tsx`，外围探索在 `apps/web/src/wilderness/Wilderness.tsx`；加完跑 `e2e/scene-menu.spec.ts`。

### 加一种点击或其他互动

- 场景里的点击处理一律这样开头：`if (isDrag(e)) return;`（`apps/web/src/interaction/tap.ts`）。转动相机的拖动也会以一次点击结束，不判断就会误触。
- 「有面板开着吗」目前由各处自己判断，清单不同：`HomeSession`、`Wilderness`、`TalkPrompt`、`AnimalDetails`、`Player`、`StarlightPlay`、`GameNavigation`。新加一个会挡住场景或抢键盘的面板时，逐个检查这些地方要不要算上它。这些清单尚未统一，是已知待办。
- 提示玩家发生了什么：成长任务的浮层 `GrowthToasts` 由两个会话外壳各挂一次，任何页面都能发（`emitGrowth`）；精灵球的提示 `notifyBirds` 只在主岛显示；房间里的普通提示用 `room.notify`。
- 由服务端裁决的玩法（精灵球、星光秘境）各有一套：协议里的请求格式、`world-core` 里的纯规则（可注入随机数）、服务端接口、客户端的钩子。照现有两套的样子做，先读 `island` 仓库的贡献指南里「加一种玩法」一节。

### 改协议或世界规则

- 协议在 `packages/contracts`，规则在 `packages/world-core`，都是纯函数并有测试。补测试，说明兼容性影响：官方服务端使用同一份协议，旧存档要能原样读出来。
- 存档和记录只升不降：读取时认旧版本，下一次写入才落盘成新版本。
- 添加新字段只能是可选的。客户端严格解析服务端的快照，不认识的字段会让解析失败。

写代码的约定
------------

- 界面文字使用简体中文，面向孩子与家长，保持温和、清晰。
- 新增素材时注明来源与许可，并更新 [CREDITS](apps/web/public/assets/CREDITS.md)。不要提交来源不明或不允许再分发的素材。
- 欢迎原创角色。基于第三方作品（动画、游戏等）的角色和名称，先在议题里说明，由维护者决定是否采用。
- 文档里没有实际验证过的内容不要写成已验收。

许可
----

你的修改按所在目录的许可发布：`apps/web` 等默认部分为 AGPL-3.0，`packages/contracts` 与 `packages/world-core` 为 Apache-2.0，详见 [LICENSING](LICENSING.md)。
