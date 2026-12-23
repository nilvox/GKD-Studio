# GKD Studio 依赖关系与分层解耦（2026-12-23）

## 分层

- L0 基础/工具：`src/lib/` 中的纯函数和基础设施（`selectorAst`、`gkdRuleValidation`、`gkdGlobalScope`、`composePanelText`、`blobBytes`、网络/存储/剪贴板/更新封装）。
- L1 类型与能力数据：`src/types/*`、`src/data/*`，不反向引用组件。
- L2 规则领域服务：`src/lib/ruleComposer.ts`、`conditionEditor.ts`、`flowDraft.ts`、`subscriptionLibrary.ts`、`deviceApi.ts`、`aiModel.ts` 等；只依赖 L0/L1。
- L3 组件与工作区：`src/components/*`；只收集交互状态并调用 L2，不把官方选择器解析/规则字段校验规则复制到 UI。
- L4 宿主入口：`src/main.tsx`、`src/App.tsx`、`src/components/AndroidLiteApp.tsx`；负责挂载、路由、错误边界和 Android 桥回调。

## 本次解耦

- 新增 `src/lib/selectorAst.ts`：完整选择器 AST 解析/序列化，与官方校验器隔离；
- 新增 `src/lib/gkdGlobalScope.ts`：全局规则 apps JSON5 解析与归一化，`GlobalScopeFields.tsx` 不再直接依赖 JSON5 解析细节；
- 新增 `src/lib/composePanelText.ts`：复制组装面板的 URL/ID/数字/行文本纯解析；
- 新增 `src/lib/blobBytes.ts`：Chromium 74 可用的 Blob/File 读取适配；
- 新增 `PositionEditor.tsx`、`GlobalScopeFields.tsx`、`FullSelectorEditor.tsx`，把新增 UI 从 `CopyRulePanel` 主容器拆出；
- 细分层方向保持单向：`components -> lib/types/data`，未新增 `lib -> components` 或跨层反向引用。
- 校验结果：`node scripts/check-architecture.mjs` 通过（154 个生产模块/628 条依赖、无架构违规、无循环依赖）；生产源码 154 个模块。

## 依赖约束

1. `types/` 禁止导入 `components/`、`lib/` 业务实现；
2. `lib/` 禁止导入 `components/`；纯数据解析不放在组件内；
3. `components/` 不实现官方选择器解析/规则字段校验，只调用领域服务；
4. 新增领域逻辑先落 `lib/` 并加纯函数测试，再接入组件；
5. 事件处理不能绕过统一校验/候选验证入口。

## 边界修复补充

- `useSheetResize` 已从 `src/lib` 迁至 `src/components/hooks/useSheetResize.ts`，8 个抽屉组件同步更新导入；
- `parseActivityIdsSetting` 已提取到纯模块 `src/lib/activityIds.ts`，选择器序列化、动作计划和策略不再经过 `customScenario`；
- `AiRuleCandidate` 与 `AiMode` 已移入 `src/types/aiRuleCandidate.ts`、`src/types/aiMode.ts`，旧 `aiModel` 路径保留兼容导出；
- `rulePrimarySelectorsForCheck` 已提取到 `src/lib/rulePrimarySelectors.ts`，快照检查不再经过 `aiUiShared`；
- `check-architecture.mjs` 新增 `lib` 层 React/ReactDOM 导入检查，以及领域边界禁止依赖清单，覆盖本次已拆出的边界。
