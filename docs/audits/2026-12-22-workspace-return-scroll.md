# GKD Studio 0.2.9 工作区返回主页滚动问题审计报告

日期：2026-12-22
审计模式：全仓静态阅读 + 逐文件逐交互核对（覆盖主滚动、视图切换、History、返回键、模态锁定及所有 scrollTo/scrollIntoView 调用）
状态：报告先输出；根因架构改造、两个关联项均已完成修复并验证。

## 一、结论

根因不是单一 `scrollTo` 漏调，而是滚动上下文设计错误：

- 原实现由 `window` 作为页面滚动容器。
- 工作区与四个主页面共用同一个 `<main>` 节点并整块替换子内容，视图切换会改变文档高度。
- 进入工作区时人为把页面滚回顶部；返回主页时再依赖 `window.scrollY` + `useLayoutEffect` 恢复。
- 旧实现只记住上一次 `window.scrollY`，但它与 Android WebView 的历史滚动恢复、DOM 高度骤降和视图切换同一帧内的布局重排竞争，恢复时机和滚动源都不可靠；所以第 3、4 个快照所在位置无法稳定恢复，表现为回主页总在顶部。

从根源的修法：让应用主壳成为唯一且独立的滚动容器。`html/body/#root` 固定为视口高度且不滚动，`.android-shell` 自己设置 `height: 100vh/100dvh; overflow-y: auto`。四个主页面记录自己的 `scrollTop`，工作区独立从 0 开始；视图切换只操作同一个元素的 `scrollTop`，彻底不再依赖 `window`、历史记录的自动滚动恢复和文档高度变化。

## 二、逐文件逐交互审计

| 文件:行号 | 触发路径 | 根因 / 发现 | 影响 | 修法 / 状态 |
| --- | --- | --- | --- | --- |
| src/components/AndroidLiteApp.tsx:412, 932-949, 4477 | 任意主页面切换 | 原来的滚动状态挂在 `window.scrollY`；`<main>` 没有自己的滚动上下文 | 打开工作区后文档高度变化，返回主页被重置到 0；上一版 `window.scrollY` 修复无法稳定命中真实返回时序 | 新增 `mainScrollRef`，`<main ref={mainScrollRef}>`，`changeMainView()` 保存真实 `scroller.scrollTop`，`useLayoutEffect` 恢复 `scroller.scrollTop`。已完成 |
| src/components/AndroidLiteApp.tsx:951-1000 | 系统返回键/浏览器历史返回（popstate） | `popstate` 最终调用 `changeMainView("home")`，原实现依赖 window 恢复 | 返回主页时位置丢失 | 统一走 `changeMainView`，恢复逻辑由主壳滚动容器承担。已完成 |
| src/components/AndroidLiteApp.tsx:1377-1410 | 主页选择快照 → `openSnapshot` → 工作区 | 进入工作区前未锁定滚动源，`setView("workspace")` 会卸载主页列表 | 快照选中位置丢失 | 进入前记录当前主壳 `scrollTop`；工作区视图首帧固定为 0；返回主页恢复上次值。已完成 |
| src/components/AndroidLiteApp.tsx:2261-2316 | 多快照选择 → `switchToFlowMode` → 工作区 | 异步加载多个快照后切换视图；同样经过旧 window 滚动恢复 | 多选打开工作区后返回同样回顶 | 全部经 `changeMainView("workspace")` 统一切换。已完成 |
| src/components/AndroidLiteApp.tsx:4139-4171 | 底栏切换主页/规则库/测试/设置 | `navigateMainTab` 直接切视图，原实现没有独立滚动容器 | 四个主页面之间也可能丢位置 | 每个主页面独立保存 `home/library/tests/settings` 的 `scrollTop`，切换时按目标页恢复。已完成 |
| src/components/AndroidLiteApp.tsx:4304-4364 | 工作区左上返回按钮 / Android 返回键 | `backHome` 先 `history.back()`，再由 `popstate` 处理，或直接 `changeMainView("home")` | 两种返回路径此前行为不一致 | 两条路径都在同一视图切换点恢复目标页滚动位置。已完成 |
| src/components/AndroidLiteApp.tsx:2486 | 工作区选择候选/抽屉收矮 → `revealSelectedSnapshotCanvas` | `stage.scrollIntoView` 会查找最近可滚动祖先 | 改为独立主壳后会自动滚动主壳；如果仍认为滚动源是 window 才会失效 | 保留 `scrollIntoView`，其最近祖先现在是 `.android-shell`，符合交互预期；无额外补丁 |
| src/components/AndroidLiteApp.tsx:5832 | 工作区多步骤横向轨道滚动 | `.android-flow-rail-scroll` 是独立横向滚动容器 | 不应参与页面纵向位置记忆 | 保持不变；横向滚动与主壳纵向滚动隔离 |
| src/styles/google-shell.css:7-63 | 应用启动、所有视图 | 根文档和主壳的滚动职责未分离 | 文档高度随视图替换变化，触发 WebView 滚动重置 | `html/body/#root` 固定高度、`body overflow:hidden`；`.android-shell` 成为唯一纵向滚动容器，保留 60px 顶栏留白，使用 `height:100dvh` 的 supports 兜底。已完成 |
| src/styles/legacy-layout.css:32 | 任意预设切换 / 主页/工作区滚动边界 | 旧规则使用更高特异性把 `.android-shell` 的 `overscroll-behavior-y` 覆盖为 `auto` | 主壳滚动可能把边界滚动传给已被隐藏的文档；行为不一致 | 已修改：移除 `.android-shell` 的旧覆盖，保留主壳 `contain` |
| src/components/ModalLayer.tsx:18-85 | 打开公告、候选抽屉、Sheet、确认框等任意 ModalLayer 弹层 | 旧滚动锁只改 `html/body overflow`；现在真正滚动的是 `.android-shell`，且旧 WebView 不支持 `inert` | 弹层打开时背景主壳可能被穿透滚动 | 已修改：隔离快照同时保存 `.android-shell` 的 `overflowY` 与 `scrollTop`，打开时锁定、关闭时恢复 |
| src/components/SheetSelectHost.tsx:411,447 | 底部选择 Sheet 内滚动定位 | 使用内部按钮 `scrollIntoView({block:"nearest"})` | 仅作用于 Sheet 内部滚动，不影响主壳 | 审计通过，无需修改 |
| src/components/CopyRulePanel.tsx:1205 | 复制规则面板内部滚动到分组 | 面板自身 `overflow-y:auto`，`scrollIntoView` 最近祖先为面板 | 不应修改主壳滚动 | 审计通过，无需修改 |
| src/components/UserFeedbackPanel.tsx:432 | 反馈面板切换快照 | `dialog.current?.scrollTo(0,0)` 显式作用于反馈弹层 | 不应修改主壳滚动 | 审计通过，无需修改 |
| src/components/SwipeTrajectoryBar.tsx:419-420 | 工作区滑动参数输入定位 | `scrollIntoView({block:"nearest"})` 作用于工作区主壳 | 主壳改为滚动容器后会正常滚到输入框，符合预期 | 审计通过，无需修改 |
| android/app/src/main/java/com/gkdrulebuilder/android/MainActivity.java:648-666 | 系统返回键 / ActionBar 返回 | `evaluateJavascript("window.__GkdAndroidBack...")`，不会触发 WebView 重载；回退到 `goBack()` 仅在 JS 未接管时 | 返回链路若重载页面会丢位置 | 审计通过；JS 接管后走 `backHome`/`popstate`，主壳位置正常恢复 |
| src/main.tsx:119-135 / index.html:82-83 | 应用挂载 | React `#root` 与 `#app-modal-root` 是兄弟节点；主壳滚动不影响 portal 弹层 | 根节点高度链必须完整 | 已由 `html/body/#root` 100% + `.android-shell` 100vh 保证 |

## 三、交互回归矩阵

| 交互 | 预期 | 审计结果 |
| --- | --- | --- |
| 主页滚到第 3/4 个快照 → 打开单步工作区 → 返回 | 回到原快照位置 | 代码路径已改为独立主壳 scrollTop 保存/恢复；待真机确认 |
| 主页多选 2 个以上快照 → 打开流程工作区 → 返回 | 回到多选位置与底部选择栏位置 | 经 `switchToFlowMode → changeMainView`，保存/恢复链一致 |
| 规则库/测试/设置相互切换 | 各自保留自己的滚动位置 | 由 `mainViewScrollRef[view]` 独立记录 |
| 工作区内切换步骤/快照 | 工作区仍从顶部开始，不继承主页位置 | `view === "workspace"` 强制恢复 0 |
| 打开候选抽屉/公告/Sheet | 弹层内部正常滚动，背景主壳不滚动穿透 | 报告后补 `.android-shell` 锁定；Sheet/面板内部滚动不拦截 |
| 系统返回键/左上返回按钮 | 关闭最上层界面，再回主页 | `backHome → history.back/popstate → changeMainView`；无整页重载 |
| 工作区滚动到输入框/候选画布 | 最近滚动祖先为 `.android-shell`，定位仍有效 | `scrollIntoView` 保留 |

## 四、残余风险与验证限制

1. 本次未在真机运行（用户要求不操作手机），滚动恢复的最终体感需在测试 APK 中确认。
2. 独立滚动容器后，候选抽屉/模态层的背景锁定已补上 `.android-shell`；这是本次审计发现并修复的关联风险。
3. 旧 WebView 兼容性：`100dvh` 放在 `@supports` 中，主值为 `100vh`；`inert` 在旧 WebView 上仍由 `pointer-events:none` 兜底。
4. 报告先于关联代码修改输出；F1 已按根因架构改造，F3/F4 在报告后修复。

## 五、验证结果

- `pnpm exec tsc -b --pretty false`：通过
- `node scripts/check-architecture.mjs`：124 个生产模块、429 条内部依赖，0 违规
- `node scripts/check-ui-guardrails.mjs`：25 个 CSS、35 个 TSX、0 违规
- `pnpm exec vitest run`：68 个测试文件、713 项通过
- `vite build`：通过
- Gradle `assembleRelease`：成功，apksigner 验证通过
- 测试 APK SHA-256：`55fb5fa7de79cc3edea4e81ffbac4e677ac7c5b8a8552e4002ebdcdd55a7d044`
- 未操作手机，未提交或推送 Git
