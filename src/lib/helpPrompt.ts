/**
 * 单步"求助 prompt"组装器。
 * 把当前快照、选点、候选、场景设置打包成文字，复制给外部 AI。
 * @see aiModel.ts 内置 AI 也引用这里的 prompt 作为 user message
 */

export { GKD_RULE_SELF_CHECK } from "./helpPromptContent";
export { analyzeClickableTarget, formatClickTargetHint } from "./helpPromptClickTarget";
export { buildHelpPrompt, formatRuleSettingsLines } from "./helpPromptRules";
export type { PromptAudience, ClickableTargetAnalysis, ClickTargetHint, PromptInput } from "./helpPromptTypes";
