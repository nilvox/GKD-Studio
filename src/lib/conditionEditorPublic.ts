/** Split from conditionEditor.ts — behavior preserved; public API is re-exported by ./conditionEditor. */
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { RuleDraft, SelectorCandidate, SelectorPlan } from "../types/ruleDraft";
import { scoreCandidate } from "./riskScoring";
import { canSelectorFastQuery, validateGkdSelectorSyntax } from "./selectorAdapter";
import { validateAppRuleAgainstSnapshot } from "./selectorMatcher";
import { serializePlan } from "./selectorSerialize";
import { ACTION_PLAN_FIELDS, ConditionEditorCondition, ConditionEditorDraft, ConditionEditorModel, ConditionEditorResult, ConditionEditorSelector, RULE_CONTENT_FIELDS, RULE_FIELDS, RULE_PASSTHROUGH_FIELDS, createConditionRowId, unsupported } from "./conditionEditorTypes";
import { TYPE_NAME_PATTERN, actionPlanFromRule, executionValueSupported, preservedActionPlanFields, preservedRuleFields, preservedRuleFieldsForPlan, selectorContainsField, selectorParts, shortHash } from "./conditionEditorRulePreserve";
import { draftFromPlan, normalizeDraft, planFromDraft, sameStrings, sameValue, shortTypeName } from "./conditionEditorDraft";

/**
 * 只有整条 typed plan 和会进入交付规则的条件字段都能由表单完整恢复时，
 * 才返回可编辑草稿；否则调用方必须保留原 JSON。
 */
export function createConditionEditorModel(
  candidate: SelectorCandidate,
): ConditionEditorModel {
  const unsupportedRuleField = Object.keys(candidate.rule).find(
    (key) => !RULE_FIELDS.has(key),
  );
  if (unsupportedRuleField) {
    return unsupported(
      `规则字段 ${unsupportedRuleField} 不能由条件表单完整表示。`,
    );
  }
  const invalidExecutionField = [...RULE_PASSTHROUGH_FIELDS].find((field) =>
    !executionValueSupported(field, candidate.rule[field]),
  );
  if (invalidExecutionField) {
    return unsupported(`执行字段 ${invalidExecutionField} 的值不能由条件界面完整表示。`);
  }

  const serialized = serializePlan(candidate.plan);
  if (!sameStrings(serialized, candidate.rule.matches)) {
    return unsupported("候选 plan 与 rule.matches 不一致，不能安全反解。");
  }

  for (const field of RULE_CONTENT_FIELDS) {
    if (!sameValue(candidate.rule[field], candidate.actionPlan[field])) {
      return unsupported(
        `规则的 ${field} 与动作计划不一致，不能确定编辑后应保留哪一份。`,
      );
    }
  }

  for (const field of ACTION_PLAN_FIELDS) {
    if (!sameValue(candidate.rule[field], candidate.actionPlan[field])) {
      return unsupported(`动作字段 ${field} 不能被条件表单完整保留。`);
    }
  }

  const planDraft = draftFromPlan(candidate.plan);
  if (!planDraft.supported) return planDraft;

  const editableSelectors = selectorParts(planDraft.draft);
  const passthroughField = Object.keys(candidate.rule).find(
    (key) =>
      !RULE_PASSTHROUGH_FIELDS.has(key as keyof RuleDraft) &&
      key !== "matches" &&
      key !== "key" &&
      key !== "name" &&
      !editableSelectors.some((selector) => selectorContainsField(selector, key)),
  );
  if (passthroughField) {
    return unsupported(`规则字段 ${passthroughField} 不能由条件表单完整表示。`);
  }

  const rulePlanCount = candidate.rule.matches.length;
  if (rulePlanCount !== serialized.length) {
    return unsupported("规则包含无法定位到 typed plan 的匹配条件。");
  }

  return {
    supported: true,
    draft: planDraft.draft,
    readOnlyRuleFields: preservedRuleFields(candidate),
  };
}

/** 从快照节点提取表单可编辑的基本条件，作为新上下文。 */
export function selectorFromSnapshotNode(
  node: NormalizedSnapshotNode,
): ConditionEditorSelector {
  const conditions: ConditionEditorCondition[] = [];
  for (const attr of ["text", "desc", "id", "vid"] as const) {
    const value = node.attr[attr];
    if (value) conditions.push({ id: createConditionRowId(), attr, op: "eq", value });
  }
  return {
    typeName: shortTypeName(node),
    conditions,
    clickable: node.attr.clickable,
    visibleToUser: false,
  };
}

/**
 * 从表单重建候选。匹配条件必须重新通过官方规则层验证；零命中或其他不满足
 * 状态不会成为可应用候选，但仍返回验证结果供界面解释。
 */
export function applyConditionEditorDraft(input: {
  snapshot: ParsedGkdSnapshot;
  candidate: SelectorCandidate;
  draft: ConditionEditorDraft;
  allowCountdownContains?: boolean;
}): ConditionEditorResult {
  const { snapshot, candidate, draft, allowCountdownContains = false } = input;
  const model = createConditionEditorModel(candidate);
  if (!model.supported) {
    return {
      candidate: null,
      validation: null,
      error: `原候选不支持可视化编辑：${model.reason}`,
    };
  }

  const normalized = normalizeDraft(draft, allowCountdownContains);
  const invalidType = selectorParts(normalized.draft).find(
    (selector) => {
      const typeName = selector.typeName.trim();
      return Boolean(typeName) && !TYPE_NAME_PATTERN.test(typeName);
    },
  );
  if (invalidType) {
    return {
      candidate: null,
      validation: null,
      error: "类型只能填写 TextView、android.widget.TextView 这类标识符。",
    };
  }
  const planResult = planFromDraft(normalized.draft);
  if (!planResult.plan) {
    return { candidate: null, validation: null, error: planResult.reason };
  }

  const plan = planResult.plan;
  const matches = serializePlan(plan);
  const allFastQuery = matches.length > 0 && matches.every(canSelectorFastQuery);
  const rule: RuleDraft = { ...candidate.rule, matches };
  const extraNotes: string[] = [];
  if (rule.fastQuery === true && !allFastQuery) {
    delete rule.fastQuery;
    extraNotes.push(
      "当前选择器不支持 fastQuery（如纯正则匹配），已自动关闭 fastQuery；如需保留 fastQuery，建议改用「开头是 / 结尾是」或搭配稳定 vid/id。",
    );
  }

  const validation = validateAppRuleAgainstSnapshot(snapshot, {
    id: snapshot.appId,
    name: snapshot.appInfo?.name ?? snapshot.appId,
    groups: [{ key: 0, name: "condition-editor", rules: [rule] }],
  })[0];
  const canApply = validation.status === "satisfied" && validation.hitCount > 0;

  const actionPlan = actionPlanFromRule(rule, candidate.actionPlan);
  const risk = scoreCandidate({
    baseScore: candidate.baseScore,
    snapshot,
    plan,
    rule,
    validation,
    allowNoActivityIds: Boolean(
      rule.actionMaximum === 1 && (rule.matchTime ?? 0) <= 10000,
    ),
  });
  const content = JSON.stringify({ plan, rule, actionPlan });
  const allNormalizations = [...normalized.notes, ...extraNotes];
  const debugReasons = [
    ...candidate.debugReasons.filter((reason) => !reason.startsWith("matches: ")),
    `matches: ${matches.join(" && ")}`,
    ...allNormalizations,
  ];
  const readOnlyRuleFields = preservedRuleFieldsForPlan(candidate, plan);
  const previewCandidate: SelectorCandidate = {
      ...candidate,
      id: `${candidate.id}-edited-${shortHash(content)}`,
      plan,
      rule,
      actionPlan,
      validation,
      risk,
      riskNotes: [
        ...candidate.riskNotes,
        ...(readOnlyRuleFields.length > 0
          ? [`执行字段由高级 JSON 保留：${readOnlyRuleFields.join("、")}`]
          : []),
      ],
      debugReasons,
  };
  return {
    candidate: canApply ? previewCandidate : null,
    previewCandidate,
    validation,
    ...(normalized.countdownSuggestions.length > 0
      ? { countdownSuggestions: normalized.countdownSuggestions }
      : {}),
    ...(!canApply ? { error: validation.diagnostics?.[0] || "当前规则没有点击目标，不能应用。" } : {}),
    preservedRuleFields: readOnlyRuleFields,
    preservedActionPlanFields: preservedActionPlanFields(candidate),
    ...(allNormalizations.length > 0 ? { normalizations: allNormalizations } : {}),
  };
}

/**
 * 完整选择器编辑器应用入口：不把官方 AST 压回简单表单，
 * 用 expression plan 保存源码并继续走同一套官方校验/候选评分。
 */
export function applySelectorExpressionDraft(input: {
  snapshot: ParsedGkdSnapshot;
  candidate: SelectorCandidate;
  sources: string[];
}): ConditionEditorResult {
  const { snapshot, candidate } = input;
  const sources = input.sources.map((source) => source.trim());
  if (sources.length === 0 || sources.some((source) => !source)) {
    return {
      candidate: null,
      validation: null,
      error: "至少需要一条非空选择器。",
    };
  }
  const syntaxErrors = sources
    .map((source, index) => {
      const error = validateGkdSelectorSyntax(source);
      return error ? `第 ${index + 1} 条选择器语法错误：${error}` : "";
    })
    .filter(Boolean);
  if (syntaxErrors.length > 0) {
    return { candidate: null, validation: null, error: syntaxErrors.join("；") };
  }

  const plan: SelectorPlan = { kind: "expression", sources: [...sources] };
  const matches = [...sources];
  const allFastQuery = matches.every(canSelectorFastQuery);
  const rule: RuleDraft = { ...candidate.rule, matches };
  const extraNotes: string[] = [];
  if (rule.fastQuery === true && !allFastQuery) {
    delete rule.fastQuery;
    extraNotes.push("当前选择器不支持 fastQuery，已自动关闭 fastQuery。");
  }
  const validation = validateAppRuleAgainstSnapshot(snapshot, {
    id: snapshot.appId,
    name: snapshot.appInfo?.name ?? snapshot.appId,
    groups: [{ key: 0, name: "selector-editor", rules: [rule] }],
  })[0];
  const canApply = validation.status === "satisfied" && validation.hitCount > 0;
  const actionPlan = actionPlanFromRule(rule, candidate.actionPlan);
  const risk = scoreCandidate({
    baseScore: candidate.baseScore,
    snapshot,
    plan,
    rule,
    validation,
    allowNoActivityIds: Boolean(
      rule.actionMaximum === 1 && (rule.matchTime ?? 0) <= 10000,
    ),
  });
  const content = JSON.stringify({ plan, rule, actionPlan });
  const debugReasons = [
    ...candidate.debugReasons.filter((reason) => !reason.startsWith("matches: ")),
    `matches: ${matches.join(" && ")}`,
    ...extraNotes,
  ];
  const preserved = preservedRuleFields(candidate);
  const previewCandidate: SelectorCandidate = {
    ...candidate,
    id: `${candidate.id}-edited-${shortHash(content)}`,
    plan,
    rule,
    actionPlan,
    validation,
    risk,
    riskNotes: [
      ...candidate.riskNotes,
      ...(preserved.length > 0
        ? [`执行字段保持不变：${preserved.join("、")}`]
        : []),
    ],
    debugReasons,
  };
  return {
    candidate: canApply ? previewCandidate : null,
    previewCandidate,
    validation,
    ...(canApply
      ? {}
      : { error: validation.diagnostics?.[0] || "当前规则没有点击目标，不能应用。" }),
    preservedRuleFields: preserved,
    preservedActionPlanFields: preservedActionPlanFields(candidate),
    ...(extraNotes.length > 0 ? { normalizations: extraNotes } : {}),
  };
}
