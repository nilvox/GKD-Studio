/** Split from aiModel.ts — preserve behavior; public exports are re-exported by ../aiModel. */
import type { GkdSwipeArg, RuleDraft } from "../types/ruleDraft";
import type { AiRuleCandidate } from "../types/aiRuleCandidate";
import { AppRuleGroup, CandidateSwipeSummary } from "./aiModelTypes";

/** 规则的有效动作：规则级优先，未写时继承规则组级。 */
export function effectiveRuleAction(group: AppRuleGroup, rule: RuleDraft): string | undefined {
  return rule.action !== undefined ? rule.action : group.action;
}

/** 规则的有效 swipeArg：规则级优先，未写时继承规则组级。 */
export function effectiveRuleSwipeArg(
  group: AppRuleGroup,
  rule: RuleDraft,
): GkdSwipeArg | undefined {
  return rule.swipeArg !== undefined ? rule.swipeArg : group.swipeArg;
}

export function isSwipeRuleCandidate(group: AppRuleGroup, rule: RuleDraft): boolean {
  if (effectiveRuleAction(group, rule) === "swipe") return true;
  return effectiveRuleSwipeArg(group, rule) !== undefined;
}

/** 候选是否包含至少一条滑动规则（用于条件注入滑动契约/系统提示词）。 */
export function candidateHasSwipeRule(candidate: AiRuleCandidate): boolean {
  return candidate.app.groups.some((group) =>
    group.rules.some((rule) => isSwipeRuleCandidate(group, rule)),
  );
}

/** 判断一段 prompt 文本是否包含滑动规则标识（action: swipe 或 swipeArg 契约）。 */
export function promptLooksLikeSwipe(text: string): boolean {
  return /action\s*[:=]\s*["']?swipe\b/i.test(text) || text.includes("swipeArg");
}

/** 抽取候选中所有滑动规则的有效 action / swipeArg / actionCd / actionDelay 摘要。 */
export function collectCandidateSwipeSummaries(
  candidate: AiRuleCandidate,
): CandidateSwipeSummary[] {
  const summaries: CandidateSwipeSummary[] = [];
  for (const group of candidate.app.groups) {
    for (const rule of group.rules) {
      if (!isSwipeRuleCandidate(group, rule)) continue;
      const swipeArg = effectiveRuleSwipeArg(group, rule);
      if (!swipeArg) continue;
      const actionCd: number | null =
        rule.actionCd ??
        (rule as { cd?: number }).cd ??
        (group as { actionCd?: number }).actionCd ??
        null;
      const actionDelay: number | null =
        rule.actionDelay ??
        (rule as { delay?: number }).delay ??
        (group as { actionDelay?: number }).actionDelay ??
        null;
      summaries.push({
        action: effectiveRuleAction(group, rule) ?? "swipe",
        swipeArg,
        actionCd,
        actionDelay,
      });
    }
  }
  return summaries;
}

export function findPrimarySwipeRuleIndex(
  candidate: AiRuleCandidate,
): { groupIndex: number; ruleIndex: number } | null {
  for (let g = 0; g < candidate.app.groups.length; g += 1) {
    const group = candidate.app.groups[g];
    for (let r = 0; r < group.rules.length; r += 1) {
      if (isSwipeRuleCandidate(group, group.rules[r])) {
        return { groupIndex: g, ruleIndex: r };
      }
    }
  }
  if (candidate.app.groups.length > 0 && candidate.app.groups[0].rules.length > 0) {
    return { groupIndex: 0, ruleIndex: 0 };
  }
  return null;
}

/**
 * 纯函数：在不改动 matches 的前提下，把候选主滑动规则的 action 置为 "swipe"、
 * swipeArg 更新为 nextSwipeArg 并移除 position，同时保留原轨迹 originalSwipeArg 以便恢复。
 */
export function overrideAiCandidateSwipeArg(
  candidate: AiRuleCandidate,
  nextSwipeArg: GkdSwipeArg,
): AiRuleCandidate {
  const target = findPrimarySwipeRuleIndex(candidate);
  if (!target) return candidate;
  const group = candidate.app.groups[target.groupIndex];
  const originalRule = group.rules[target.ruleIndex];
  const previousSwipeArg =
    originalRule.swipeArg !== undefined
      ? originalRule.swipeArg
      : group.swipeArg !== undefined
        ? group.swipeArg
        : undefined;

  const nextGroups = candidate.app.groups.map((grp, gIdx) => {
    if (gIdx !== target.groupIndex) return grp;
    return {
      ...grp,
      rules: grp.rules.map((rule, rIdx) => {
        if (rIdx !== target.ruleIndex) return rule;
        const nextRule: RuleDraft = {
          ...rule,
          action: "swipe",
          swipeArg: nextSwipeArg,
        };
        delete nextRule.position;
        return nextRule;
      }),
    };
  });

  return {
    ...candidate,
    app: { ...candidate.app, groups: nextGroups },
    originalSwipeArg: candidate.originalSwipeArg ?? previousSwipeArg,
  };
}

/**
 * 纯函数：把候选主滑动规则恢复为 AI 原始轨迹（若存在 originalSwipeArg）。
 * 保留 matches 与其它字段不变，仅在无原始轨迹时原样返回。
 */
export function restoreAiCandidateSwipeArg(candidate: AiRuleCandidate): AiRuleCandidate {
  if (!candidate.originalSwipeArg) return candidate;
  const target = findPrimarySwipeRuleIndex(candidate);
  if (!target) return candidate;
  const originalSwipeArg = candidate.originalSwipeArg;
  const nextGroups = candidate.app.groups.map((grp, gIdx) => {
    if (gIdx !== target.groupIndex) return grp;
    return {
      ...grp,
      rules: grp.rules.map((rule, rIdx) => {
        if (rIdx !== target.ruleIndex) return rule;
        return { ...rule, action: "swipe", swipeArg: originalSwipeArg };
      }),
    };
  });
  return { ...candidate, app: { ...candidate.app, groups: nextGroups } };
}
