/** Split from riskScoring.ts — behavior preserved; public API is re-exported by ./riskScoring. */
import { matchAdSdkSkipSignal } from "../data/adSdkSignatures";
import { nodeArea } from "../types/gkdSnapshot";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { RiskItem, RuleDraft, SelectorPlan, SelectorValidation } from "../types/ruleDraft";
import { evaluateSwipeGuardrails } from "./swipeGuardrails";
import { hasAdAncestor, isAdSdkOverlayTarget, isLargeAdHotArea, isSkipOrCloseNode } from "./riskScoringDetect";

export function addAdSdkOverlayScore(
  items: RiskItem[],
  clickNodes: NormalizedSnapshotNode[],
  action?: string,
): void {
  // 滑动划走不会打开广告详情，豁免遮罩/热区的点击误触重罚。
  if (action === "swipe") return;
  if (!clickNodes.some((node) => isAdSdkOverlayTarget(node))) return;

  items.push({
    label: "广告遮罩热区",
    value: -90,
    reason: "最终点击目标像广告 SDK 遮罩/热区，可能打开广告详情",
  });
}

export function addAdSdkSignatureScore(
  items: RiskItem[],
  clickNodes: NormalizedSnapshotNode[],
): void {
  const target = clickNodes[0] ?? null;
  if (!target) return;
  // 广告遮罩/热区不是跳过按钮，交给 addAdSdkOverlayScore 扣分，不在这里加分。
  if (clickNodes.some((node) => isAdSdkOverlayTarget(node))) return;
  const match = matchAdSdkSkipSignal(target);
  if (!match) return;
  items.push({
    label: `${match.sdk.label}跳过控件`,
    value: 12,
    reason: `命中 ${match.sdk.label} SDK 的跳过控件特征 ${match.signal}`,
  });
}

export function addAdContextScore(
  items: RiskItem[],
  snapshot: ParsedGkdSnapshot,
  clickNodes: NormalizedSnapshotNode[],
  action?: string,
): void {
  const target = clickNodes[0] ?? null;
  if (!target) return;

  // 滑动规则豁免大广告热区 -90 重罚（划走不等于点进广告）。
  if (action !== "swipe" && clickNodes.some((node) => isLargeAdHotArea(snapshot, node))) {
    items.push({
      label: "广告热区",
      value: -90,
      reason:
        clickNodes.length > 1
          ? "命中集合中包含广告热区或整屏广告容器"
          : "最终点击目标像广告热区或整屏广告容器",
    });
    return;
  }

  if (hasAdAncestor(snapshot, target) && isSkipOrCloseNode(target)) {
    items.push({
      label: "广告容器上下文",
      value: 8,
      reason: "目标位于广告容器内，且具有跳过/关闭语义",
    });
  }
}

export function addParentRiskScore(
  items: RiskItem[],
  snapshot: ParsedGkdSnapshot,
  plan: SelectorPlan,
  validation: SelectorValidation,
): void {
  if (plan.kind !== "parentChild" || plan.clickTarget !== "parent") return;

  const parent = validation.clickNodes[0];
  const child = validation.supportNodes[0];
  if (!parent || !child) return;

  const screenArea = snapshot.screenWidth * snapshot.screenHeight;
  const parentRatio = screenArea > 0 ? nodeArea(parent.attr) / screenArea : 1;
  const childArea = Math.max(1, nodeArea(child.attr));
  const areaRatio = nodeArea(parent.attr) / childArea;

  if (parentRatio > 0.35 || (areaRatio > 6 && parentRatio > 0.2)) {
    items.push({
      label: "父节点过大",
      value: -20,
      reason: "@ 抬升后的父节点点击区域偏大",
    });
  }
}

export function addComplexityScore(items: RiskItem[], plan: SelectorPlan): void {
  if (plan.kind === "simple") return;

  const value = plan.kind === "matchesChain" ? 6 : -4;
  items.push({
    label: "结构复杂度",
    value,
    reason:
      plan.kind === "matchesChain"
        ? "上下文链降低泛化短词风险"
        : "使用了一跳结构关系，需要验证",
  });
}

export function addSwipeGuardrailScore(
  items: RiskItem[],
  snapshot: ParsedGkdSnapshot,
  rule: RuleDraft,
  validation: SelectorValidation,
): void {
  if (rule.action !== "swipe" || !rule.swipeArg) return;
  const report = evaluateSwipeGuardrails({
    swipeArg: rule.swipeArg,
    snapshot,
    triggerNode: validation.clickNodes[0] ?? null,
    rule,
  });
  for (let i = 0; i < report.hardErrors.length; i += 1) {
    items.push({
      label: "滑动轨迹错误",
      value: -50,
      reason: report.hardErrors[i],
    });
  }
  for (let i = 0; i < report.softWarnings.length; i += 1) {
    const warning = report.softWarnings[i];
    items.push({
      label: warning.label,
      value: warning.penalty,
      reason: warning.reason,
    });
  }
}
