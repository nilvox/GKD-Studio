/** Split from conditionEditor.ts — behavior preserved; public API is re-exported by ./conditionEditor. */
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { SelectorCondition, SelectorOperator, SelectorPlan, SimpleSelector } from "../types/ruleDraft";
import { normalizeSwipeArgForCompare } from "./swipeExpression";
import { ConditionEditorCondition, ConditionEditorDraft, ConditionEditorSelector, EditableOperator, createConditionRowId, unsupported } from "./conditionEditorTypes";

export function draftFromPlan(
  plan: SelectorPlan,
): { supported: true; draft: ConditionEditorDraft } | { supported: false; reason: string } {
  switch (plan.kind) {
    case "simple": {
      const target = targetFromSimple(plan.selector);
      return target.supported
        ? { supported: true, draft: { target: target.selector, relation: { kind: "none" } } }
        : target;
    }
    case "parentChild": {
      const target = targetFromSimple(
        plan.clickTarget === "parent" ? plan.parent : plan.child,
      );
      const context = selectorFromSimple(
        plan.clickTarget === "parent" ? plan.child : plan.parent,
      );
      if (!target.supported) return target;
      if (!context) return unsupported("父子上下文的操作符不能由条件表单完整表示。");
      return {
        supported: true,
        draft: {
          target: target.selector,
          relation: {
            kind: "parentChild",
            contextRole: plan.clickTarget === "parent" ? "child" : "parent",
            context,
          },
        },
      };
    }
    case "sibling": {
      const target = targetFromSimple(plan.target);
      const context = selectorFromSimple(plan.neighbor);
      if (!target.supported) return target;
      if (!context) return unsupported("相邻上下文的操作符不能由条件表单完整表示。");
      if (!isEditableDistance(plan.distance)) {
        return unsupported("相邻距离只能是固定相邻 +1/-1。");
      }
      return {
        supported: true,
        draft: {
          target: target.selector,
          relation: {
            kind: "adjacent",
            contextPosition: plan.relation === "next" ? "after" : "before",
            context,
          },
        },
      };
    }
    case "contextSibling": {
      const target = targetFromSimple(plan.target);
      const context = selectorFromSimple(plan.context);
      if (!target.supported) return target;
      if (!context) return unsupported("相邻上下文的操作符不能由条件表单完整表示。");
      if (!isEditableDistance(plan.distance)) {
        return unsupported("相邻距离只能是固定相邻 +1/-1。");
      }
      return {
        supported: true,
        draft: {
          target: target.selector,
          relation: {
            kind: "adjacent",
            contextPosition: plan.relation === "next" ? "before" : "after",
            context,
          },
        },
      };
    }
    case "matchesChain":
      return unsupported("多段默认点击目标链不能无损简化成一组 AND 条件。");
    case "ancestorDescendant":
      return unsupported("任意深度祖先关系不能由单一父子上下文完整表示。");
    case "expression":
      return unsupported("完整选择器计划请使用完整选择器编辑器。");
  }
}

export function targetFromSimple(
  selector: SimpleSelector,
): { supported: true; selector: ConditionEditorSelector } | { supported: false; reason: string } {
  const parsed = selectorFromSimple(selector);
  if (parsed) return { supported: true, selector: parsed };
  const condition = selector.conditions.find((item) => !isSupportedCondition(item));
  return {
    supported: false,
    reason: condition
      ? `目标条件 ${condition.attr} ${condition.op} 不能由表单表示。`
      : "目标条件含表单不可编辑的 @ 点击标记。",
  };
}

export function selectorFromSimple(selector: SimpleSelector): ConditionEditorSelector | null {
  if (selector.at) return null;
  const conditions: ConditionEditorCondition[] = [];
  let clickable = false;
  let visibleToUser = false;
  for (const condition of selector.conditions) {
    if (
      (condition.attr === "text" ||
        condition.attr === "desc" ||
        condition.attr === "id" ||
        condition.attr === "vid") &&
      isEditableStringOperator(condition.op) &&
      typeof condition.value === "string"
    ) {
      conditions.push({
        id: createConditionRowId(),
        attr: condition.attr,
        op: condition.op,
        value: condition.value,
      });
      continue;
    }
    if (
      (condition.attr === "clickable" || condition.attr === "visibleToUser") &&
      condition.op === "eq" &&
      condition.value === true
    ) {
      if (condition.attr === "clickable") clickable = true;
      else visibleToUser = true;
      continue;
    }
    return null;
  }
  return {
    typeName: selector.typeName ?? "",
    conditions,
    clickable,
    visibleToUser,
  };
}

export function normalizeDraft(input: ConditionEditorDraft, allowCountdownContains: boolean): {
  draft: ConditionEditorDraft;
  notes: string[];
  countdownSuggestions: string[];
} {
  const notes: string[] = [];
  const countdownSuggestions: string[] = [];
  const target = normalizeSelector(
    input.target,
    notes,
    allowCountdownContains,
    countdownSuggestions,
  );
  let relation = input.relation;
  if (relation.kind !== "none") {
    relation = {
      ...relation,
      context: normalizeSelector(
        relation.context,
        notes,
        allowCountdownContains,
        countdownSuggestions,
      ),
    };
  }
  return { draft: { target, relation }, notes, countdownSuggestions };
}

export function normalizeSelector(
  input: ConditionEditorSelector,
  notes: string[],
  allowCountdownContains: boolean,
  countdownSuggestions: string[],
): ConditionEditorSelector {
  return {
    typeName: input.typeName.trim(),
    clickable: input.clickable,
    visibleToUser: input.visibleToUser,
    conditions: input.conditions.map((condition) => {
      const countdown = countdownPattern(condition.value);
      if (condition.attr === "text" && condition.op === "eq" && countdown) {
        if (allowCountdownContains) {
          notes.push('倒计时文本已改为包含“跳过”，避免锁定秒数。');
          return { ...condition, attr: "text", op: "contains", value: countdown };
        }
        countdownSuggestions.push(condition.value.trim());
        notes.push('检测到倒计时精确文本；如要避免锁定秒数，请点击“改为包含匹配”后再应用。');
        return { ...condition, value: condition.value };
      }
      return { ...condition, value: condition.value };
    }),
  };
}

export function planFromDraft(
  draft: ConditionEditorDraft,
): { plan: SelectorPlan | null; reason?: string } {
  const target = simpleFromDraft(draft.target);
  if (!target) return { plan: null, reason: "目标条件不能为空，且只能使用文字、描述、ID 或类型等支持的值。" };
  if (!draft.relation || draft.relation.kind === "none") {
    return { plan: { kind: "simple", selector: target } };
  }
  const context = simpleFromDraft(draft.relation.context);
  if (!context) return { plan: null, reason: "上下文条件不能为空或不完整。" };
  if (draft.relation.kind === "parentChild") {
    return draft.relation.contextRole === "parent"
      ? {
          plan: {
            kind: "parentChild",
            parent: context,
            child: target,
            clickTarget: "child",
          },
        }
      : {
          plan: {
            kind: "parentChild",
            parent: target,
            child: context,
            clickTarget: "parent",
          },
        };
  }
  return draft.relation.contextPosition === "before"
    ? {
        plan: {
          kind: "contextSibling",
          context,
          target,
          relation: "next",
          distance: 1,
        },
      }
    : {
        plan: {
          kind: "contextSibling",
          context,
          target,
          relation: "previous",
          distance: 1,
        },
      };
}

export function simpleFromDraft(selector: ConditionEditorSelector): SimpleSelector | null {
  const conditions: SelectorCondition[] = selector.conditions.map((condition) => ({
    attr: condition.attr,
    op: condition.op as SelectorOperator,
    value: condition.value,
  }));
  if (selector.clickable) {
    conditions.push({ attr: "clickable", op: "eq", value: true });
  }
  if (selector.visibleToUser) {
    conditions.push({ attr: "visibleToUser", op: "eq", value: true });
  }
  if (!conditions.length && !selector.typeName.trim()) return null;
  return {
    ...(selector.typeName.trim() ? { typeName: selector.typeName.trim() } : {}),
    conditions,
  };
}

export function isEditableDistance(distance: number | number[] | "n"): boolean {
  return distance === 1;
}

export function isSupportedCondition(condition: SelectorCondition): boolean {
  return (
    ((condition.attr === "text" ||
      condition.attr === "desc" ||
      condition.attr === "id" ||
      condition.attr === "vid") &&
      isEditableStringOperator(condition.op) &&
      typeof condition.value === "string") ||
    ((condition.attr === "clickable" || condition.attr === "visibleToUser") &&
      condition.op === "eq" &&
      condition.value === true)
  );
}

export function isEditableStringOperator(
  op: SelectorOperator,
): op is EditableOperator {
  return (
    op === "eq" ||
    op === "contains" ||
    op === "startsWith" ||
    op === "endsWith" ||
    op === "matches"
  );
}

export function shortTypeName(node: NormalizedSnapshotNode): string {
  const short = node.attr.name.slice(node.attr.name.lastIndexOf(".") + 1);
  return !short || short === "View" ? "" : short;
}

export function countdownPattern(value: string): string | null {
  const text = value.trim();
  if (
    /^跳过\s*\d+\s*s?$/i.test(text) ||
    /^\d+\s*s?\s*后?\s*跳过$/i.test(text) ||
    /^skip\s*\d+\s*s?$/i.test(text) ||
    /^\d+\s*s?\s*skip$/i.test(text)
  ) {
    return /skip/i.test(text) ? "Skip" : "跳过";
  }
  return null;
}

export function sameStrings(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

export function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return sameStrings(a.map(String), b.map(String));
  if (
    a !== null &&
    b !== null &&
    typeof a === "object" &&
    typeof b === "object" &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    return (
      JSON.stringify(normalizeSwipeArgForCompare(a)) ===
      JSON.stringify(normalizeSwipeArgForCompare(b))
    );
  }
  return a === b;
}
