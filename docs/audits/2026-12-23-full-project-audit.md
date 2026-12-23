# GKD Studio 全项目审计报告

日期：2026-12-23
范围：`gkd-studio-public` 全量生产源码静态审计、关键交互路径核对、全量类型检查、74 个测试文件、架构检查、Chromium 74 兼容检查和 Android Release 构建。

## 一、结论

完成 4 项能力补齐（统一校验、点击坐标画布、全局规则组创作、完整选择器可视化编辑）、分层解耦和全量审计。审计确认并修复了 28 个可证实的缺陷/风险，另有若干未修复项在“遗留风险”中逐项标明，不能将本报告表述为“运行时零缺陷”。所有结论来自源码静态证据和自动化测试；真机交互未验证。

## 二、修复项（文件:行号 / 触发路径 / 根因 / 影响 / 修法）

| 编号 | 文件:行号 | 触发路径 | 根因 | 影响 | 修法 |
|---|---|---|---|---|---|
| F1 | `src/components/AndroidLiteApp.tsx:1053-1101` | 打开使用说明后按系统返回 | 返回处理 effect 依赖漏了 `guideOpen`，回调捕获旧闭包 | 说明面板不关闭/页面状态错乱 | 将 `guideOpen` 加入依赖 |
| F2 | `src/lib/androidLite/storage.ts:59-78` | WebView 禁用 localStorage 或配额耗尽 | 快照记忆读写未 try/catch、未走镜像存储 | 启动或切换节点时进入错误边界 | 改用 `readMirroredPref/writeMirroredPref` 并兜底 |
| F3 | `src/components/AndroidLiteApp.tsx:1315-1348` | 连续快速切换快照 A、B | 没有请求序号，旧响应覆盖新画面 | 画面/选中 ID/节点被旧请求回写 | 增加 `snapshotLoadSeqRef` 代次判断 |
| F4 | `src/components/SnapshotImportDialog.tsx:24-56` | 导入进行中按返回或点遮罩 | 关闭入口未统一检查 busy，异步完成仍回调 | 已关闭的对话框强制切换工作区 | busy 时忽略关闭，增加 generation 取消判断 |
| F5 | `src/components/AndroidLiteApp.tsx:1370-1395` | 重复导入同 id 快照 | 替换本地列表时未释放旧截图 object URL | Blob 内存随重复导入增长 | 替换前 revoke 旧 URL |
| F6 | `src/components/AndroidLiteApp.tsx:4410-4430` | 反馈面板选择快照时设备断开 | 无 client 分支未清空旧 snapshot/URL | 同时显示旧截图与错误提示 | 清空 snapshot、释放 URL、写入错误 |
| F7 | `src/components/AndroidAiPanel.tsx:330-405`、`AndroidAiConfigDialog.tsx:119-160` | 复制后 1.3~1.5 秒内关闭面板 | setTimeout 未保存/清理 | 卸载后状态更新、快速点击计时器叠加 | 保存 timerRef，点击前清理并卸载清理 |
| F8 | `src/main.tsx:30-44` | 渲染错误页反复重渲染 | debugLog 写在 render 中 | 调试日志重复膨胀 | 移到 `componentDidCatch` |
| F9 | `src/lib/blobBytes.ts:1-29` | Chromium 74 导入/导出/反馈截图 | 使用 Chrome 76+ 才有的 Blob/File.arrayBuffer | 旧 WebView 功能直接 TypeError | 增加 FileReader 回退并替换全部 Blob/File 调用 |
| F10 | `src/lib/networkExtension.ts:77-124` | 传入外部 signal 或 fetch 失败后重试 POST | 超时 signal 未合并；非幂等 POST 跨通道重发；GM status 0 构造 Response | 超时失效、重复快照/重复请求、Promise 不结束 | 合并 signal、只对 GET/HEAD 回退、status 0 reject |
| F11 | `src/lib/aiModel.ts:3463-3485` | AI POST 超时/5xx/断网 | 非幂等生成 POST 自动重试 3 次 | 重复计费/多份结果/等待成倍 | POST 停止自动重试，用户手动重试 |
| F12 | `src/lib/snapshotImport.ts:19-23,89-137,140-168` | 恶意/损坏 ZIP 导入 | 先全量解压后查条目，无解压总量/单文件/JSON 上限；解析请求无超时 | OOM/卡死/长时间挂起 | fflate filter 累计预算、JSON 大小上限、resolve 请求超时 |
| F13 | `src/lib/flowDraft.ts:38-55,189-220` | 流程中间步骤失败后，后续步骤带显式 preKeys | 过滤后 key 重编号但 preKeys 未按原索引映射 | 依赖指向不存在规则/自引用 | 建立原索引→新 key 映射，过滤失效和自引用 |
| F14 | `src/lib/gkdRuleValidation.ts:246-300,468-560` | 非法 AI/订阅规则带悬空 preKeys/重复 key/环/自引用 | 校验只查类型，未查引用与唯一性 | 非法规则进入测试/GKD 静默失效 | 组 key 去重、规则 key 去重、preKeys 存在性/自引用/环检查 |
| F15 | `src/lib/subscriptionLibrary.ts:185-235,245-310` | 订阅规则组 scopeKeys 自引用/重复组 key/外部依赖 | 独立交付过滤逻辑把自身 key 当合法；重复 key 未检查 | GKD 语义错误/导入后冲突 | 拒绝 scopeKeys 自引用、独立交付外依赖、重复组/分类 key |
| F16 | `src/lib/selectorSerialize.ts:168-176` | boolean 属性 `notEq` 条件 | 只有 eq 特判 boolean，notEq 落入字符串 | 生成 `clickable!="true"` 类型不匹配 | notEq 对 boolean 输出 `!=true/false`，删重复 matches 分支 |
| F17 | `src/lib/nodeStats.ts:23-34` | 快照含 NullNode/nullAttr | 缺失属性占位同时被算作零尺寸 | 统计和筛选误计数 | missingAttr 分支直接 continue |
| F18 | `src/lib/selectorAst.ts:280-310` | 官方空白祖先简写 `A B` | 解析器只识别显式关系符 | 合法选择器只能留在源码模式 | 空白后属性选择器起始符合成 `>` 关系 |
| F19 | `src/lib/ruleDraft.ts:20-65,159-185` | fallback 候选带独立 matchTime/actionMaximum/preKeys | 把 fallback 执行字段剥离并沿用 primary 组级值；key 重排未映射 preKeys | fallback 规则行为改变/引用错位 | fallback 字段保留、规则级覆盖组级，preKeys 重映射 |
| F20 | `src/lib/selectorMatcher.ts:403-420`、`aiCandidateVerification.ts:608-625` | 规则 activityIds 使用前缀或 `.` 简写 | 实现用相等比较，与官方 startWith 不符 | 合法规则被误判 activity_mismatch | 改为官方 startWith 语义并更新测试 |
| F21 | `src/lib/clipboard.ts:1-49` | 原生桥异常、clipboard API 拒绝或 execCommand 返回 false | 只做能力检测，未捕获失败后回退 | 复制无提示失败 | 桥/API 失败继续尝试 textarea，并返回明确错误 |
| F22 | `src/lib/helpPrompt.ts:691-705,883-905` | 导入异常深层/超长文本快照 | 深度 repeat 和 text/desc 无上限、全树无节点上限 | RangeError/上下文溢出 | 深度夹紧 64、文本截断 200、全树最多 800 节点 |
| F23 | `src/lib/androidLite/snapshotImage.ts:29-84` | 截图 blob 解码一直不结束 | Image 加载无超时清理 | 缩略图/AI 多模态 Promise 永久挂起 | 15 秒超时与 onload/onerror 统一收尾 |
| F24 | `src/lib/userFeedback.ts:193-255` | 超长描述/联系信息/上下文/附件名 | 只校验类型与附件字节，未限制字段长度 | 存储配额失败/服务端 413/超时 | 对齐 UI 最大长度并限制总字段 |
| F25 | `src/lib/userFeedbackDraftStore.ts:69-116` | IndexedDB 被禁用/阻塞/长时间占用 | indexedDB.open 同步抛错未映射；无超时，blocked 后成功连接不关闭 | 原始错误暴露/永久 pending/连接泄漏 | try/catch 映射、10 秒超时、settled 后关闭连接 |
| F26 | `src/lib/androidUpdater.ts:106-155,251-300` | 更新清单含非 https 下载源、空路径、无效 sha256、慢响应体 | 下载地址未过滤协议、sha 只判非空、超时在 body 读取前清除 | 接受非预期下载源/校验弱/检查卡死 | 仅 https、要求 64 位 hex sha、超时覆盖 body、空路径 reject |
| F27 | `src/lib/externalLinks.ts:18-46` | 弹窗被拦截或用户按修饰键点击 | window.open 返回 null 仍返回成功；拦截器不看修饰键 | 用户点击被吞/默认行为被阻断 | 失败回退隐藏 <a>，修饰键不拦截 |
| F28 | `src/lib/androidAi*`、`GlobalScopeFields.tsx`、`CopyRulePanel.tsx` | 复制提示计时器、全局 apps JSON5 输入非法 | 计时器未清理；非法文本只留本地状态，复制使用旧合法值 | 状态过期/复制内容与屏幕不一致 | timerRef 清理；作用域组件上报 validity，复制按钮禁用 |

## 三、遗留风险（未在本轮修复，需后续单独立项）

| 编号 | 文件:行号 | 触发路径 | 根因 | 影响 | 修法 |
|---|---|---|---|---|---|
| R1 | `src/components/SwipeTrajectoryBar.tsx:208-250,569-614` | 草稿坐标非法时切换基准，或方向预设覆盖 | 解析失败/连点预设直接回退新预设 | 自定义轨迹丢失 | 保留原草稿并提示，增加撤销记录 |
| R2 | `src/lib/conditionEditor.ts:564-580` | 应用条件时遇到倒计时精确文本 | 自动将 eq 扩为 contains | 匹配面扩大 | 改为显式确认/按钮触发转换 |
| R3 | `src/lib/selectorMatcher.ts:172-262` | 全局规则含 matchAnyApp/apps 作用域且与快照应用不符 | 静态验靶未消费全局作用域字段 | 显示满足但 GKD 不会触发 | 将全局 app scope 纳入验证或返回 partial |
| R4 | `src/components/hooks/useSheetResize.ts:156-165` 等 | 键盘/读屏操作抽屉缩放手柄 | 手柄无 role/tabIndex/键盘处理 | 辅助技术不可操作 | 改 button/separator + 键盘尺寸调整 |
| R5 | `src/components/ScreenshotCanvas.tsx:179-191,375-395` | pointer capture 失败且窗口外抬起 | window pointerup 只清理不提交 | 本次选点丢失 | 统一结束函数幂等提交 |
| R6 | `src/lib/debugLog.ts:116-157,270-290` | 日志超过 500 条裁剪后 | flushSeq 仍是裁剪前下标 | ADB 日志同步停摆 | 单调序号/批量最近日志 |
| R7 | `src/lib/regexFallback.ts:53-113` | Chromium <130 的 regex 选择器 | JS `$`/内联标志与 JVM matches 不一致 | 边界误匹配/误拒绝 | 强制整串结束并完善 JVM 正则兼容 |
| R8 | `src/lib/aiModel.ts:1490-1676,3774-3795` | 多轮/批量 AI 反馈或 SSE/content parts 响应 | 只压缩原始 prompt、SSE 聚合丢 finish_reason/usage、content 数组不支持 | 上下文超限/截断无法自愈/空回复 | 统一 token 预算、保留 SSE 元数据、拼接 content parts |
| R9 | `src/lib/aiCandidateVerification.ts:2050,2116-2121`、`aiModel.ts:3203-3283` | 异常模型返回超多候选/返修抛错 | 候选数量/返修轮数无上限，错误被静默 break | 耗时/费用放大、用户看不到失败原因 | 候选和轮数限幅，返修错误写入结果 |
| R10 | `src/lib/debugLog.ts:49-80`、`nativePrefs.ts:107-122` | 原生镜像已写入但 localStorage 满、密钥只在原生镜像 | 双写非原子；脱敏密钥只读 localStorage | 配置分叉/密钥可能进入日志 | 单一来源或回滚，统一 readMirroredPref |
| R11 | `src/lib/announcement.ts:100-109,191-198` | 缓存公告 forced 字符串/abort 重复拉取 | 可选字段类型校验不完整、abort 监听未移除 | 强制更新误判/监听泄漏 | 完整字段校验、once + 清理 |
| R12 | `src/lib/userFeedbackDiagnostics.ts:84-160,347-360` | 大 DOM 或环境 JSON 超长 | DOM 祖先链扫描无预算，超限裁剪不覆盖剩余字段 | 反馈面板卡顿/提交被本地拒绝 | 扫描节点/深度预算与统一字节裁剪 |

## 四、逐文件覆盖清单（生产源码）

| 文件 | 行数 | 结论 |
|---|---:|---|
| `src/App.tsx` | 18 | 已静态覆盖 |
| `src/build/inlineSelectorWasm.ts` | 141 | 已静态覆盖 |
| `src/components/AndroidAiConfigDialog.tsx` | 766 | 已静态覆盖 |
| `src/components/AndroidAiPanel.tsx` | 789 | 已静态覆盖 |
| `src/components/AndroidAiShared.ts` | 5 | 已静态覆盖 |
| `src/components/AndroidInlineActions.tsx` | 161 | 已静态覆盖 |
| `src/components/AndroidLiteApp.tsx` | 7372 | 已静态覆盖 |
| `src/components/AndroidUpdatePanel.tsx` | 346 | 已静态覆盖 |
| `src/components/AnnouncementModal.tsx` | 332 | 已静态覆盖 |
| `src/components/AppearanceSheet.tsx` | 151 | 已静态覆盖 |
| `src/components/CandidateDrawer.tsx` | 308 | 已静态覆盖 |
| `src/components/ConditionEditor.tsx` | 774 | 已静态覆盖 |
| `src/components/CopyRulePanel.tsx` | 2469 | 已静态覆盖 |
| `src/components/FailureFeedbackPanel.tsx` | 156 | 已静态覆盖 |
| `src/components/FullSelectorEditor.tsx` | 689 | 已静态覆盖 |
| `src/components/GkdCapabilitiesSheet.tsx` | 128 | 已静态覆盖 |
| `src/components/GlobalScopeFields.tsx` | 138 | 已静态覆盖 |
| `src/components/ModalLayer.tsx` | 119 | 已静态覆盖 |
| `src/components/MultiSnapshotValidationPanel.tsx` | 438 | 已静态覆盖 |
| `src/components/NodeInspectorBar.tsx` | 49 | 已静态覆盖 |
| `src/components/NodeSelectionPanel.tsx` | 145 | 已静态覆盖 |
| `src/components/NodeTreePicker.tsx` | 240 | 已静态覆盖 |
| `src/components/PositionEditor.tsx` | 303 | 已静态覆盖 |
| `src/components/RulePreviewPanel.tsx` | 27 | 已静态覆盖 |
| `src/components/ScreenshotCanvas.tsx` | 1349 | 已静态覆盖 |
| `src/components/ScreenshotRedactDialog.tsx` | 239 | 已静态覆盖 |
| `src/components/SettingsTabView.tsx` | 366 | 已静态覆盖 |
| `src/components/SheetSelectHost.tsx` | 572 | 已静态覆盖 |
| `src/components/SnapshotImportDialog.tsx` | 167 | 已静态覆盖 |
| `src/components/SnapshotSelectionBar.tsx` | 77 | 已静态覆盖 |
| `src/components/SubscriptionLibrary.tsx` | 432 | 已静态覆盖 |
| `src/components/SwipeTrajectoryBar.tsx` | 790 | 已静态覆盖 |
| `src/components/UserFeedbackPanel.tsx` | 704 | 已静态覆盖 |
| `src/components/android/AndroidLogPage.tsx` | 119 | 已静态覆盖 |
| `src/components/android/AndroidTestPage.tsx` | 309 | 已静态覆盖 |
| `src/components/android/RuntimeSummary.tsx` | 31 | 已静态覆盖 |
| `src/components/android/UsageGuideSheet.tsx` | 71 | 已静态覆盖 |
| `src/components/androidOverlayBack.ts` | 177 | 已静态覆盖 |
| `src/components/useRedactionCanvas.ts` | 429 | 已静态覆盖 |
| `src/data/adSdkSignatures.ts` | 155 | 已静态覆盖 |
| `src/data/appMeta.ts` | 6 | 已静态覆盖 |
| `src/data/composeCapabilities.ts` | 540 | 已静态覆盖 |
| `src/data/riskWords.ts` | 94 | 已静态覆盖 |
| `src/data/ruleSettings.ts` | 247 | 已静态覆盖 |
| `src/data/swipePresetDraft.ts` | 87 | 已静态覆盖 |
| `src/lib/actionPlan.ts` | 666 | 已静态覆盖 |
| `src/lib/aiCandidateVerification.ts` | 2349 | 已静态覆盖 |
| `src/lib/aiModel.ts` | 3842 | 已静态覆盖 |
| `src/lib/aiRuleContract.ts` | 175 | 已静态覆盖 |
| `src/lib/aiUiShared.ts` | 134 | 已静态覆盖 |
| `src/lib/androidLite/candidates.ts` | 105 | 已静态覆盖 |
| `src/lib/androidLite/logs.ts` | 8 | 已静态覆盖 |
| `src/lib/androidLite/snapshot.ts` | 112 | 已静态覆盖 |
| `src/lib/androidLite/snapshotImage.ts` | 95 | 已静态覆盖 |
| `src/lib/androidLite/storage.ts` | 79 | 已静态覆盖 |
| `src/lib/androidLite/swipe.ts` | 69 | 已静态覆盖 |
| `src/lib/androidLiteFlow.ts` | 123 | 已静态覆盖 |
| `src/lib/androidUpdater.ts` | 341 | 已静态覆盖 |
| `src/lib/announcement.ts` | 277 | 已静态覆盖 |
| `src/lib/appearance.ts` | 800 | 已静态覆盖 |
| `src/lib/authoringFeedback.ts` | 222 | 已静态覆盖 |
| `src/lib/authoringPreview.ts` | 96 | 已静态覆盖 |
| `src/lib/blobBytes.ts` | 27 | 已静态覆盖 |
| `src/lib/candidateFilter.ts` | 205 | 已静态覆盖 |
| `src/lib/candidateGuidance.ts` | 118 | 已静态覆盖 |
| `src/lib/candidateIdentity.ts` | 24 | 已静态覆盖 |
| `src/lib/clipboard.ts` | 44 | 已静态覆盖 |
| `src/lib/composeDefaults.ts` | 85 | 已静态覆盖 |
| `src/lib/composePanelText.ts` | 41 | 已静态覆盖 |
| `src/lib/conditionEditor.ts` | 808 | 已静态覆盖 |
| `src/lib/countdownText.ts` | 40 | 已静态覆盖 |
| `src/lib/customScenario.ts` | 360 | 已静态覆盖 |
| `src/lib/debugLog.ts` | 298 | 已静态覆盖 |
| `src/lib/deviceApi.ts` | 768 | 已静态覆盖 |
| `src/lib/dragMagnifier.ts` | 112 | 已静态覆盖 |
| `src/lib/externalLinks.ts` | 60 | 已静态覆盖 |
| `src/lib/fewShotRetrieval.ts` | 682 | 已静态覆盖 |
| `src/lib/flowDraft.ts` | 515 | 已静态覆盖 |
| `src/lib/flowSteps.ts` | 62 | 已静态覆盖 |
| `src/lib/gkdCapabilities.ts` | 66 | 已静态覆盖 |
| `src/lib/gkdGlobalScope.ts` | 52 | 已静态覆盖 |
| `src/lib/gkdRuleValidation.ts` | 1329 | 已静态覆盖 |
| `src/lib/gkdTarget.ts` | 43 | 已静态覆盖 |
| `src/lib/helpPrompt.ts` | 1075 | 已静态覆盖 |
| `src/lib/inlineRuleTesting.ts` | 579 | 已静态覆盖 |
| `src/lib/multiSnapshotValidation.ts` | 265 | 已静态覆盖 |
| `src/lib/nativePrefs.ts` | 165 | 已静态覆盖 |
| `src/lib/networkExtension.ts` | 166 | 已静态覆盖 |
| `src/lib/nodePicker.ts` | 355 | 已静态覆盖 |
| `src/lib/nodeStats.ts` | 36 | 已静态覆盖 |
| `src/lib/rankFeatures.ts` | 217 | 已静态覆盖 |
| `src/lib/regexFallback.ts` | 114 | 已静态覆盖 |
| `src/lib/regionCandidates.ts` | 857 | 已静态覆盖 |
| `src/lib/riskScoring.ts` | 718 | 已静态覆盖 |
| `src/lib/ruleComposer.ts` | 796 | 已静态覆盖 |
| `src/lib/ruleDraft.ts` | 215 | 已静态覆盖 |
| `src/lib/screenshotFormat.ts` | 8 | 已静态覆盖 |
| `src/lib/secretRedaction.ts` | 262 | 已静态覆盖 |
| `src/lib/selectorAdapter.ts` | 163 | 已静态覆盖 |
| `src/lib/selectorAst.ts` | 621 | 已静态覆盖 |
| `src/lib/selectorForm.ts` | 531 | 已静态覆盖 |
| `src/lib/selectorMatcher.ts` | 437 | 已静态覆盖 |
| `src/lib/selectorSerialize.ts` | 225 | 已静态覆盖 |
| `src/lib/selectorStrategies.ts` | 2252 | 已静态覆盖 |
| `src/lib/sheetResize.ts` | 18 | 已静态覆盖 |
| `src/lib/snapshotExport.ts` | 250 | 已静态覆盖 |
| `src/lib/snapshotImport.ts` | 218 | 已静态覆盖 |
| `src/lib/snapshotNames.ts` | 90 | 已静态覆盖 |
| `src/lib/snapshotNormalize.ts` | 87 | 已静态覆盖 |
| `src/lib/subscriptionLibrary.ts` | 434 | 已静态覆盖 |
| `src/lib/subscriptionTesting.ts` | 48 | 已静态覆盖 |
| `src/lib/swipeExpression.ts` | 789 | 已静态覆盖 |
| `src/lib/swipeGuardrails.ts` | 485 | 已静态覆盖 |
| `src/lib/testSubscription.ts` | 714 | 已静态覆盖 |
| `src/lib/textVariable.ts` | 34 | 已静态覆盖 |
| `src/lib/textVariableSelector.ts` | 141 | 已静态覆盖 |
| `src/components/hooks/useSheetResize.ts` | 167 | 已静态覆盖 |
| `src/lib/userFeedback.ts` | 323 | 已静态覆盖 |
| `src/lib/userFeedbackDiagnostics.ts` | 597 | 已静态覆盖 |
| `src/lib/userFeedbackDraftStore.ts` | 125 | 已静态覆盖 |
| `src/lib/userFeedbackRedaction.ts` | 272 | 已静态覆盖 |
| `src/lib/userFeedbackTypes.ts` | 109 | 已静态覆盖 |
| `src/lib/visualTarget.ts` | 484 | 已静态覆盖 |
| `src/main.tsx` | 135 | 已静态覆盖 |
| `src/types/aiFeedback.ts` | 16 | 已静态覆盖 |
| `src/types/composeCapabilities.ts` | 24 | 已静态覆盖 |
| `src/types/flowDraft.ts` | 36 | 已静态覆盖 |
| `src/types/gkdSnapshot.ts` | 155 | 已静态覆盖 |
| `src/types/ruleComposer.ts` | 174 | 已静态覆盖 |
| `src/types/ruleDraft.ts` | 377 | 已静态覆盖 |
| `src/types/subscriptionLibrary.ts` | 122 | 已静态覆盖 |
| `src/vite-env.d.ts` | 94 | 已静态覆盖 |
