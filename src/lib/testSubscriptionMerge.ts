/** Split from testSubscription.ts — behavior preserved; public API is re-exported by ./testSubscription. */
import type { AppRuleDraft } from "../types/ruleDraft";
import { TestSubscriptionDraft } from "./testSubscriptionTypes";
import { cloneAppDraft, nextGroupKey, nextRuleKey, normalizeOptionalNumberList, normalizeOptionalStringList, stableSerialize, stripRules } from "./testSubscriptionHelpers";
import { sameRuleSelector } from "./testSubscriptionRecords";
import { normalizeRuleForStorage } from "./testSubscriptionNormalize";

export const GROUP_RUNTIME_FIELDS = [
  "desc",
  "activityIds",
  "excludeActivityIds",
  "fastQuery",
  "matchRoot",
  "forcedTime",
  "matchTime",
  "matchDelay",
  "actionMaximum",
  "actionCd",
  "actionDelay",
  "cd",
  "delay",
  "order",
  "priorityTime",
  "priorityActionMaximum",
  "scopeKeys",
  "ignoreGlobalGroupMatch",
  "resetMatch",
  "action",
  "swipeArg",
  "position",
  "enable",
  "versionCode",
  "versionCodes",
  "excludeVersionCodes",
  "versionName",
  "versionNames",
  "excludeVersionNames",
] as const;

export function addGroupToTestSubscription(
  draft: TestSubscriptionDraft,
  sourceApp: AppRuleDraft,
  sourceGroup: AppRuleDraft["groups"][number],
): TestSubscriptionDraft {
  const apps = draft.apps.map(cloneAppDraft);
  let app = apps.find((item) => item.id === sourceApp.id);

  if (!app) {
    app = {
      id: sourceApp.id,
      name: sourceApp.name,
      groups: [],
    };
    apps.push(app);
  }

  let group = app.groups.find((item) => canMergeGroups(item, sourceGroup));
  const isNewGroup = !group;

  if (!group) {
    group = {
      ...stripRules(sourceGroup),
      key: nextGroupKey(app),
      rules: [],
    };
    app.groups.push(group);
  }

  for (const rule of sourceGroup.rules) {
    if (group.rules.some((item) => sameRuleSelector(item, rule))) continue;
    const usedKeys = new Set(group.rules.map((item) => item.key));
    const ruleKey =
      isNewGroup && Number.isSafeInteger(rule.key) && !usedKeys.has(rule.key)
        ? rule.key
        : nextRuleKey(group);
    group.rules.push(normalizeRuleForStorage(rule, ruleKey));
  }

  return {
    ...draft,
    apps,
    dirty: true,
  };
}

export function canMergeGroups(
  existing: AppRuleDraft["groups"][number],
  incoming: AppRuleDraft["groups"][number],
): boolean {
  if (existing.name !== incoming.name) return false;
  if (hasKeyReferenceConflict(existing, incoming)) return false;

  const existingRecord = existing as unknown as Record<string, unknown>;
  const incomingRecord = incoming as unknown as Record<string, unknown>;
  for (const field of GROUP_RUNTIME_FIELDS) {
    if (
      stableSerialize(normalizeGroupFieldValue(field, existingRecord[field])) !==
      stableSerialize(normalizeGroupFieldValue(field, incomingRecord[field]))
    ) {
      return false;
    }
  }
  return true;
}

export function normalizeGroupFieldValue(field: string, value: unknown): unknown {
  if (
    field === "activityIds" ||
    field === "excludeActivityIds" ||
    field === "versionNames" ||
    field === "excludeVersionNames"
  ) {
    return normalizeOptionalStringList(value);
  }
  if (
    field === "versionCodes" ||
    field === "excludeVersionCodes" ||
    field === "scopeKeys"
  ) {
    return normalizeOptionalNumberList(value);
  }
  return value === undefined ? null : value;
}

export function hasKeyReferenceConflict(
  existing: AppRuleDraft["groups"][number],
  incoming: AppRuleDraft["groups"][number],
): boolean {
  return groupUsesKeyReferences(existing) || groupUsesKeyReferences(incoming);
}

export function groupUsesKeyReferences(
  group: AppRuleDraft["groups"][number],
): boolean {
  const groupRecord = group as unknown as Record<string, unknown>;
  if (
    hasNonEmptyKeyRef(groupRecord.actionCdKey) ||
    hasNonEmptyKeyRef(groupRecord.actionMaximumKey)
  ) {
    return true;
  }
  return group.rules.some((rule) => {
    const ruleRecord = rule as unknown as Record<string, unknown>;
    return (
      hasNonEmptyKeyRef(ruleRecord.preKeys) ||
      hasNonEmptyKeyRef(ruleRecord.actionCdKey) ||
      hasNonEmptyKeyRef(ruleRecord.actionMaximumKey)
    );
  });
}

export function hasNonEmptyKeyRef(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}
