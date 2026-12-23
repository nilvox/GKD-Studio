/** Split from riskScoring.ts — behavior preserved; public API is re-exported by ./riskScoring. */
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { RiskBreakdown, RiskItem, RuleDraft, SelectorPlan, SelectorValidation } from "../types/ruleDraft";
import { addActivityScore, addAnonymousAnchorScore, addBoundsScore, addClickableScore, addDynamicCountdownScore, addHitCountScore, addTextRiskScore } from "./riskScoringFeatures";
import { addAdContextScore, addAdSdkOverlayScore, addAdSdkSignatureScore, addComplexityScore, addParentRiskScore, addSwipeGuardrailScore } from "./riskScoringFeaturesAd";

/** 评分入口：从基准分开始，累计各维度加减分 → RiskBreakdown。不改变候选结构，只产出打分。 */
export function scoreCandidate(input: {
  baseScore: number;
  snapshot: ParsedGkdSnapshot;
  plan: SelectorPlan;
  rule: RuleDraft;
  validation: SelectorValidation;
  allowNoActivityIds?: boolean;
}): RiskBreakdown {
  const { baseScore, snapshot, plan, rule, validation, allowNoActivityIds } =
    input;
  const items: RiskItem[] = [
    {
      label: "基础策略",
      value: baseScore,
      reason: "来自 selector 策略优先级",
    },
  ];

  if (validation.status && validation.status !== "satisfied") {
    items.push({
      label: "规则不可执行",
      value: -100,
      reason: "必需条件不满足、结果不完整或包含非法选择器",
    });
  }

  const target = validation.clickNodes[0] ?? null;
  addHitCountScore(items, validation.hitCount);
  addActivityScore(items, rule.activityIds, Boolean(allowNoActivityIds));
  addBoundsScore(items, snapshot, target, rule);
  addClickableScore(items, target, rule.action);
  addTextRiskScore(items, validation.clickNodes, plan, rule.action);
  addAnonymousAnchorScore(items, plan);
  addDynamicCountdownScore(items, plan);
  addAdSdkOverlayScore(items, validation.clickNodes, rule.action);
  addAdSdkSignatureScore(items, validation.clickNodes);
  addAdContextScore(items, snapshot, validation.clickNodes, rule.action);
  addParentRiskScore(items, snapshot, plan, validation);
  addComplexityScore(items, plan);
  addSwipeGuardrailScore(items, snapshot, rule, validation);

  if (rule.action === "swipe") {
    for (let i = 0; i < items.length; i += 1) {
      if (items[i].reason.indexOf("点击目标") !== -1) {
        items[i].reason = items[i].reason.split("点击目标").join("触发节点");
      }
    }
  }

  const positiveScore = items
    .filter((item) => item.value > 0)
    .reduce((sum, item) => sum + item.value, 0);
  const penaltyScore = items
    .filter((item) => item.value < 0)
    .reduce((sum, item) => sum + item.value, 0);
  const cappedPositiveScore = Math.min(100, positiveScore);
  const finalScore = Math.max(
    0,
    Math.min(100, Math.round(cappedPositiveScore + penaltyScore)),
  );

  return {
    finalScore,
    level: finalScore >= 85 ? "low" : finalScore >= 70 ? "medium" : "high",
    items,
    positiveScore,
    cappedPositiveScore,
    penaltyScore,
  };
}
