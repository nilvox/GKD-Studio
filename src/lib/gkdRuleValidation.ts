/**
 * GKD 应用规则的运行时结构校验。
 *
 * TypeScript 类型只在编译期生效；AI 返回的是 JSON5，必须在进入测试区或发送到
 * GKD 前再做一次真实值校验，尤其要区分 matchRoot 这类布尔字段和 selector 字符串。
 */

export { validateAppRuleDraft, formatGkdRuleValidationIssues, assertValidAppRuleDraft, validateGlobalRuleGroup, validateAppRuleGroup, assertValidGlobalRuleGroup, validateSubscriptionDraft } from "./gkdRuleValidationPublic";
export type { GkdRuleValidationCode, GkdRuleValidationIssue, GkdRuleValidationOptions, GkdRuleValidationResult } from "./gkdRuleValidationTypes";
