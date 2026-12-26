/** Split from conditionEditor.ts — behavior preserved; public API is re-exported by ./conditionEditor. */
import type { RuleActionPlan, RuleDraft, SelectorCandidate, SelectorPlan } from "../types/ruleDraft";
import { RULE_ACTION_NAMES } from "../data/ruleSettings";
import { ConditionEditorDraft, ConditionEditorSelector, RULE_CONTENT_FIELDS } from "./conditionEditorTypes";
import { draftFromPlan } from "./conditionEditorDraft";

export function actionPlanFromRule(rule: RuleDraft, original: RuleActionPlan): RuleActionPlan {
  return {
    ...original,
    ...(rule.activityIds === undefined ? {} : { activityIds: rule.activityIds }),
    ...(rule.action === undefined ? {} : { action: rule.action }),
    ...(rule.actionDelay === undefined ? {} : { actionDelay: rule.actionDelay }),
    ...(rule.matchTime === undefined ? {} : { matchTime: rule.matchTime }),
    ...(rule.actionMaximum === undefined ? {} : { actionMaximum: rule.actionMaximum }),
    ...(rule.actionCd === undefined ? {} : { actionCd: rule.actionCd }),
    ...(rule.forcedTime === undefined ? {} : { forcedTime: rule.forcedTime }),
    ...(rule.matchRoot === undefined ? {} : { matchRoot: rule.matchRoot }),
    ...(rule.resetMatch === undefined ? {} : { resetMatch: rule.resetMatch }),
    ...(rule.swipeArg === undefined ? {} : { swipeArg: rule.swipeArg }),
  };
}

export function preservedRuleFields(candidate: SelectorCandidate): (keyof RuleDraft)[] {
  const fields = new Set([
    ...RULE_CONTENT_FIELDS.filter(
      (field) => candidate.rule[field] !== undefined,
    ),
    ...(candidate.rule.fastQuery === undefined ? [] : ["fastQuery" as const]),
  ]);
  return [...fields];
}

export function executionValueSupported(field: string, value: unknown): boolean {
  if (value === undefined) return true;
  if (field === "swipeArg" || field === "position") {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
  if (field === "activityIds") {
    return typeof value === "string" ||
      (Array.isArray(value) && value.every((item) => typeof item === "string"));
  }
  if (field === "action") {
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(RULE_ACTION_NAMES, value);
  }
  if (field === "resetMatch") return typeof value === "string" && ["app", "activity", "match"].includes(value);
  if (field === "fastQuery" || field === "matchRoot") return typeof value === "boolean";
  return typeof value === "number" && Number.isFinite(value) && value >= 0 &&
    (field !== "actionMaximum" || Number.isInteger(value));
}

export function preservedRuleFieldsForPlan(
  candidate: SelectorCandidate,
  plan: SelectorPlan,
): (keyof RuleDraft)[] {
  const editable = draftFromPlan(plan);
  if (!editable.supported) return preservedRuleFields(candidate);
  return preservedRuleFields(candidate).filter((field) =>
    !selectorParts(editable.draft).some((selector) => selectorContainsField(selector, field)),
  );
}

export function preservedActionPlanFields(candidate: SelectorCandidate): string[] {
  const fields: string[] = [];
  if (candidate.actionPlan.rankAdjustment !== 0) fields.push("排序调整");
  if (candidate.actionPlan.riskNotes.length > 0) fields.push("风险说明");
  if (candidate.actionPlan.debugAdvice.length > 0) fields.push("调试建议");
  return fields;
}

export function selectorParts(draft: ConditionEditorDraft): ConditionEditorSelector[] {
  return draft.relation.kind === "none"
    ? [draft.target]
    : [draft.target, draft.relation.context];
}

export function selectorContainsField(selector: ConditionEditorSelector, field: string): boolean {
  return selector.conditions.some((condition) => condition.attr === field);
}

export function shortHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * 官方属性选择器的类型名：`*` 通配，或由 `.` 分隔的标识符段
 * （每段 [A-Za-z_][A-Za-z0-9_]*；不支持 `-` 和 `$`）。
 */
export const TYPE_NAME_PATTERN = /^(?:\*|[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)$/;
