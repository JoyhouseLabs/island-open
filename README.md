# 心灵家园 · Island（开源客户端）

一个以 React、R3F 和 Three.js 为基础的个人岛屿世界客户端：三维主岛与各处小天地、植被生成、动物居民、种植与摆放、昼夜四季与声景、本地草稿。

本仓库包含**客户端、共享规则和居民链上合约原型**。账号、云存档、内容平台、管理台与云端服务由官方后端提供，不在此仓库中。

| 目录 | 职责 |
|---|---|
| `apps/web` | React 界面、R3F 场景、音频、本地草稿与同步客户端 |
| `packages/contracts` | 客户端与服务端共用的接口协议和 Zod 运行时校验 |
| `packages/world-core` | 确定性生成、地形采样、摆放规则、成长与行走，不依赖 WebGL |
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
