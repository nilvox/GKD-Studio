# AI 规则生成增强记录（参考 GKD Plus AI 板块）

日期：2026-12-22
参考项目：https://github.com/fjjzy/gkd-plus
参考源码版本：main 分支（2026-12-09 最近提交）
参考文件：`gkd-rule-generator-prompt.md`、`AiRuleGenerator.kt`、`AiSettingsDialog.kt`、`AiConfig.kt`、`AiConversationStore.kt`

## 对照结论

原工程已有以下能力，不是空白：

- 2-4 个候选、失败诊断矩阵、静态验靶与自动返修
- 多轮测试反馈和会话历史（localStorage 持久化）
- 后台并发生成计数（`aiPendingCount`）
- Max Tokens 自适应翻倍、拒收回退与上限记忆
- 思考档位、模型列表拉取、测试连接、多模态降级重试
- 官方选择器解析器与严格规则字段校验

对照 GKD Plus AI 板块，确认的真实缺口：

1. 只支持 OpenAI 兼容 `/chat/completions`，明确拒绝 Anthropic 原生 `/messages`。
2. 配置缺少 `top_p` 与自定义请求参数 JSON。
3. Anthropic 协议需要独立的消息结构、鉴权头、system 拆分、图片块转换、思考预算和 `max_tokens` 契约。
4. 内置 AI 输出契约没有覆盖刚补齐的高级控制字段，也缺少 GKD Plus 的“非法/无效分离、连续失败换思路、信息不足不硬造规则”等生成自检指令。

## 本次增强

### 1. Anthropic 原生协议

- `src/lib/aiModel.ts`：新增 `AiProtocol`、`AI_PROTOCOL_OPTIONS`。
- 请求地址按协议选择：
  - OpenAI：`.../chat/completions`
  - Anthropic：`.../messages`
- Anthropic 请求头使用 `x-api-key` 与 `anthropic-version: 2023-06-01`，不使用 Bearer。
- Anthropic 消息转换：
  - `system` 消息提升到顶层 `system`
  - `user/assistant` 内容转换为 Anthropic content blocks
  - `data:image/...;base64,...` 转换为 base64 图片块
  - 连续同角色消息合并，兼容严格消息协议
- 响应解析支持 Anthropic：
  - `content[].type === "text"` 提取规则文本
  - `stop_reason: "max_tokens"` 映射为内部 `length`
  - `input_tokens/output_tokens` 复用现有 usage 提取
- Anthropic 思考档位生成 `thinking: { type: "enabled", budget_tokens }`，并自动钳制预算不高于 `max_tokens`；开启思考时不再发送不兼容的 `temperature/top_p`。
- Anthropic 下输出字段固定为 `max_tokens`，禁用 OpenAI 的 `max_completion_tokens` 自愈切换。
- 测试连接与模型列表接口均按协议使用对应 URL 和鉴权头；日志和错误脱敏同时识别 `x-api-key`。

### 2. 请求参数扩展

- `AiModelConfig` 新增可选项：
  - `protocol?: "openai" | "anthropic"`
  - `topP?: number`（0-1，默认 1，默认值不发送）
  - `extraBodyJson?: string`（必须是 JSON 对象，在标准字段后合并）
- 配置对话框新增：
  - 协议选择
  - Top P
  - 自定义请求参数 JSON 文本域及保存/测试前校验
- 自定义参数可用于服务商扩展字段或自定义 thinking JSON；OpenAI/Anthropic 两协议均生效。

### 3. AI 生成提示词强化

`src/lib/aiRuleContract.ts` 与 `src/lib/aiModel.ts` 的 system prompt 新增：

- 官方新增控制字段清单：`matchDelay/forcedTime/order/priorityTime/priorityActionMaximum/actionCdKey/actionMaximumKey/scopeKeys/versionCode/versionName/excludeSnapshotUrls` 等
- `preKeys/actionCdKey/actionMaximumKey/scopeKeys` 的真实引用约束
- 可点击层硬规则：不可点击节点优先找安全可点击父/子节点，`clickCenter` 不是万能兜底
- 最短稳定路径、唯一性、`visibleToUser`、`text.length`、一次性弹窗参数
- 动态文本/倒计时写法与禁止的伪属性
- 非法（语法/类型）与无效（运行时匹配/点击）分开诊断
- 连续两次失败必须换假设；信息不足不得编造节点或规则

## 验证

- `pnpm exec tsc -b --pretty false`：通过
- `node scripts/check-architecture.mjs`：125 个生产模块、432 条内部依赖，通过
- `node scripts/check-ui-guardrails.mjs`：通过
- `pnpm exec vitest run --testTimeout=15000`：71 个测试文件、731 项测试通过
- `vite build`：通过
- Gradle `assembleRelease`：BUILD SUCCESSFUL
- APK 签名校验：通过

新增测试：`src/lib/aiModelProtocol.test.ts`（7 项），覆盖协议归一化、Anthropic 请求体/鉴权/多模态/思考预算、OpenAI top_p+自定义参数、错误 JSON 拒绝、Anthropic 响应解析和提示词注入。

## 交付物

- APK：`/sdcard/Download/DSH-Go/GKD-Studio-0.2.9-ai.apk`
- SHA-256：`cbc3e81e32d2a187a2813418bb776e2f64f5c1ca1b3b981cb0436cd77357b4e8`
- 包名：`com.gkdstudio.rulestudio72`
- versionCode：302
- versionName：0.2.9
- 签名证书 SHA-256：`872a5917a761a9552850d4cef90fca9c5234c5ec516041c50f2e7a72677d73dd`

## 剩余风险

1. 未连接真机或真实 Anthropic 账号实测，协议行为由静态类型、单元测试和请求结构校验验证。
2. Anthropic 的远端图片 URL 支持取决于服务商与模型版本；应用截图路径主要使用 data URL，已转 base64。
3. 自定义请求参数允许覆盖标准字段，属于高级入口；配置对话框已拦截非法 JSON，但用户覆盖 `max_tokens` 等字段时需自行确认语义。
4. 原有未提交改动未触碰；未 commit、未 push Git；未操作手机。
