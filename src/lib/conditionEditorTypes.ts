/** Split from conditionEditor.ts — behavior preserved; public API is re-exported by ./conditionEditor. */
import type { RuleDraft, SelectorCandidate, SelectorValidation } from "../types/ruleDraft";

export type EditableAttr = "text" | "desc" | "id" | "vid";

export type EditableOperator = "eq" | "contains" | "startsWith" | "endsWith" | "matches";

export let nextConditionRowId = 0;

/** 生成在本次会话内唯一且稳定的条件行 ID，用于 React 列表 key。 */
export function createConditionRowId(): string {
  nextConditionRowId += 1;
  return `cond-${nextConditionRowId}`;
}

export interface ConditionEditorCondition {
  id?: string;
  attr: EditableAttr;
  op: EditableOperator;
  value: string;
}

export interface ConditionEditorSelector {
  typeName: string;
  conditions: ConditionEditorCondition[];
  clickable: boolean;
  visibleToUser: boolean;
}

export type ConditionEditorRelation =
  | { kind: "none" }
  | {
      kind: "parentChild";
      contextRole: "parent" | "child";
      context: ConditionEditorSelector;
    }
  | {
      kind: "adjacent";
      contextPosition: "before" | "after";
      context: ConditionEditorSelector;
    };

export interface ConditionEditorDraft {
  target: ConditionEditorSelector;
  relation: ConditionEditorRelation;
}

export type ConditionEditorModel =
  | { supported: true; draft: ConditionEditorDraft; readOnlyRuleFields: (keyof RuleDraft)[] }
  | { supported: false; reason: string };

export interface ConditionEditorResult {
  candidate: SelectorCandidate | null;
  /** 可解析的草稿即使零命中仍可预览；只有 candidate 非空时允许应用。 */
  previewCandidate?: SelectorCandidate;
  validation: SelectorValidation | null;
  error?: string;
  normalizations?: string[];
  /** 可选的倒计时精确文本转换，需用户显式确认后才能应用。 */
  countdownSuggestions?: string[];
  /** 条件可编辑，但这些执行字段只在 JSON 中保留。 */
  preservedRuleFields?: string[];
  /** 条件编辑不会改写这些字段；仅在 JSON 中展示。 */
  preservedActionPlanFields?: string[];
}

export const RULE_FIELDS = new Set([
  "key",
  "name",
  "matches",
  "activityIds",
  "fastQuery",
  "action",
  "actionDelay",
  "matchTime",
  "actionMaximum",
  "actionCd",
  "forcedTime",
  "matchRoot",
  "resetMatch",
  "swipeArg",
  "position",
]);

export const RULE_PASSTHROUGH_FIELDS = new Set<keyof RuleDraft>([
  "activityIds",
  "fastQuery",
  "action",
  "actionDelay",
  "matchTime",
  "actionMaximum",
  "actionCd",
  "forcedTime",
  "matchRoot",
  "resetMatch",
  "swipeArg",
  "position",
]);

export const RULE_CONTENT_FIELDS = [
  "activityIds",
  "action",
  "actionDelay",
  "matchTime",
  "actionMaximum",
  "actionCd",
  "forcedTime",
  "matchRoot",
  "resetMatch",
  "swipeArg",
] as const;

export const ACTION_PLAN_FIELDS = [
  "activityIds",
  "action",
  "actionDelay",
  "matchTime",
  "actionMaximum",
  "actionCd",
  "forcedTime",
  "matchRoot",
  "resetMatch",
  "swipeArg",
] as const;

export function unsupported(reason: string): { supported: false; reason: string } {
  return { supported: false, reason };
}
