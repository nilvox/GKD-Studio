# GKD 规则工作室 0.2.9 分层架构

本文记录基于提交 `151111e` 的源码依赖梳理与分层解耦结果。目标不是按文件类型堆目录，而是让依赖方向稳定、领域逻辑可单测、UI 不再承担领域算法。

## 分层

依赖只允许由上层指向下层：

```text
src/main.tsx ─┐
src/App.tsx ──┴─> src/components ──> src/lib ──> src/data ──> src/types
```

| 层 | 目录 | 责任 | 允许依赖 |
| --- | --- | --- | --- |
| L0 契约 | `src/types` | 数据形状、领域枚举、纯类型 | 仅 `types` 内部 |
| L1 静态数据 | `src/data` | GKD 能力清单、场景预设、默认值 | `types`、`data` |
| L2 领域与应用 | `src/lib` | 规则生成/校验、滑动计算、AI 协议、存储与设备适配 | `types`、`data`、`lib` |
| L3 展示 | `src/components` | React 页面、面板、交互状态 | `types`、`data`、`lib`、`components` |
| L4 组合根 | `src/App.tsx`、`src/main.tsx` | 启动、全局样式、挂载主壳 | 所有层 |

`src/lib` 中的 `aiUiShared.ts` 是从展示层上移的纯逻辑；`components/AndroidAiShared.ts` 只保留兼容性转发。`useSheetResize` 已迁至 `src/components/hooks/useSheetResize.ts`，`src/lib/sheetResize.ts` 保留纯函数高度计算。

## 本次解耦的结构变化

### 1. 打破 `aiModel <-> authoringFeedback` 循环

原先 `AiFeedbackResult` 定义在 `lib/aiModel.ts`，而 `lib/authoringFeedback.ts` 又需要它，导致两个领域模块互相依赖。

现在：

- `types/aiFeedback.ts` 持有 `AiFeedbackResult`
- `lib/authoringFeedback.ts` 直接依赖契约层
- `lib/aiModel.ts` 只保留 `export type { AiFeedbackResult }` 兼容转发

### 2. 消除 `types -> data` 反向依赖

`types/ruleComposer.ts` 引用 `data/composeCapabilities.ts` 的 `GkdActionName`、`SelectorTextForm`，使契约层依赖了能力清单。

现在两个类型迁移到 `types/composeCapabilities.ts`；`data/composeCapabilities.ts` 只负责静态能力表和兼容再导出。

### 3. 消除 `data -> lib` 反向依赖

场景预设 `data/ruleSettings.ts` 需要默认滑动草稿，原来直接调用 `lib/swipeExpression.ts`。现在将纯工厂 `buildPresetSwipeDraft` 放到 `data/swipePresetDraft.ts`，`lib/swipeExpression.ts` 仅做兼容再导出。

### 4. 把纯逻辑从 Android 主壳中取出

`components/AndroidLiteApp.tsx` 本阶段从 8159 行降到 7305 行；0.3.1 继续拆分为 1432 行，新增独立模块：

- `lib/androidLite/candidates.ts`：候选构建、滑动参数比较、场景切换后的候选重算
- `lib/androidLite/swipe.ts`：`GkdSwipeArg -> ComposeSwipeInput` 反解
- `lib/androidLite/storage.ts`：内联测试状态、快照工作区记忆读写
- `lib/androidLite/snapshot.ts`：快照标签、控制键、AI 上下文匹配等呈现无关辅助
- `lib/androidLite/snapshotImage.ts`：缩略图与多模态高亮图渲染
- `lib/androidLite/logs.ts`：AI 日志脱敏格式化
- `components/android/AndroidLogPage.tsx`：日志页
- `components/android/AndroidTestPage.tsx`：当前测试页
- `components/android/RuntimeSummary.tsx`：规则运行摘要
- `components/android/UsageGuideSheet.tsx`：使用说明浮层

这样主壳只负责状态编排和组合；候选/滑动/存储/快照逻辑可以在 Node 环境中直接测试，面板组件也不需要反向依赖主壳。

## 自动化护栏

`scripts/check-architecture.mjs` 扫描所有生产模块的静态 import，执行两件事：

1. 检查分层方向，遇到 `types -> data`、`lib -> components` 等依赖立即失败
2. 用 Tarjan 强连通分量检查生产模块间的循环依赖

执行：

```bash
pnpm run check:architecture
```

该检查已经加入 `verify-adaptation.sh`，与 TypeScript、Vitest 一起运行。

## 基线指标

| 项目 | 重构前 | 重构后 |
| --- | --- | --- |
| 生产模块 | 110 | 154 |
| 源码文件（含测试） | 176 | 230 |
| `AndroidLiteApp.tsx` | 8159 行 | 1432 行 |
| 静态内部依赖 | 约 386 条（旧脚本统计） | 628 条（含新增模块） |
| 循环依赖 | 1 组（`aiModel` / `authoringFeedback`） | 0 |
| 分层违规 | 2 处（`types -> data`、`data -> lib`） | 0 |

## 后续拆分建议

- 0.3.1 已将 `CandidateSummary`、`AndroidFlowEditor`、`AndroidPromptPanel`、`AndroidScenePanel` 拆出主壳。
- `lib/aiModel.ts` 仍同时包含 profile 存储、请求和解析，可继续拆为 `aiClient`、`aiProfileStore`、`aiParser`。
- `lib` 目前混合了领域算法与基础设施（设备、浏览器、存储），后续可在不改导入路径的前提下引入 `domain` / `application` / `infrastructure` 子目录
