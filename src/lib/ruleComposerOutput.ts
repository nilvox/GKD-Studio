/** Split from ruleComposer.ts — behavior preserved; public API is re-exported by ./ruleComposer. */
import JSON5 from "json5";
import type { AppRuleDraft, GlobalRuleGroup } from "../types/ruleDraft";
import type { ComposeStepResult } from "../types/ruleComposer";
import { compactSingletonMatches } from "./ruleDraft";

export type RuleOutputDepth = "app" | "group" | "rule";

/** 从同一份已验证草稿输出官方允许的三种层级，避免用户手工截取 JSON5。 */
export function stringifyRuleOutput(
  draft: AppRuleDraft,
  depth: RuleOutputDepth,
): string {
  if (depth === "group") {
    const group = draft.groups[0];
    return group ? JSON5.stringify(compactSingletonMatches(group), null, 2) : "";
  }
  if (depth === "rule") {
    const rule = draft.groups[0]?.rules[0];
    return rule ? JSON5.stringify(compactSingletonMatches(rule), null, 2) : "";
  }
  return JSON5.stringify(compactSingletonMatches(draft), null, 2);
}

/** 全局规则组输出：没有应用包名层级，app/group 均输出完整全局组，rule 输出首条规则。 */
export function stringifyGlobalRuleOutput(
  globalGroup: GlobalRuleGroup,
  depth: RuleOutputDepth,
): string {
  if (depth === "rule") {
    const rule = globalGroup.rules[0];
    return rule ? JSON5.stringify(compactSingletonMatches(rule), null, 2) : "";
  }
  return JSON5.stringify(compactSingletonMatches(globalGroup), null, 2);
}

/** preKeys 跨规则校验：引用存在、非自引用、无环。 */
export function validateComposePreKeys(draft: AppRuleDraft): string[] {
  const issues: string[] = [];
  const rules = draft.groups.flatMap((group) => group.rules);
  const keys = rules.map((rule) => rule.key);
  const keySet = new Set(keys);
  if (keySet.size !== keys.length) {
    issues.push("规则 key 存在重复，preKeys 无法可靠引用");
  }
  if (rules.length > 0 && (rules[0].preKeys?.length ?? 0) > 0) {
    issues.push("第一条规则不应设置 preKeys（前面没有可依赖的步骤）");
  }

  const graph = new Map<number, number[]>();
  for (const rule of rules) {
    const preKeys = rule.preKeys ?? [];
    for (const preKey of preKeys) {
      if (!Number.isInteger(preKey) || !keySet.has(preKey)) {
        issues.push(`规则 key=${rule.key} 的 preKeys 引用了不存在的 key=${String(preKey)}`);
      }
      if (preKey === rule.key) {
        issues.push(`规则 key=${rule.key} 的 preKeys 不能引用自身`);
      }
    }
    graph.set(rule.key, preKeys.filter((preKey) => preKey !== rule.key && keySet.has(preKey)));
  }

  const visiting = new Set<number>();
  const visited = new Set<number>();
  const visit = (key: number): boolean => {
    if (visiting.has(key)) return true;
    if (visited.has(key)) return false;
    visiting.add(key);
    for (const next of graph.get(key) ?? []) {
      if (visit(next)) return true;
    }
    visiting.delete(key);
    visited.add(key);
    return false;
  };
  for (const key of keys) {
    if (visit(key)) {
      issues.push("preKeys 引用成环，顺序执行无法成立");
      break;
    }
  }

  return issues;
}

/** 统一 JSON5 输出（单值 matches 压缩成字符串，与单步复制保持一致）。 */
export function stringifyComposeDraft(draft: AppRuleDraft): string {
  return JSON5.stringify(compactSingletonMatches(draft), null, 2);
}

/** 面板底部摘要用：每步命中的点击目标数。 */
export function composeStepHitCount(step: ComposeStepResult): number | null {
  return step.validation?.hitCount ?? null;
}
