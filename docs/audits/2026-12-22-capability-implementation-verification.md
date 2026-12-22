# GKD Studio 官方规则能力补齐：阶段 A-D 实施与验证审计

日期：2026-12-22
阶段：实施后的自审与交付前复核。

## 一、实施结果

### 阶段 A：规则字段与校验

- `src/types/ruleDraft.ts`：新增 `RuleControlFields`、`RuleScopeFields`、`GkdIntegerMatcher`、`GkdStringMatcher`，扩展现有 `RuleDraft` 和 `AppRuleGroup`。
- `src/lib/gkdRuleValidation.ts:141`：补充 `matchDelay`、`forcedTime`、`order`、`priorityTime`、`priorityActionMaximum`、`actionCdKey`、`actionMaximumKey` 校验；`scopeKeys` 引用当前应用规则组存在性校验；`matchDelay` 改为非负整数校验。
- `src/lib/ruleComposer.ts`：写入新增规则/组字段，规范化版本匹配器和排除快照 URL；`buildGroupFields` 处理组级控制字段。
- `src/components/CopyRulePanel.tsx:351`：新增可编辑高级控制字段面板，覆盖匹配延迟、强制查询、顺序、优先级、共享 key、版本限制、排除快照、作用域、忽略全局匹配、anyMatches 和排除界面。
- `src/types/ruleComposer.ts`：`ComposeStep` / `ComposeGroupOptions` 增加全部对应可选字段，默认值保持不写入。

### 阶段 B：节点审查与 nullAttr

- `src/lib/nodeStats.ts:13`：新增只读节点统计（总节点、可见、可点击、可交互、缺失属性、零尺寸）。
- `src/components/AndroidLiteApp.tsx` 工作区标题区域显示当前快照节点数与可点数；缺失属性节点额外显示数量。
- `src/components/NodeTreePicker.tsx:97`：增加节点统计、显示全屏/零尺寸/缺失属性节点开关、完整属性详情面板，展示官方节点字段与 `idQf/textQf`。
- `src/types/gkdSnapshot.ts`：引入 `RawSnapshotNode`，允许官方 `NullNode/nullAttr`；`NormalizedSnapshotNode` 增加可选 `missingAttr` 标记。
- `src/lib/snapshotNormalize.ts`：缺失属性节点归一化为空属性占位并保留树位置，不改变正常节点结构。

### 阶段 C：全局规则、分类与输出层级

- `src/types/subscriptionLibrary.ts`：增加完整订阅字段 `globalGroups`、`categories`、`updateUrl`、`checkUpdateUrl`、`supportUri`；新增全局规则组、分类类型；`LibrarySelection` 改为应用/全局规则组判别联合。
- `src/lib/subscriptionLibrary.ts:149`：抽取规则组结构校验，新增 `inspectLibraryGlobalGroup`、`selectLibraryGlobalGroup`；解析订阅时验证全局组和分类，同时允许跨组引用，独立交付选择时再限制悬空引用（避免拒绝合法完整订阅）。
- `src/lib/subscriptionTesting.ts:9`：全局规则组加入内存测试订阅，处理 key 冲突与 `scopeKeys`，保持只修改测试副本。
- `src/components/SubscriptionLibrary.tsx`：规则库增加“应用规则 / 全局规则组”切换，展示全局组及其规则数、匹配范围；支持测试和复制，导入按钮明确提示 GKD HTTP 追加接口不支持全局组，避免伪造导入成功。
- `src/lib/ruleComposer.ts:607` 与 `src/components/CopyRulePanel.tsx:1383`：增加 App / 规则组 / 单条规则三种输出层级；只有校验成功的草稿才能生成输出和推入测试。
- `src/lib/testSubscription.ts` 与 `src/components/AndroidLiteApp.tsx`：测试订阅导出包含全局组，同步统计纳入全局规则数量。

## 二、自审发现并修复的问题

| 问题 | 证据 | 根因 | 修法 |
|---|---|---|---|
| 输出层级可能绕过字段校验后复制 | `src/components/CopyRulePanel.tsx` 的 `outputText` / `draftForTest` | 新增输出层级后直接对 `result.draft` 序列化，未继承 `result.json5` 的字段校验结果 | `outputText` 必须基于非空 `result.json5` 生成；`draftForTest` 只在 `result.json5` 非空时可用 |
| 订阅解析拒绝合法跨组引用 | `src/lib/subscriptionLibrary.ts` 的 `parseLibrarySubscription`、`inspectLibraryRules` | 解析阶段使用了独立交付校验，把 scopeKeys / preKeys 外部引用当作整份订阅非法 | 增加 `allowExternalReferences` 参数：解析只做结构校验，选择和独立交付再检查引用 |
| 全局规则级字段未校验 | `inspectLibraryRules` 的 global 分支 | 只校验了组级 global 字段，遗漏规则级 `matchAnyApp` / `matchLauncher` / `matchSystemApp` / `apps` | 将 global 字段校验移入 `[raw, ...rules]` 统一循环 |
| `scopeKeys` 单值简写漏查引用 | `src/lib/gkdRuleValidation.ts` 的 scopeKeys 检查 | 只对数组做引用存在性检查，官方 `Integer | Integer[]` 单值会被跳过 | 单值与数组统一归一为列表后检查 |

## 三、验证结果

- `pnpm exec tsc -b --pretty false`：通过
- `node scripts/check-architecture.mjs`：125 个生产模块，432 条内部依赖，分层边界与循环依赖通过
- `node scripts/check-ui-guardrails.mjs`：25 个 CSS、35 个 TSX、0 违规
- `pnpm exec vitest run`：70 个测试文件、724 项测试全部通过
- `pnpm exec vite build --base ./ --outDir android/app/src/main/assets --emptyOutDir`：通过
- Gradle `:app:assembleRelease`：BUILD SUCCESSFUL
- APK 签名：`apksigner verify --verbose` 通过
- 签名证书 SHA-256：`872a5917a761a9552850d4cef90fca9c5234c5ec516041c50f2e7a72677d73dd`
- 包名：`com.gkdstudio.rulestudio72`，versionCode 302，versionName 0.2.9
- APK：`/sdcard/Download/DSH-Go/GKD-Studio-0.2.9-capability.apk`
- APK SHA-256：`de1ffd9e6858444790ab3d48a6d7b182d6183b7f3ea7f01155de4058aee0942e`

## 四、剩余风险清单

1. 本环境未操作手机、未安装 APK、未连接真机 GKD；所有结果来自静态检查、单元测试、构建和签名校验，真机行为仍需安装后确认。
2. 全局规则组测试通过 `POST /api/updateSubscription` 发送到 GKD 内存测试订阅，是否接受完整 `globalGroups` 取决于目标 GKD 版本；官方追加接口没有全局组导入，App 已明确提供复制入口并禁用直接导入，避免误报成功。
3. `scopeKeys` 在单组组装面板中可填写，但引用不存在的组会被字段校验阻止复制；这是保护，不是静默忽略。
4. 当前工作区存在本轮之前已有的未提交改动；本轮没有提交、没有推送 Git。
5. `fastQuery` 既有自动写入行为保持原样，未在本轮改变；运行时匹配顺序仍需按官方语义测试。
