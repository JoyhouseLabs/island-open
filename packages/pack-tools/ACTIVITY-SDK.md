# 为 Island 添加一种受审核的学习活动

适用于当前工作区的构建期 SDK。先看[松果跷跷板](../../examples/balance-lab/)。复用这个实验只需要在清单的 `requires` 加 `balance-lab@1`，再把下面的步骤放进课程。左边的重量和离支点距离均为 1 到 6 的整数，右边由孩子调节。

```json
{"id":"weigh","kind":"balance-lab","title":"平衡的秘密","text":"试着让横杆保持水平。","balance":{"mass":3,"arm":2}}
```

## 贡献新能力

1. **协议**　在 [activity-sdk.ts](../contracts/src/activity-sdk.ts) 用 `defineActivity` 定义稳定的 kind、正整数版本、标签、任务、作答结构和合法初值。外部工作区可从 `@island/contracts/activity-sdk` 导入。只接受声明式任务。用 `registerActivities` 在编译期组装，重复编号必须失败。
2. **课程和文件**　在 [learning.ts](../contracts/src/learning.ts) 增加严格的步骤、作答结构和种类枚举。若有私有正解，必须像选择题一样从 learnerView 剔除。在 [packs.ts](../contracts/src/packs.ts) 的两版能力表登记，调整上限。打包器、编辑器和站点对比实际用到的能力，漏报或多报均拦截。
3. **交互**　实现 [Activity](../../apps/web/src/learning/activities.tsx) 的起始作答、工作区、合法恢复与成果展示。参照 [BalanceLab](../../apps/web/src/learning/BalanceLab.tsx)，把组件登记到 activities 和 activityOf。预览只在浏览器里操作。
4. **编辑和判题**　在站点仓库另行提供对应 StepEditor 和 ActivityJudge，双方只共享协议。判分必须基于服务端保存的题目重新计算。平衡实验的提交只包含 type、mass 和 arm。伪造 correct 字段、越界数字和错误的力矩均不能完成。先部署能读取新旧记录的版本，再开放新内容。
5. **验证**　补齐每种活动的测试样本。运行 `pnpm typecheck`、`pnpm test`、`pnpm island validate examples/balance-lab`。作为子模块时在外层根目录执行，并将示例路径改为 `open/examples/balance-lab`。核对未启用、启用、新版和停用后历史记录四种情况。最后由维护者审核构建。

SDK 只处理受信任源码。内容包不能提供 JavaScript、远程地址、任意组件、SQL、账户权限或奖励脚本。更改不兼容协议时要保留旧读取逻辑并提供明确的版本转换路径。目前每个活动编号只登记一个协议版本。
