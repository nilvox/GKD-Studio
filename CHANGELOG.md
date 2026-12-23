# 更新日志

## v0.3.3 — 2026-12-23

范围：v0.3.2 之后的剩余大文件拆分、状态 hooks 迁移与回归验证。本次不改变主要用户界面和 122 个动作契约。

### 工程与架构

- `createAiActions.ts` 从 1,834 行降至 21 行组合根，拆成 `createAiTestingActions`、`createAiConfigActions`、`createAiSessionActions`、`createAiCandidateActions`、`createAiRunActions` 五个模块，最大 452 行。
- `createWorkspaceActions.ts` 从 1,605 行降至 19 行组合根，拆成 `createWorkspaceSnapshotActions`、`createWorkspaceCandidateActions`、`createWorkspaceSwipeActions`、`createWorkspaceFlowActions` 四个模块，最大 510 行。
- `AndroidShellView.tsx` 从 1,642 行降至 494 行，拆出 `AndroidShellHomeView`、`AndroidShellWorkspaceView`、`AndroidShellOverlays` 三个视图组件；`AndroidShellViewProps` 抽到独立 `shellViewProps.ts`，消除组件间循环依赖。
- `AndroidLiteApp.tsx` 从 1,432 行降至 1,214 行，状态迁移到 `useAndroidShellState`、`useAndroidConnectionState`、`useAndroidAiState`、`useAndroidWorkspaceState` 四个 hooks。
- 跨模块动作调用统一经由组合后的动作契约对象分发；没有新增全局状态或隐式依赖。

### 回归检查

- 逐函数比对确认 45 个 AI 动作和 48 个 Workspace 动作的函数体与拆分前一致（仅将跨模块直接调用改为 `actions.*`）。
- 逐行比对确认首页、工作区、弹层三个视图区块的 JSX 全部迁移，无遗漏行。
- 选择器 AST、候选文本、动作组合和模块加载等原有测试全部通过。

### 验证

- TypeScript：通过。
- Vitest：76 个测试文件、768 项全部通过。
- 架构检查：171 个生产模块、717 条内部依赖，无循环依赖。
- UI 静态护栏、Chromium 74 兼容检查、Vite 生产构建：通过。
- Android Release 构建与 APK 签名校验：见对应发布记录。

### 已知限制

- 真机交互、Android WebView 运行时与实际更新流程尚未在本轮重新实测。
- `aiModel.ts`、`CopyRulePanel.tsx` 等历史大文件不在本次拆分范围。


## v0.3.2 — 2026-12-23

范围：v0.3.1 之后的工程质量加固、类型化分层、主组件拆分、选择器修复、密钥存储改进与文档同步。本次不改变主要用户界面。完整证据见 [0.3.2 工程审计报告](docs/audits/2026-12-23-0.3.2-engineering-audit.md)。

### 架构与分层

- `AndroidLiteApp.tsx` 从 7,384 行降至 1,432 行；拆出 `WorkspaceTabs`、`FlowWorkspace`、`ScenePanel`、`AiSessionManagerPage`、`PromptPanel`、`SnapshotChooser`、`FlowEditor`、`CandidateSummary` 等独立面板。
- 122 个处理动作迁入 `createWorkspaceActions`、`createAiActions`、`createShellActions` 三个工厂，并通过 `AndroidLiteActions` 契约组合。
- 新增 `actionContracts.ts`，定义 122 个动作的明确类型；动作工厂、聚合器和主组件不再使用 `Record<string, any>`。
- `ActionScope` 拆分为 `WorkspaceScope`、`AiScope`、`ShellScope`；动作边界中的 `any` 清零。
- `AndroidShellViewProps` 从 247 个字段收敛为 162 个，88 个 `any` Props 清零，86 个动作 Props 合并为单一类型化 `actions`。
- 架构护栏新增动作边界禁止 `any` 检查；当前 154 个生产模块、628 条内部依赖，无循环依赖。

### 缺陷修复与健壮性

- 修复选择器解析器中 `$=` 被误当作标识符尾部的问题，例如 `text$="x"` 现在能正确解析。
- 选择器 AST 测试由 4 项扩充至 8 项，覆盖比较运算符、嵌套逻辑、关系范围、调用表达式、非法输入和序列化往返。
- 新增候选文本纯函数回归测试、动作完整组合测试与主壳模块加载冒烟测试。
- AI 配置与 API Key 在 Android 原生桥可用时优先写入 SharedPreferences，不再镜像到 WebView `localStorage`；浏览器预览保留无原生桥时的 `localStorage` 路径。
- 调试日志密钥读取同步改为原生优先路径，避免从 WebView 本地存储读取密钥。

### 文档与验证

- README 增加 0.3.2 当前版本说明、APK 文件名与版本记录；历史 0.3.1 的验证数字修正为当时的 136 模块/459 依赖。
- 新增架构分层与工程审计文档，记录模块边界、修复项、验证结果和剩余技术债。
- 验证通过：TypeScript、76 个测试文件/768 项 Vitest、架构检查、UI 静态护栏、Chromium 74 兼容检查、Vite 生产构建、Android Release 构建与 APK v1/v2 签名校验。

### 已知限制

- 动作工厂与 `AndroidShellView` 仍为千行级模块；主组件状态尚未按业务域拆成独立 hooks，后续继续按计划迁移。
- 真机交互、Android WebView 运行时与实际更新流程尚未实测。

## v0.3.1 — 2026-12-23

范围：自 v0.3.0 以来的能力补齐、分层解耦、审计修复与 UI 细节优化。完整证据见 [0.3.1 审计修复记录](docs/audits/2026-12-23-0.3.1-remediation.md) 与 [全项目审计](docs/audits/2026-12-23-full-project-audit.md)。

### 新增与能力补齐

- 统一校验增强：应用规则组、全局规则组与订阅草稿共用校验入口，补充重复 key、`preKeys` 存在性/自引用/循环检查。
- 点击坐标画布：新增 `PositionEditor`，支持坐标、百分比与选择器组合编辑。
- 全局规则作用域：新增 `GlobalScopeFields`，支持 `apps`、`matchAnyApp`、`matchLauncher`、`matchSystemApp`、`disableIfAppGroupMatch`。
- 完整选择器编辑：新增 `selectorAst` 解析/序列化与 `FullSelectorEditor` 可视化编辑，支持空白祖先简写、关系和属性表达式。
- 分层解耦：提取 `activityIds`、`rulePrimarySelectors`、`selectorAst`、`gkdGlobalScope`、`composePanelText`、`blobBytes` 等纯模块；`AiRuleCandidate`/`AiMode` 迁入 `types`；`useSheetResize` 迁入 `components/hooks`。
- 架构护栏：`lib` 禁止导入 React/ReactDOM，新增 7 条领域边界规则；架构检查 136 个生产模块、459 条内部依赖，无循环依赖。

### 缺陷修复（F1–F28）

- F1 使用说明返回处理依赖补全，修复关闭/状态错乱。
- F2 快照存储改走镜像读写并兜底 localStorage 禁用或配额耗尽。
- F3 快照加载增加请求代次，防止旧响应回写新画面。
- F4 导入对话框 busy 时忽略关闭，并取消过期异步回调。
- F5 替换快照时释放旧截图 object URL。
- F6 反馈面板设备断开时清空旧快照、释放 URL 并写入错误。
- F7 AI 面板复制计时器保存、清理并在点击前重置。
- F8 渲染错误日志移入 `componentDidCatch`，避免重复写入。
- F9 Blob/File 读取增加 FileReader 回退，兼容 Chromium 74。
- F10 网络超时信号合并，仅 GET/HEAD 回退，status 0 明确 reject。
- F11 AI 非幂等 POST 停止自动重试，改由用户手动重试。
- F12 快照 ZIP 限制条目、单文件、总解压与 JSON 大小，并增加请求超时。
- F13 流程草稿过滤后建立旧索引到新 key 映射，修复 `preKeys` 错位。
- F14 规则校验补充重复 key、`preKeys` 存在性/自引用/循环检查。
- F15 订阅库拒绝 `scopeKeys` 自引用、外部依赖和重复组/分类 key。
- F16 boolean `notEq` 输出 `!=true/false`，修复类型不匹配。
- F17 节点统计跳过缺失属性占位节点。
- F18 选择器 AST 支持空白祖先简写 `A B`。
- F19 fallback 规则保留独立执行字段并按原索引重映射 `preKeys`。
- F20 activityIds 按官方 `startWith` 语义匹配。
- F21 剪贴板桥/API 失败后回退 textarea，并返回明确错误。
- F22 帮助提示限制快照深度、文本长度与全树节点数。
- F23 快照截图解码增加 15 秒超时与统一收尾。
- F24 用户反馈字段长度与总字段预算对齐 UI 上限。
- F25 反馈草稿存储增加错误映射、10 秒超时与连接关闭。
- F26 更新清单仅接受 https、64 位 sha256，超时覆盖响应体读取。
- F27 外部链接弹窗拦截时回退隐藏 `<a>`，修饰键点击不拦截。
- F28 作用域组件上报 validity，复制按钮在输入非法时禁用并清理计时器。

### 遗留风险修复（R1–R12）

- R1 轨迹切换失败保留原草稿并提示，基准与方向变更支持一步撤销。
- R2 倒计时精确文本默认保留 `eq`，显式确认后才转为 `contains`。
- R3 全局应用作用域纳入静态验靶，无法静态确认时返回 `partial`。
- R4 抽屉把手可聚焦，支持方向键、Home/End 调整尺寸。
- R5 截图选点松手统一走幂等提交，取消/失焦丢弃。
- R6 日志使用单调序号，裁剪后仍可继续同步。
- R7 回退正则强制整串匹配，并兼容 `^` 后的前置内联标志。
- R8 反馈消息统一 32000 字符预算，保留 SSE 元数据并支持 content parts。
- R9 AI 候选上限 8、返修轮数上限 3，返修错误可见。
- R10 原生镜像与本地存储保持一致，日志密钥脱敏统一走镜像读取。
- R11 公告可选字段完整校验，abort 监听具名注册并在 finally 移除。
- R12 诊断采集增加节点/深度/样式读取预算，并按字节统一兜底裁剪。

### UI 细节优化

- 按钮、图标按钮、导入按钮、输入框、选择器、文本域、分段控件与主题预设卡补充统一禁用态（`opacity` 与 `not-allowed`）。
- 输入框底色使用 `--gkd-surface-2`，聚焦外环使用 `--gkd-primary`。
- 次级按钮边框使用 `--gkd-border-strong`。
- 明暗分段激活项阴影改用 `--gkd-shadow-card`。

### 验证

- TypeScript、Vitest（74 个文件、757 项）、`verify-adaptation.sh`、架构检查、UI 静态护栏、Chromium 74 兼容检查、Vite 构建、Android Release 构建与 APK v1/v2 签名校验通过。

### 已知限制

- D5 `AndroidLiteApp.tsx` 巨型组件拆分保留为后续结构性技术债。
- 真机交互与实际更新流程未在构建环境中验证。
