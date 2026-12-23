/** Split from regionCandidates.ts — behavior preserved; public API is re-exported by ./regionCandidates. */
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { SelectorCandidate } from "../types/ruleDraft";
import { isHighCollisionGenericResource, isObfuscatedResourceId } from "./selectorStrategies";
import { validateSelectorPlan } from "./selectorMatcher";
import { STRATEGY_STABILITY_TIER, STRONG_TARGET_BASE_SCORE } from "./regionCandidateShared";

export function candidateStabilityTier(candidate: SelectorCandidate): number {
  const baseTier = STRATEGY_STABILITY_TIER[candidate.strategyName] ?? 3;
  if (
    candidate.strategyName === "exactId" ||
    candidate.strategyName === "exactVid"
  ) {
    const conditions =
      candidate.plan.kind === "simple" ? candidate.plan.selector.conditions : [];
    const resCond = conditions.find(
      (c) => c.attr === "id" || c.attr === "vid",
    );
    const hasTextGuard = conditions.some(
      (c) => c.attr === "text" || c.attr === "desc",
    );
    const resVal = typeof resCond?.value === "string" ? resCond.value : "";
    // 混淆资源名（如 dzp、rvc、obfuscated、arg、pdd）换版本极易失效，降档让位给稳定文本
    if (isObfuscatedResourceId(resVal)) {
      return 4;
    }
    // 系统/跨包通用标题资源名（如 miui:id/alertTitle、tvTitle）且未加文本守卫时，低于具体文案
    if (
      !hasTextGuard &&
      (resVal.startsWith("android:id/") ||
        resVal.startsWith("miui:id/") ||
        isHighCollisionGenericResource(resVal))
    ) {
      return 3;
    }
  }
  return baseTier;
}

/**
 * 硬排序分组：先保证候选点的是用户所选控件所在的视觉摞，再比分数。
 * 扣分只能影响组内顺序，不能再让"点偏了但基础分很高"的候选翻到前面。
 */
export function visualTargetRank(
  snapshot: ParsedGkdSnapshot,
  candidate: SelectorCandidate,
  visualTargetIds: Set<number>,
  pickedNodeId: number,
  pickedIsWeak: boolean,
  clickIdsCache: WeakMap<SelectorCandidate, number[]>,
  isSwipeMode: boolean,
): number {
  const clickedIds = selectorClickIds(snapshot, candidate, clickIdsCache);
  if (clickedIds.length === 0) return 9;

  const unique = clickedIds.length === 1;
  const exact = unique && clickedIds[0] === pickedNodeId;
  const insideCount = clickedIds.filter((id) => visualTargetIds.has(id)).length;
  const inside = insideCount === clickedIds.length;
  // 兜底策略（可见节点/父区域兜底）分数很低；没有稳定依据时，不让它
  // 仅凭“点的是所选节点”压过同摞里带 vid/text 的可靠候选。
  const strong = candidate.baseScore >= STRONG_TARGET_BASE_SCORE;
  const pickedNode = snapshot.nodeById.get(pickedNodeId);
  const pickedClickable = Boolean(pickedNode?.attr.clickable);
  const hasSafeClickableInVisualTarget =
    !pickedClickable &&
    Array.from(visualTargetIds).some((id) => {
      const node = snapshot.nodeById.get(id);
      return Boolean(node && isSafeClickableVisualTarget(snapshot, node));
    });

  if (!isSwipeMode && hasSafeClickableInVisualTarget && inside && strong && unique) {
    const clickedNode = snapshot.nodeById.get(clickedIds[0]!);
    if (clickedNode && isSafeClickableVisualTarget(snapshot, clickedNode)) {
      return 0;
    }
    if (exact) return 1;
  }

  if (exact && strong && !pickedIsWeak) return 0;
  if (inside && strong) return unique ? 1 : 2;
  if (exact) return 3;
  if (inside) return unique ? 4 : 5;
  if (insideCount > 0) return 6;
  return unique ? 7 : 8;
}

export function isSafeClickableVisualTarget(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): boolean {
  if (!node.attr.clickable || !node.attr.visibleToUser) return false;
  const screenArea = Math.max(1, snapshot.screenWidth * snapshot.screenHeight);
  if (nodeArea(node) / screenArea > 0.15) return false;
  const res = `${node.attr.id ?? ""} ${node.attr.vid ?? ""}`.toLowerCase();
  if (
    res.includes("shade") ||
    res.includes("mask") ||
    res.includes("hotarea") ||
    res.includes("hot_area") ||
    res.includes("click_area") ||
    res.includes("clickarea") ||
    res.includes("click_group")
  ) {
    return false;
  }
  return /(skip|close|cancel)/.test(res);
}

/**
 * 排序只看“选择器本身点到哪些节点”，不带 activityIds 等规则范围。
 * 规则范围只影响这条规则什么时候生效，不该影响候选之间的优劣比较；否则
 * activityIds 与快照不一致时命中集合为空，排序会退化成纯按分数排。
 */
export function selectorClickIds(
  snapshot: ParsedGkdSnapshot,
  candidate: SelectorCandidate,
  cache: WeakMap<SelectorCandidate, number[]>,
): number[] {
  const cached = cache.get(candidate);
  if (cached) return cached;
  const ids = validateSelectorPlan(snapshot, candidate.plan).clickNodes.map(
    (node) => node.id,
  );
  cache.set(candidate, ids);
  return ids;
}

/** 用户选中的节点是否有可用于定位的文字/资源/可点属性。 */
export function hasTargetSignal(node: NormalizedSnapshotNode): boolean {
  return Boolean(
    node.attr.text ||
      node.attr.desc ||
      node.attr.id ||
      node.attr.vid ||
      node.attr.clickable,
  );
}

export function effectiveScore(candidate: SelectorCandidate): number {
  return Math.max(
    0,
    Math.min(
      140,
      candidate.risk.finalScore +
        candidate.actionPlan.rankAdjustment -
        (candidate.rankPenalty ?? 0),
    ),
  );
}

export function sameBounds(
  a: NormalizedSnapshotNode,
  b: NormalizedSnapshotNode,
): boolean {
  return (
    a.attr.left === b.attr.left &&
    a.attr.top === b.attr.top &&
    a.attr.right === b.attr.right &&
    a.attr.bottom === b.attr.bottom
  );
}

export function findCompactVisualRegion(
  snapshot: ParsedGkdSnapshot,
  pickedNode: NormalizedSnapshotNode,
): NormalizedSnapshotNode {
  const screenArea = snapshot.screenWidth * snapshot.screenHeight;
  const maxRegionArea = Math.max(nodeArea(pickedNode) * 16, 180000);
  let current: NormalizedSnapshotNode | undefined = pickedNode;
  let best = pickedNode;

  while (current && current.pid >= 0) {
    const parent = snapshot.nodeById.get(current.pid);
    if (!parent) break;

    const area = nodeArea(parent);
    if (area <= maxRegionArea && area / screenArea <= 0.18) {
      best = parent;
      current = parent;
      continue;
    }

    break;
  }

  return best;
}

export function isInsideVisualRegion(
  node: NormalizedSnapshotNode,
  region: NormalizedSnapshotNode,
): boolean {
  if (node.id === region.id) return false;
  return (
    node.attr.left >= region.attr.left &&
    node.attr.top >= region.attr.top &&
    node.attr.right <= region.attr.right &&
    node.attr.bottom <= region.attr.bottom
  );
}

export function hasUsefulSelectorSignal(node: NormalizedSnapshotNode): boolean {
  return (
    hasStableSignal(node) ||
    Boolean(node.attr.text || node.attr.desc || node.attr.clickable)
  );
}

export function hasStableSignal(node: NormalizedSnapshotNode): boolean {
  return Boolean(node.attr.id || node.attr.vid);
}

export function nodeArea(node: NormalizedSnapshotNode): number {
  return Math.max(0, node.attr.width) * Math.max(0, node.attr.height);
}
