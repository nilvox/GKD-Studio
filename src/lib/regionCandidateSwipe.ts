/** Split from regionCandidates.ts — behavior preserved; public API is re-exported by ./regionCandidates. */
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { RuleSettings, SelectorCandidate } from "../types/ruleDraft";
import { scoreCandidate } from "./riskScoring";
import { serializePlan } from "./selectorSerialize";
import { evaluateSwipeGuardrails, resolveSwipeDraftToArg } from "./swipeGuardrails";

export function isSwipeRiskNote(note: string): boolean {
  return (
    note.startsWith("滑动硬阻断：") ||
    note.startsWith("滑动风险：") ||
    note.startsWith("滑动草稿尚不完整")
  );
}

/**
 * 仅滑动草稿（方向/基准/坐标/时长）变化时，以 O(N) 轻量更新已有候选的 swipeArg、风险说明与评分，
 * 避免重跑全树 GKD selector 匹配导致切方向、切基准或拖圆点时主线程卡顿。
 */
export function reapplySwipeDraftToCandidates({
  candidates,
  snapshot,
  ruleSettings,
}: {
  candidates: SelectorCandidate[];
  snapshot: ParsedGkdSnapshot;
  ruleSettings: RuleSettings;
}): SelectorCandidate[] {
  if (ruleSettings.action !== "swipe" || candidates.length === 0) {
    return candidates.slice();
  }
  const resolved = resolveSwipeDraftToArg(ruleSettings.swipeDraft);
  const allowNoActivityIds =
    ruleSettings.matchTime !== null &&
    ruleSettings.matchTime <= 8000 &&
    ruleSettings.actionMaximum === 1;
  const trimmedActivityIds = ruleSettings.activityIds.trim();
  const invalidDraftNote = resolved.ok
    ? null
    : `滑动草稿尚不完整，暂不生成 swipeArg：${Object.keys(resolved.errors)
        .map((key) => `${key}：${resolved.errors[key]}`)
        .join("；")}`;

  return candidates.map((candidate) => {
    const baseRiskNotes = candidate.actionPlan.riskNotes.filter(
      (note) => !isSwipeRiskNote(note),
    );
    const nextRiskNotes = baseRiskNotes.slice();
    if (resolved.ok) {
      const targetNode = candidate.validation.clickNodes[0] ?? null;
      const report = evaluateSwipeGuardrails({
        swipeArg: resolved.swipeArg,
        snapshot,
        triggerNode: targetNode,
        rule: {
          matches: candidate.rule.matches.length > 0
            ? candidate.rule.matches
            : serializePlan(candidate.plan),
          activityIds: trimmedActivityIds ? ruleSettings.activityIds : undefined,
          matchTime: ruleSettings.matchTime ?? undefined,
          actionMaximum: ruleSettings.actionMaximum ?? undefined,
          actionCd: ruleSettings.actionCd ?? undefined,
        },
      });
      for (let i = 0; i < report.hardErrors.length; i += 1) {
        nextRiskNotes.push(`滑动硬阻断：${report.hardErrors[i]}`);
      }
      for (let i = 0; i < report.softWarnings.length; i += 1) {
        const warning = report.softWarnings[i];
        nextRiskNotes.push(`滑动风险：${warning.label}（${warning.reason}）`);
      }
    } else if (invalidDraftNote) {
      nextRiskNotes.push(invalidDraftNote);
    }

    const nextActionPlan = {
      ...candidate.actionPlan,
      action: "swipe",
      riskNotes: nextRiskNotes,
    };
    if (resolved.ok) {
      nextActionPlan.swipeArg = resolved.swipeArg;
    } else {
      delete nextActionPlan.swipeArg;
    }

    const nextRule = {
      ...candidate.rule,
      action: "swipe",
    };
    if (resolved.ok) {
      nextRule.swipeArg = resolved.swipeArg;
    } else {
      delete nextRule.swipeArg;
    }
    delete nextRule.position;

    const nextRisk = scoreCandidate({
      baseScore: candidate.baseScore,
      snapshot,
      plan: candidate.plan,
      rule: nextRule,
      validation: candidate.validation,
      allowNoActivityIds,
    });

    return {
      ...candidate,
      actionPlan: nextActionPlan,
      rule: nextRule,
      risk: nextRisk,
      riskNotes: nextRiskNotes,
    };
  });
}
