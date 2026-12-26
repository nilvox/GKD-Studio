# 更新日志

## v0.3.3 — 2026-12-26

范围：自 v0.3.2 以来的全部修复、更新/公告链路加固、界面交互修复、安全加严与模块化拆分。122 个动作契约与主要用户界面行为保持不变。

【更新与安装】
• 更新公告识别 versionCode：目标版本已安装后不再弹窗、不再显示未读红点；点击更新前再次核对本机版本。
• 强制更新公告仅在 versionCode、APK 地址与 64 位 SHA-256 齐全时不可关闭，缺失字段时保留关闭入口，避免弹窗锁死。
• APK 下载支持取消，关闭面板自动取消；新增 10 分钟下载超时保护与原生任务清理，修复下载可能永久挂起。
• 更新清单任一镜像返回坏 JSON 或校验失败时继续尝试下一个源，全部失败才报错。
• 下载严格校验 HTTPS 域名白名单、禁止 URL 凭据、逐跳校验重定向、限制 APK ≤128 MiB、校验 SHA-256，失败或取消时清理残留文件。
• 安装前校验 APK 包名与签名证书必须与本机应用一致；FileProvider 使用规范路径，防止同前缀目录和符号链接穿越。
• 原生 HTTP 桥改为按字节读取并保留原始换行，响应体限制 16 MiB；非 GET 请求不再自动重试。

【规则校验与 GKD 兼容】
• 规则级 enable 不再被当作禁用（官方仅规则组 enable 生效），修复静态验靶误报与指纹漂移。
• 选择器 AST 对齐官方：修复 $ 被误当作标识符、空白祖先语义、关系符空白要求、类型名/标识符字符、整数字面量范围、字符串转义与序列化。
• 滑动坐标表达式使用官方语义求值，支持 random、百分比、括号并基于节点 bounds；按压无位移回退默认上滑 60%。
• 校验支持 scopeKeys 标量与数组、自引用拒绝、跨组 preKeys/actionCdKey/actionMaximumKey 引用检查与闭包成环检测；同名组规则合并而非覆盖。
• 字段白名单对齐：position 仅对 clickCenter/longClickCenter 生效并给出警告；null 字段按继承处理；移除规则级 enable 与全局 cd/delay 别名；补充订阅 URL、分类 desc 校验；仅含 globalGroups 的订阅与单对象 app.groups 合法。
• 组装单动作规则时，如存在 actionCdKey/actionMaximumKey 则保留 rule.key，避免悬空引用。
• 流程草稿显式 preKeys 全部被过滤时回退为顺序串联，并清理候选遗留 preKeys。
• ZIP 快照只识别 snapshot.json 与 screenshot.*，避免误选 manifest.json 或预览图；导入失败/取消回收 Blob URL。

【AI 与规则工作区】
• 修复 AI 配置 Temperature/Top P/Timeout 输入被即时钳位（如输入 1 变成 5000、小数点被打断）。
• 从 AI 候选进入组装时完整保留候选的排除匹配器、preKeys、actionCdKey/actionMaximumKey、延迟、优先级、版本、全局作用域等字段，不再被上次手动默认值覆盖。
• AI 网络重试只匹配明确的 HTTP 5xx 表达，含“返回 500 字”的普通文本不再触发重试。
• 修复 AI 操作进行中状态残留；连续复制时成功提示计时器不再互相覆盖。
• 剪贴板复制以原生返回值为准，失败自动回退并最终报错，不再“假成功”。
• 调试日志过滤损坏条目，避免报告导出崩溃。
• 复制规则面板：partial 校验结果不再阻止复制并显示提示；触发节点候选过滤空属性节点；删除步骤二次确认；步骤更新使用最新状态；滚动仅限面板内部；复制按钮防重复点击；首帧不再透明闪烁。

【界面与交互】
• 修复 Android 返回键顺序：先关闭选择面板/模型选择器，再关闭反馈、引导、更新、公告等浮层，最后才回到首页；浏览器历史返回与浮层状态一致。
• 多层弹层共享隔离：统一滚动锁、Esc 只由最顶层响应、恢复焦点、保留滚动位置，关闭动画结束才归还焦点。
• 修复组件拆分后选择器、复制面板、条件编辑器、反馈面板样式丢失；启动兜底提示在 App 挂载后自动移除。

【安全与隐私】
• WebView 改由固定 HTTPS 来源 appassets.androidplatform.net 加载打包资源，禁用 file/content 访问与跨文件访问，拦截非受信导航与危险 scheme。
• JS Bridge 增加来源信任校验；原生 UI 偏好 key 白名单；发布版关闭 WebView 远程调试。
• 桥接 HTTP 校验 URL：拒绝 userinfo，只允许 HTTPS 与 loopback/私网 HTTP，阻止公网域名混入。
• 页面新增 CSP，限制脚本、样式、图片与连接来源，禁用 frame/object/base/form-action。
• 公告后台移除硬编码默认密码，使用 scrypt 加盐哈希与 timingSafeEqual；登录限流、会话 TTL、登出接口、默认只监听 127.0.0.1、按允许来源 CORS。
• 公告后台写文件改临时文件+原子重命名，公告 ID 加随机后缀；执行 git 改用 execFile 并加超时，消除命令注入风险。
• 反馈服务限流器改为 LRU 清理、同步 SQLite/哈希操作移入线程池、删除反馈改为事务先提交再删文件、拒绝 Origin: null。

【工程与架构】
• 继续拆分 AI/Workspace 动作、主壳、复制面板、截图与配置弹窗等大模块，拆出共享纯模块与控制器 hooks；122 个动作契约与主要界面行为保持不变。
• 新增/扩展回归测试：选择器 AST、GKD 校验、候选组装、更新与公告、返回键、剪贴板、日志、ZIP 导入、后台接口等；测试 80 个文件 / 798 项全部通过。
• 本地 TypeScript、架构检查（329 个生产模块、1266 条内部依赖、无循环依赖）、UI 静态护栏通过；APK 由 GitHub Actions 自动构建、签名并发布。
• 真机交互与更新流程尚未实测。


### 模块化拆分明细

- `createAiActions.ts` 拆为 Testing / Config / Session / Candidate / Run 五个模块；`createWorkspaceActions.ts` 拆为 Snapshot / Candidate / Swipe / Flow 四个模块。
- `AndroidShellView.tsx` 拆为首页、工作区、弹层三个视图组件与独立 Props 模块；`AndroidLiteApp.tsx` 状态迁入 Shell / Connection / AI / Workspace 等独立 hooks。
- 复制规则面板拆出 Header / AddNode / Meta / Preview / Scope / Steps / StepItem / TriggerPicker / Footer 等子视图与控制器 hooks；AI 配置弹窗、截图画布、截图测试与多个 lib 大模块继续细分为组合根与子模块。
- 新增共享纯模块：`candidateComposeStep`、`composeValidation`、`candidateFeedback`、`inlineTestStatusLabels`、`promptScenarioInfo`、`overlayIsolation`；新增 UI 护栏检查 CSS 入口是否被生产模块导入。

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
