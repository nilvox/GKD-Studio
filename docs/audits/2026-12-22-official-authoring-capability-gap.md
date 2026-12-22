# GKD Studio 对 GKD 官方规则能力的缺口审计

日期：2026-12-22
阶段：只读审计报告，未修改业务代码。

## 一、审计范围与官方依据

审计对象：

- 规则模型与校验：`src/types/ruleDraft.ts`、`src/types/ruleComposer.ts`、`src/lib/gkdRuleValidation.ts`
- 规则组装/编辑器：`src/lib/ruleComposer.ts`、`src/lib/ruleDraft.ts`、`src/components/CopyRulePanel.tsx`
- 选择器能力：`src/data/composeCapabilities.ts`、`src/lib/selectorAdapter.ts`、`src/lib/conditionEditor.ts`
- 节点审查：`src/types/gkdSnapshot.ts`、`src/lib/snapshotNormalize.ts`、`src/lib/nodePicker.ts`、`src/components/NodeTreePicker.tsx`、`src/components/NodeInspectorBar.tsx`
- 订阅与全局规则：`src/lib/subscriptionLibrary.ts`、`src/lib/testSubscription.ts`、`src/types/subscriptionLibrary.ts`
- 规则导入/API：`src/lib/deviceApi.ts`

官方依据（已读取）：

- 规则字段：https://gkd.li/api/interfaces/RawRuleProps
- 通用控制字段：https://gkd.li/api/interfaces/RawCommonProps
- 规则组：https://gkd.li/api/interfaces/RawGroupProps
- 应用规则：https://gkd.li/api/interfaces/RawAppRuleProps
- 全局规则：https://gkd.li/api/interfaces/RawGlobalRuleProps
- 订阅结构：https://gkd.li/api/interfaces/RawSubscription
- 选择器指南：https://gkd.li/guide/selector
- 节点属性方法：https://gkd.li/guide/node
- 查询优化/fastQuery：https://gkd.li/guide/optimize
- 订阅规则说明：https://gkd.li/guide/subscription
- 快照审查说明：https://gkd.li/guide/snapshot
- 官方快照审查器源码（对照 Node 属性、规则编排器、缺失节点）：`gkd-kit/inspect` 的 `RuleComposerDialog.vue`、`RuleCard.vue`、`AttrCard.vue`、`entities/snapshot/types.ts`

## 二、结论摘要

当前有完整官方选择器解析/类型校验/静态匹配能力，不是“不会解析官方选择器”；真正缺的是**编辑入口和规则模型层没有覆盖官方字段的完整范围**，以及**节点审查/统计信息没有呈现**。

已确认的官方能力基线：

- 9 种 action 已覆盖：`src/data/composeCapabilities.ts:34-118`。
- 官方选择器编译、类型校验、匹配和 fastQuery 判定已直接使用 `@gkd-kit/selector`：`src/lib/selectorAdapter.ts:4-85`。
- 官方节点属性/操作符表已存在：`src/data/composeCapabilities.ts:200-252`。
- 应用规则静态验证已覆盖 matches/anyMatches/excludeMatches/excludeAllMatches、activity、version 条件不完整提示：`src/lib/selectorMatcher.ts:30-420`。

## 三、缺口清单（逐项带代码证据）

| ID | 级别 | 文件:行号 | 触发路径 | 根因 | 影响 | 修法 |
|---|---|---|---|---|---|---|
| G1 | P1 | `src/components/CopyRulePanel.tsx:936-995`；`src/data/composeCapabilities.ts:292-496` | 工作区打开规则组装面板，展开高级字段 | 高级字段只渲染说明，不渲染输入控件（明确写着“本面板只生成上方的步骤级字段，需要时可在复制出的 JSON5 里补充”）；能力表也缺少 `excludeSnapshotUrls`、`scopeKeys` 等字段 | 用户无法在 App 内编辑 `matchDelay`、`forcedTime`、`order`、`priorityTime`、`priorityActionMaximum`、`actionCdKey`、`actionMaximumKey`、版本限制、排除快照等官方控制字段 | 扩展规则能力表和 `ComposeStep`/组类型，把这些字段接入输入控件与组装器；保留默认“不写入”，避免改变旧输出 |
| G2 | P1 | `src/types/ruleDraft.ts:150-177`、`src/types/ruleDraft.ts:211-237`；`src/lib/gkdRuleValidation.ts:47-115,217-356` | 读取/生成/校验带高级字段的规则 | `RuleDraft`、`AppRuleDraft.groups` 的运行类型没有声明 `matchDelay`、`actionCdKey`、`actionMaximumKey`、`order`、`priorityTime`、`priorityActionMaximum`、`scopeKeys`、`ignoreGlobalGroupMatch` 等字段；校验器的 whitelist 收下了这些 key，但没有对应类型检查逻辑 | 类型系统不能约束新字段；非法值可以穿过严格校验，后续组装/导入才暴露 | 在类型层补齐官方字段；在校验器为每个字段增加类型、范围、默认值检查；同时覆盖旧的 `versionCodes/versionNames` 兼容字段 |
| G3 | P1 | `src/lib/testSubscription.ts:11-17`；`src/lib/subscriptionLibrary.ts:25-47`；`src/types/subscriptionLibrary.ts:34-46` | 规则库添加/刷新订阅、生成内存测试订阅、导入 GKD | 订阅数据模型只声明 `apps`，没有 `globalGroups`、`categories`、`updateUrl`、`checkUpdateUrl`、`supportUri`；`parseLibrarySubscription`只校验 apps | 只能制作应用规则；官方全局规则（`matchAnyApp`、`matchLauncher`、`matchSystemApp`、`apps`、`disableIfAppGroupMatch`）无法浏览、测试、编辑、导入；订阅分类不可用 | 建立完整 `RawSubscription` 类型和全局规则校验；规则库增加“全局规则组”视图；静态测试支持全局规则目标匹配；导入前先核实 GKD HTTP `appendRules/updateSubscription` 对全局组的真实契约，不伪装导入成功 |
| G4 | P1 | `src/lib/conditionEditor.ts:19-20`；`src/lib/selectorAdapter.ts:30-60` | 在条件编辑器里改选择器，或手写复杂选择器 | 官方解析器已支持完整语法，但条件编辑器仅允许 `text/desc/id/vid` 四种属性、`eq/contains/startsWith/endsWith/matches` 五种操作；`ComposeStep` 关系模式只给单跳 parent/child/previous/next；UI 没有 `@` 目标标记、`&&/||/!`、`getChild/getPrev/current/global`、`+(n+m)` 数量关系等结构化入口 | 用户只能手改字符串才能使用一半以上官方选择器语法；容易把手工表达式写错 | 保留官方解析器作为唯一语法/匹配引擎；把选择器编辑器扩成“属性+操作符+关系+逻辑”的结构化表单，复杂表达式走同一官方 parser 验证；至少先补全普通节点属性的条件和关系数量表达 |
| G5 | P1 | `src/components/NodeTreePicker.tsx:19-61,103-131`；`src/components/NodeInspectorBar.tsx:22-46`；`src/lib/nodePicker.ts:25-73` | 工作区点“节点”、点“全部节点”、按坐标选节点 | 节点树只展示类名、文本/id/vid、#id、clickable、visibleToUser；无完整属性面板；`NodeTreePicker` 默认过滤 `width<=0`、`height<=0` 和全屏节点，只显示前 200 个；底部只在超过 200 个时显示匹配数 | 用户看不到 left/top/right/bottom/width/height/depth/index/childCount/focusable/checkable/checked/editable/longClickable 等官方节点属性；无法审查根节点、0 尺寸节点或完整节点统计；难以核对 Android 无障碍树问题 | 增加节点属性详情面板（显示全部官方属性、idQf/textQf、选中节点的自动选择器并可复制）；节点树头部始终显示“总节点数/当前过滤数/已显示数”，把全屏/0 尺寸过滤改成可切换选项；保留现有选点交互不变 |
| G6 | P1 | `src/lib/helpPrompt.ts:701-714,850`；`src/lib/snapshotExport.ts:114`；`src/lib/multiSnapshotValidation.ts:54`；`src/types/gkdSnapshot.ts:77-91`；`src/components/AndroidLiteApp.tsx:4812-4830` | 打开快照后查看工作区顶部/节点树/快照导出 | 节点数只在 AI 提示、Markdown 导出和多快照验证 summary 里计算；工作区 UI 不显示，`DeviceSnapshotSummary` 也没有节点数字段 | 用户无法快速确认快照节点数、可点击节点数、缺失节点数；快照列表也不显示节点数 | 先在已加载快照的工作区顶部和节点树头部显示节点统计（总数、可见、可点击、缺失属性节点）；列表摘要若要显示节点数，需额外拉取完整快照，不能假设 `DeviceSnapshotSummary` 已有该字段 |
| G7 | P1 | `src/types/gkdSnapshot.ts:35-40`；`src/lib/snapshotNormalize.ts:44-58`；官方 inspect `entities/snapshot/types.ts:30-38`、`node.ts:63-70` | 导入/读取包含“采集失败节点”的官方快照 | 本项目的 `SnapshotNode` 把 `attr` 声明为必填，`normalizeNode` 直接读取 `node.attr.id`；官方 inspect 的节点是 `AttrNode | NullNode`，可用 `nullAttr` 保留树位置 | 遇到缺失属性的节点会解析失败或与官方快照语义不一致；节点树/计数无法显示采集失败节点 | 把节点类型改成官方判别联合 `attr | nullAttr`；所有读取 `node.attr` 的路径先做守卫；节点树用灰色显示“采集失败”；统计分别显示总节点/缺失属性节点；这是数据模型改动，实施前需确认 |
| G8 | P2 | `src/components/CopyRulePanel.tsx:636-640,979-995`；`src/types/ruleComposer.ts:33-91` | 组装面板配置 clickCenter/longClickCenter | `position` 只有说明文字，没有坐标输入或点击截图选点控件；`ComposeStep` 有 `position` 字段但 UI 无法编辑；步骤也不支持 `anyMatches`、`excludeActivityIds`、`excludeSnapshotUrls` | 自定义点击坐标只能改 JSON；想生成 `anyMatches` 或多排除条件也无法在面板完成 | 增加可选 position 编辑器（先用官方左侧/右侧/上下坐标表达式校验器，再加画布选点）；增加 `anyMatches` 文本列表、排除界面/排除快照字段；不改变默认输出 |
| G9 | P2 | `src/lib/ruleComposer.ts:358-449` | 在非流程单步工作区组装规则并复制 | 输出固定是一个 `AppRuleDraft`，只生成一个 group；没有官方 inspect 的“应用配置/规则组/单条规则”三种输出层级 | 用户想只复制规则或规则组时必须手工截取 JSON5，容易留下不完整结构 | 在输出层增加可切换粒度：App / 规则组 / 单条规则；复用同一个已验证 draft 做切片，不改变内部模型 |
| G10 | P2 | `src/lib/gkdRuleValidation.ts:47-115,217-356`；`src/components/CopyRulePanel.tsx:872-976` | 导入包含 `order`、`priorityTime`、`actionCdKey`、`actionMaximumKey` 的官方规则 | 校验器 `GROUP_FIELDS`/`RULE_FIELDS` 的 whitelist 包含这些字段，但 `validateGroup`/`validateRule` 没有检查它们的类型；`matchDelay` 用 `checkOptionalNumber` 而不是非负整数 | 非法字段值可通过校验，错误被推迟到 GKD 导入或运行时；高级控制参数不可信 | 按官方 `RawCommonProps` 对每个字段补 `checkOptionalNonNegativeInteger` / 正整数字段 / key 整数字段；加测试矩阵，确保旧规则兼容 |

## 四、根因排查记录

按概率排序的根因假设（用于解释“为什么我们的 App 仍缺这些能力”，不是运行时 bug 猜测）：

1. **H1：规则能力登记表不完整，UI 只实现了部分字段。**
   证据：`GKD_RULE_FIELDS` 只有 20 个 key（`composeCapabilities.ts:292-496`）；`CopyRulePanel.tsx:979-995` 将高级字段直接渲染成说明而非控件。已证实，对应 G1/G2/G10。
2. **H2：数据模型停留在“应用单组规则”，没有完整订阅和全局组。**
   证据：`RawSubscriptionDraft.apps` 是唯一规则数组（`testSubscription.ts:11-17`）；`subscriptionLibrary.ts:33-46` 只校验 apps。已证实，对应 G3。
3. **H3：选择器解析能力完整，但可视化构造器只做了常用的四种属性和五种操作。**
   证据：官方 parser 桥接存在（`selectorAdapter.ts:30-60`）；`conditionEditor.ts:19-20` 的类型白名单只有 4×5 组合。已证实，对应 G4。
4. **H4：节点审查 UI 被做成“选点快捷条”，没有官方审查器的节点属性卡和统计。**
   证据：`NodeTreePicker.tsx:19-61,103-131` 只展示少量属性并限制 200；`NodeInspectorBar.tsx:22-46` 只渲染候选 chips；节点数只在提示/导出中计算（G6）。已证实，对应 G5/G6。
5. **H5：官方快照可能含缺失属性节点，但本项目类型将其视为必有 attr。**
   证据：官方 inspect `types.ts:30-38`、`node.ts:63-70` 支持 `NullNode/nullAttr`；本项目 `gkdSnapshot.ts:35-40` 强制 `attr: SnapshotNodeAttr`，`snapshotNormalize.ts:44-58` 直接访问 `node.attr.id`。代码证据已确认兼容缺口，真实快照是否已触发尚未实测。

## 五、建议实施边界与迁移步骤（待确认后进行）

### 阶段 A：规则字段与校验层（建议先做）

边界：

- `src/types/ruleDraft.ts`：为 `RuleDraft` 和 `AppRuleDraft.groups` 补齐官方 `RawCommonProps` 字段；新增 `GroupScopeFields` 类型，避免把组字段和规则字段混在一起。
- `src/data/composeCapabilities.ts`：把字段登记表扩成完整官方清单；新增 `GKD_SELECTOR_FIELDS` 与 `GKD_GLOBAL_FIELDS` 分区，保留现有导出名避免破坏调用方。
- `src/lib/gkdRuleValidation.ts`：补齐缺失字段的类型/范围检查，拆分 `validateGroup`/`validateRule` 的公共控制字段检查，避免两处不一致。
- `src/types/ruleComposer.ts`、`src/lib/ruleComposer.ts`、`src/components/CopyRulePanel.tsx`：给步骤/组补字段状态和可编辑控件，输出只写用户填写的字段，默认行为不变。

迁移步骤：先改类型和校验器并跑测试；再改组装器；最后加 UI。每一步编译一次。

### 阶段 B：节点审查与统计（建议先做）

边界：

- 新增纯函数 `src/lib/nodeStats.ts`：`total`、`visible`、`clickable`、`missingAttr`、`filtered`；不读取 DOM。
- `NodeTreePicker.tsx` 头部显示统计，过滤条件改为可切换；新增节点详情面板组件（可复用现有 `ModalLayer`），展示官方 22 个真机属性和 qf 标记，生成节点选择器文本。
- `AndroidLiteApp.tsx` 工作区标题区显示当前快照节点统计。
- `nullAttr` 兼容作为独立变更，不和纯统计 UI 混在同一提交。

### 阶段 C：全局规则与输出层级（结构性改动）

边界：

- `types/subscriptionLibrary.ts` 增加 `globalGroups`、`categories` 等完整 `RawSubscription` 字段。
- `subscriptionLibrary.ts` 增加全局组解析/校验/选择；规则库 UI 增加全局组页签。
- `testSubscription.ts` 的 `RawSubscriptionDraft`/`TestSubscriptionDraft` 增加全局组；静态测试按 `matchAnyApp`/`matchLauncher`/`matchSystemApp`/`apps` 做可解释匹配。
- `deviceApi.ts` 导入前核实 `/api/appendRules` 是否支持全局组；若外部接口不支持，只能提供“已验证的 JSON5 导出/复制”，禁止把未发送成功显示成已导入。
- 输出层级增加 App / 规则组 / 单条规则 / 全局组，复用同一份经过 `validate` 的数据。

### 阶段 D：改完自审

完成后重新全量审计本轮改动；补单元测试、构建、类型检查、架构/护栏检查；输出风险清单和受影响面；手机相关能力只走命令行，不操作真机。

## 六、风险清单（交付前必须处理）

1. 当前仓库已有未提交改动（`git status` 显示多个已改文件）；本轮不得覆盖或顺手改无关文件。
2. 全局规则导入是否被 GKD HTTP 接口接受，尚未以真实设备验证；未验证前不能宣称已可导入。
3. `nullAttr` 兼容会影响所有读取 `node.attr` 的调用方（选择器、候选、AI 提示、导出、验证）；必须作为独立数据模型迁移并做全量调用方审计。
4. 所有新增官方字段必须按 GKD 1.13+ 的严格类型校验；不能写出 `null` 键或失效的默认字段。
5. 当前应用的 `fastQuery` 在满足格式时会自动写入 `true`（`ruleComposer.ts:346-348`），官方文档要求使用前接受快速查询顺序；这会改变匹配返回顺序，实施字段扩展时不得顺手改变该既有行为，需在后续运行时验证中单独确认。
6. 手机真机未操作；本报告只基于源码、官方文档和结构化静态检查，不包含设备运行时结果。

## 七、确认点

本阶段没有改业务代码，只新建本审计报告。请确认是否按“阶段 A → 阶段 B → 阶段 C（结构性）→ 阶段 D”推进，以及是否同意把 `nullAttr` 兼容列入阶段 B；确认后再开始逐项实现，每完成一个阶段重新审计后再进入下一阶段。
