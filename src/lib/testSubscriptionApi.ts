/** Split from testSubscription.ts — behavior preserved; public API is re-exported by ./testSubscription. */
import JSON5 from "json5";
import type { AppRuleDraft } from "../types/ruleDraft";
import { AppIdentity, RawSubscriptionDraft, TestSubscriptionDraft, TestSubscriptionSummary } from "./testSubscriptionTypes";
import { cloneAppDraft, removeUndefinedDeep } from "./testSubscriptionHelpers";
import { addGroupToTestSubscription } from "./testSubscriptionMerge";
import { normalizeImportValue } from "./testSubscriptionNormalize";
import { collectImportedRuleRecords, collectRuleSelectors, importedRecordSelectorKey, importedRuleKey, summarizeImportedRules } from "./testSubscriptionRecords";

/** 初始空测试订阅。每次新建状态时调用。 */
export function createEmptyTestSubscription(): TestSubscriptionDraft {
  return {
    apps: [],
    dirty: false,
    importedSelectors: [],
    importedRules: [],
  };
}

/**
 * 把一条 AppRuleDraft（单候选或 AI 候选产生的）添加到测试订阅里。
 * 同一个 appId 会合并 group，同名 selector 不会重复追加。
 */
export function addAppDraftToTestSubscription(
  draft: TestSubscriptionDraft,
  appDraft: AppRuleDraft,
): TestSubscriptionDraft {
  let next: TestSubscriptionDraft = {
    ...draft,
    apps: draft.apps.map(cloneAppDraft),
    dirty: true,
  };

  for (const group of appDraft.groups) {
    next = addGroupToTestSubscription(next, appDraft, group);
  }

  return next;
}

/** 把用户粘贴的 JSON5 字符串解析后导入测试订阅。外部 AI 返回的规则文本走这里。 */
export function importJson5ToTestSubscription(
  draft: TestSubscriptionDraft,
  source: string,
  fallbackApp?: AppIdentity,
): TestSubscriptionDraft {
  const parsed = JSON5.parse(source) as unknown;
  const apps = normalizeImportValue(parsed, fallbackApp);

  return apps.reduce(
    (current, app) => addAppDraftToTestSubscription(current, app),
    draft,
  );
}

/** 输出完整的 GKD 兼容 HTTP 订阅 payload，用于 deviceApi.updateSubscription。 */
export function exportRawSubscription(
  draft: TestSubscriptionDraft,
): RawSubscriptionDraft {
  return removeUndefinedDeep({
    id: 0,
    name: "GKD 规则工作室 测试订阅",
    version: 1,
    author: "local",
    apps: draft.apps.map(cloneAppDraft),
    ...(draft.globalGroups && draft.globalGroups.length > 0
      ? { globalGroups: draft.globalGroups }
      : {}),
  }) as RawSubscriptionDraft;
}

export function markTestSubscriptionImported(
  draft: TestSubscriptionDraft,
  importedAt = Date.now(),
): TestSubscriptionDraft {
  return {
    ...draft,
    dirty: false,
    lastImportedAt: importedAt,
    lastImportedSummary: summarizeTestSubscription(draft),
  };
}

export function markImportedAndClearBuffer(
  draft: TestSubscriptionDraft,
  importedAt = Date.now(),
): TestSubscriptionDraft {
  const selectors = new Set(draft.importedSelectors);
  const ruleRecords = new Map(
    (draft.importedRules ?? []).map((rule) => [rule.id, rule]),
  );
  collectRuleSelectors(draft).forEach((selector) => selectors.add(selector));
  collectImportedRuleRecords(draft, importedAt).forEach((rule) => {
    ruleRecords.set(rule.id, rule);
  });
  const lastImportedSummary = summarizeTestSubscription(draft);

  return {
    apps: [],
    dirty: false,
    lastImportedAt: importedAt,
    lastImportedSummary,
    importedSelectors: [...selectors],
    importedRules: [...ruleRecords.values()],
  };
}

export function wasSelectorImported(
  draft: TestSubscriptionDraft,
  matches: string[],
  options?: { action?: string; swipeArg?: unknown; position?: unknown },
): boolean {
  const key = importedRuleKey(
    matches,
    options?.action,
    options?.swipeArg,
    options?.position,
  );
  return draft.importedSelectors.includes(key);
}

export function removeImportedRule(
  draft: TestSubscriptionDraft,
  importedRuleId: string,
): TestSubscriptionDraft {
  const importedRules = (draft.importedRules ?? []).filter(
    (rule) => rule.id !== importedRuleId,
  );

  return {
    ...draft,
    importedRules,
    importedSelectors: importedRules.map((rule) => importedRecordSelectorKey(rule)),
    lastImportedSummary: importedRules.length
      ? summarizeImportedRules(importedRules)
      : undefined,
    lastImportedAt: importedRules.length ? draft.lastImportedAt : undefined,
  };
}

export function clearImportedRules(draft: TestSubscriptionDraft): TestSubscriptionDraft {
  return {
    ...draft,
    importedRules: [],
    importedSelectors: [],
    lastImportedAt: undefined,
    lastImportedSummary: undefined,
  };
}

export function summarizeTestSubscription(
  draft: TestSubscriptionDraft,
): TestSubscriptionSummary {
  return {
    appCount: draft.apps.length,
    groupCount: draft.apps.reduce((sum, app) => sum + app.groups.length, 0),
    ruleCount: draft.apps.reduce(
      (sum, app) =>
        sum + app.groups.reduce((groupSum, group) => groupSum + group.rules.length, 0),
      0,
    ),
  };
}
