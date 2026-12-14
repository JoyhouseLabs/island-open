# 心灵家园 · Island（开源客户端）

一个以 React、R3F 和 Three.js 为基础的个人岛屿世界客户端：三维主岛与各处小天地、植被生成、动物居民、种植与摆放、昼夜四季与声景、本地草稿。

本仓库包含**客户端、共享规则和居民链上合约原型**。账号、云存档、内容平台、管理台与云端服务由所连接站点的后端提供，不在此仓库中。

| 目录 | 职责 |
|---|---|
| `apps/web` | React 界面、R3F 场景、音频、本地草稿与同步客户端 |
| `packages/contracts` | 客户端与服务端共用的接口协议和 Zod 运行时校验 |
| `packages/world-core` | 确定性生成、地形采样、摆放规则、成长与行走，不依赖 WebGL |
| `packages/pack-tools` | [本机制作课程包](packages/pack-tools/README.md)，支持从零新建三站学习世界（`pnpm island world`）、可视化地图编辑、可选本机 AI 许愿、校验、试玩、打包和检查，见[活动 SDK](packages/pack-tools/ACTIVITY-SDK.md)，含[多层空间示例](examples/bridge-lab/)。支持扩展管理的站点可发布单课包、[平地地图包](examples/forest-study/)和[多层地图包](examples/geometry-kingdom/)，在学习中心添加与恢复 |
| `packages/island-runner` | 本地 DeepSeek Harness 协同讨论实验，独立 Node 24 运行时；[安装说明](packages/island-runner/README.md) |
| `chain` | ERC-721 居民 NFT、ERC-6551 账户、技能授权与本地 EVM 测试；未接入生产 |
| `scripts/prepare-assets.mjs` | 下载狐狸 GLB、生成原创环境声与资源清单 |

`contracts` 与 `world-core` 是公开协议和规则：客户端用它们预检，服务端会用同样的规则再次校验。任何权限、权益和摆放结果都以服务端为准。

## 本地运行

需要 Node.js 22.12+ 与 pnpm 10。

```bash
pnpm install
pnpm assets:prepare
pnpm dev
```

打开 **http://localhost:5178/island**。开发服务器把 `/api` 代理到 `127.0.0.1:3001`；没有后端时以游客身份运行，修改保存在浏览器 IndexedDB 草稿中，登录、云存档、参观与在线功能不可用。

植被预览：`http://localhost:5178/vegetation.html`。

## 验证

```bash
pnpm typecheck
pnpm test
pnpm build
```

推送到 `main` 或打开拉取请求时，GitHub Actions 会跑同样的三项检查。

## 居民 NFT / ERC-6551

合约原型、主网/测试网部署准备和未签名测试网铸造工具见 [chain/README.md](chain/README.md)。两份基础合约已部署 BSC 主网并通过 Sourcify 源码验证，地址见 [部署清单](chain/deployments/56.json)。尚未铸造居民 NFT、未接入钱包或游戏控制；独立于前端 pnpm 构建。OpenZeppelin 依赖原样附带并保留 MIT 许可，其余 chain 代码沿用本仓库 AGPL-3.0-only。

## 内容与扩展

主岛「工坊」支持组合方块、球体和圆柱，调整部件、撤销和恢复本机草稿。可从桌子、椅子、灯模板开始；支持按部件碰撞、跳上顶面、设置一个座面和一个光源，以及夜晚预览。球体和圆柱使用保守包围盒碰撞，做桌面推荐方块。

接入支持造物协议的后端后，可按账号保存设计的不可变版本并重复摆进家园。设计和场景实例分别编号，旧摆件保持原来的版本。每件最多 24 个部件、6 × 6 × 6 空间，每岛最多 16 件造物，其中发光造物最多四件。新交互写入需要 `creationInteractionsV1` 能力声明；权限和所有权仍由后端校验。

这部分为开发功能，不代表官方生产站已经发布。外部模型导入、公开分享、上传审核与售卖尚未实现；造物只保存有界数据，不加载用户提供的 JS/React 代码。

### 搭房子

开启建造的主岛可从「建造 → 搭房子」进入宅地，林间书屋可从「建造 → 自由布置 → 建造」进入。在「搭法」里可以逐块搭、批量搭墙或铺地。后端提供 `blockFormsV1` 时，还可以选半砖或楼梯，用石、木、玻璃做入口。点半砖顶面叠放同材质半砖会合成整块。楼梯可旋转，从低侧走上去即可登上一格高的平台。

后端提供 `buildingDoorsV1` 时，可以在「搭法」里选「木门」。在地面或整块地板上留出上下两格，摆好后退出建造，点门扇即可开关。门的朝向、开闭状态随家园保存，拆除和撤销都按整扇门操作。

主岛的「拆除」和书屋的「铲子」都支持直接点拆。选好铲子，单击或轻触方块即可拆除，点装置会将它收起。可连续拆除，点「撤销」逐步恢复。

### 精灵球与随行伙伴

主岛上每位有名字的常住居民都能用精灵球收服：团团、高高、水伊布、方方、皮卡丘、仙子伊布、叶子伊布，以及山顶的闪电鸟和风眠草地的格斗闪电鸟（风哨要先解锁）。走到它身边投球，是否收服由服务端决定：普通居民单球 60%，连续两球没中后第三球必中，逃脱后歇 5 秒；格斗闪电鸟 40%；闪电鸟 10%（雷雨 33%），保底和休息都更长。新记录有 3 个球，每个北京日 +1，最多存 5 个，不能用星星或 Credit 购买。

收服的伙伴一直跟着玩家走：前两只一左一右，第三、四只靠后一排，第五只走在最后；同时最多带 5 位，满了再投不扣球。伙伴档案里可以「放生」：它回到原来的家，球不退回，以后可以再收服。「回家 / 跟上」只是让伙伴在原地等，仍算在 5 位里。访客经岛主的转发看到同一群伙伴，不能投球或放生。

规则都在共享包里，客户端用它预检，服务端用同样的规则再算一次：`packages/contracts/src/birds.ts` 放数值（`BIRD_RULES`）、记录和动作的协议；`packages/world-core/src/birds.ts` 放投球、领球和放生的规则，`companions.ts` 放跟随的位置和走停，`residents.ts` 的居民表决定谁可以被收服（每位的 `catchId`）。记录形状是 version 2，只有两只鸟的 version 1 旧记录在读取时原地升级，不退回。接口是 `GET/POST /api/birds/:worldId[/actions]`，由服务端开关控制（`GET /api/capabilities` 的 `features.birds`），未开启时页面不显示精灵球。

### 学习小题与动物社会

已登录的岛主摸摸动物时大约每五次里有一次会收到一道学习小题，也可以从伙伴档案点「学一学」主动要题。题卡答完后点「继续学习」，同一只伙伴立刻出下一题（主动要的题不受 90 秒冷却）；「先去玩」收起题卡。题目、判题和成长记录都在服务端，客户端只收发 `packages/contracts/src/study.ts` 里的协议。

岛上的动物居民按服务端的时间线聚到一处讨论话题，头顶气泡和右侧讨论流逐句显示，岛主可以暂停或继续；孩子经「和某某说说」进入私人对话。讨论内容由服务端生成并保存，客户端（`apps/web/src/society`）只负责显示。

## 许可证

| 部分 | 许可 |
|---|---|
| 客户端 `apps/web` 及仓库默认部分 | [AGPL-3.0-only](LICENSE) |
| `packages/contracts`、`packages/world-core` | [Apache-2.0](packages/contracts/LICENSE) |
| 素材 | 见 [素材许可](apps/web/public/assets/LICENSE.md) 与 [CREDITS](apps/web/public/assets/CREDITS.md) |
| 名称与标识 | 不随代码授权，见 [商标说明](TRADEMARKS.md) |

完整说明见 [LICENSING](LICENSING.md)。参与贡献前请阅读 [CONTRIBUTING](CONTRIBUTING.md) 并签署 [CLA](CLA.md)。

## 官方 Web 与登录

官方入口为 https://island.joyhouse.chat ，授权网关为 https://auth.joyhouse.chat 。生产后端启用统一授权后，界面提供「微信扫码登录」与「微信内授权登录」，完成授权后返回应用。客户端只接收 Island 会话，中央授权码交换和账号身份映射均由服务器处理。

服务端也可以开启**邮箱注册与登录**，不依赖微信：开启后登录窗口和学习中心的登录门显示邮箱表单。配置了发信服务时，另有邮箱确认和「忘记密码」；没有配置时照常注册登录，只是不能找回密码。界面以 `GET /api/auth/config` 返回的 `email` 与 `emailReset` 为准，服务端没有开启时界面不变。
