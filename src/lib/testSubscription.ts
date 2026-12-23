/**
 * GKD 订阅导入模块。
 * 管理"测试用的内存订阅"和"已导入 selector 的跟踪"。
 * 与 deviceApi.updateSubscription / appendLocalRules 配合完成规则导入。
 * 与 inlineRuleTesting 配合：后者构建活跃测试集，本模块输出 payload。
 */

export { createEmptyTestSubscription, addAppDraftToTestSubscription, importJson5ToTestSubscription, exportRawSubscription, markTestSubscriptionImported, markImportedAndClearBuffer, wasSelectorImported, removeImportedRule, clearImportedRules, summarizeTestSubscription } from "./testSubscriptionApi";
export type { RawSubscriptionDraft, TestSubscriptionDraft, TestSubscriptionSummary, ImportedRuleRecord, AppIdentity } from "./testSubscriptionTypes";
