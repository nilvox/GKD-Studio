/** Split from testSubscription.ts — behavior preserved; public API is re-exported by ./testSubscription. */
import type { AppRuleDraft, RuleDraft } from "../types/ruleDraft";
import { normalizeSwipeArgForCompare } from "./swipeExpression";
import { normalizeOptionalNumberList, normalizeOptionalStringList, stableSerialize } from "./testSubscriptionHelpers";
import { normalizeMatches, readOptionalSelectorArray } from "./testSubscriptionNormalize";
import { ImportedRuleRecord, TestSubscriptionDraft, TestSubscriptionSummary } from "./testSubscriptionTypes";

export function sameRuleSelector(a: RuleDraft, b: RuleDraft): boolean {
  return ruleFingerprint(a) === ruleFingerprint(b);
}

export function ruleFingerprint(rule: RuleDraft): string {
  const record = rule as unknown as Record<string, unknown>;
  return stableSerialize({
    matches: normalizeOptionalStringList(record.matches),
    anyMatches: normalizeOptionalStringList(record.anyMatches),
    excludeMatches: normalizeOptionalStringList(record.excludeMatches),
    excludeAllMatches: normalizeOptionalStringList(record.excludeAllMatches),
    activityIds: normalizeOptionalStringList(record.activityIds),
    excludeActivityIds: normalizeOptionalStringList(record.excludeActivityIds),
    action: record.action ?? null,
    actionDelay: record.actionDelay ?? null,
    actionMaximum: record.actionMaximum ?? null,
    actionCd: record.actionCd ?? null,
    cd: record.cd ?? null,
    delay: record.delay ?? null,
    matchTime: record.matchTime ?? null,
    matchDelay: record.matchDelay ?? null,
    forcedTime: record.forcedTime ?? null,
    resetMatch: record.resetMatch ?? null,
    enable: record.enable ?? null,
    swipeArg: record.swipeArg ?? null,
    order: record.order ?? null,
    priorityTime: record.priorityTime ?? null,
    priorityActionMaximum: record.priorityActionMaximum ?? null,
    matchRoot: record.matchRoot ?? null,
    fastQuery: record.fastQuery ?? null,
    position: record.position ?? null,
    preKeys: normalizeOptionalNumberList(record.preKeys),
    versionCode: record.versionCode ?? null,
    versionCodes: normalizeOptionalNumberList(record.versionCodes),
    excludeVersionCodes: normalizeOptionalNumberList(record.excludeVersionCodes),
    versionName: record.versionName ?? null,
    versionNames: normalizeOptionalStringList(record.versionNames),
    excludeVersionNames: normalizeOptionalStringList(record.excludeVersionNames),
  });
}

export function rulePrimarySelectors(rule: RuleDraft): string[] {
  const record = rule as unknown as Record<string, unknown>;
  const matches = normalizeMatches(record.matches, record.anyMatches);
  if (matches && matches.length > 0) return matches;
  const anyMatches = readOptionalSelectorArray(record.anyMatches);
  if (anyMatches && anyMatches.length > 0) return anyMatches;
  return [];
}

export function effectiveRuleImportKey(
  group: AppRuleDraft["groups"][number],
  rule: RuleDraft,
): string {
  const matches = rulePrimarySelectors(rule);
  const groupRecord = group as unknown as Record<string, unknown>;
  const ruleRecord = rule as unknown as Record<string, unknown>;
  const action =
    typeof ruleRecord.action === "string"
      ? ruleRecord.action
      : typeof groupRecord.action === "string"
        ? groupRecord.action
        : undefined;
  const swipeArg =
    ruleRecord.swipeArg !== undefined ? ruleRecord.swipeArg : groupRecord.swipeArg;
  const position =
    ruleRecord.position !== undefined ? ruleRecord.position : groupRecord.position;
  return importedRuleKey(matches, action, swipeArg, position);
}

export function collectRuleSelectors(draft: TestSubscriptionDraft): string[] {
  const selectors: string[] = [];
  draft.apps.forEach((app) => {
    app.groups.forEach((group) => {
      group.rules.forEach((rule) => {
        selectors.push(effectiveRuleImportKey(group, rule));
      });
    });
  });
  return selectors;
}

export function importedRecordSelectorKey(rule: ImportedRuleRecord): string {
  const parts = rule.id.split("|");
  if (parts.length >= 4) {
    const key = parts.slice(3).join("|");
    if (key.length > 0) return key;
  }
  return selectorKey(rule.matches);
}

export function collectImportedRuleRecords(
  draft: TestSubscriptionDraft,
  importedAt: number,
): ImportedRuleRecord[] {
  return draft.apps.flatMap((app) =>
    app.groups.flatMap((group) =>
      group.rules.map((rule) => {
        const matches = rulePrimarySelectors(rule);
        const dedupKey = effectiveRuleImportKey(group, rule);
        return {
          id: [app.id, group.key, rule.key, dedupKey].join("|"),
          importedAt,
          appId: app.id,
          appName: app.name,
          groupName: group.name,
          ruleName: rule.name ?? `规则 ${rule.key}`,
          activityIds: rule.activityIds,
          matches,
        };
      }),
    ),
  );
}

export function summarizeImportedRules(
  rules: ImportedRuleRecord[],
): TestSubscriptionSummary {
  const apps = new Set(rules.map((rule) => rule.appId));
  const groups = new Set(rules.map((rule) => `${rule.appId}\n${rule.groupName}`));
  return {
    appCount: apps.size,
    groupCount: groups.size,
    ruleCount: rules.length,
  };
}

export function selectorKey(matches: string[]): string {
  return matches.join("\n");
}

/**
 * 已导入判重键：默认（无 action / swipeArg / position）与旧 selectorKey 完全一致；
 * 传入滑动 action / swipeArg / position 时把规范化结果并入键，避免点击规则与
 * 不同方向滑动规则被误判为重复导入。
 */
export function importedRuleKey(
  matches: string[],
  action?: string,
  swipeArg?: unknown,
  position?: unknown,
): string {
  const base = selectorKey(matches);
  const hasAction = typeof action === "string" && action !== "";
  const hasSwipe = swipeArg !== undefined && swipeArg !== null;
  const hasPosition = position !== undefined && position !== null;
  if (!hasAction && !hasSwipe && !hasPosition) return base;
  return `${base}::${JSON.stringify({
    action: hasAction ? action : null,
    swipeArg: hasSwipe ? normalizeSwipeArgForCompare(swipeArg) : null,
    position: hasPosition ? normalizeSwipeArgForCompare(position) : null,
  })}`;
}
