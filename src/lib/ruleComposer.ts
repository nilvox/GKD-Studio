/**
 * 规则组装核心：把面板里的步骤（ComposeStep）装配成 GKD 官方的 AppRuleDraft。
 *
 * 官方语义约束：
 * - 一条 rule = 一个 matches（AND，末项为点击目标）+ 一个 action；
 * - 多节点顺序执行 = 同一 group 多条 rule + 规则级 preKeys 链；
 * - 参数默认写在 rule 级（避免 group 级 matchTime/actionMaximum 被整组共享）。
 * 只输出官方字段，未知字段由 gkdRuleValidation 拦截。
 */

export { recommendAction } from "./ruleComposerUtils";
export { createComposeStep, createBackStep, buildComposeStepRule } from "./ruleComposerSteps";
export { composeAppRuleDraft, composeGlobalRuleGroup } from "./ruleComposerGroups";
export { stringifyRuleOutput, stringifyGlobalRuleOutput, validateComposePreKeys, stringifyComposeDraft, composeStepHitCount } from "./ruleComposerOutput";
export type { RuleOutputDepth } from "./ruleComposerOutput";
