/** Split from regionCandidates.ts — behavior preserved; public API is re-exported by ./regionCandidates. */
import type { NodePickResult, NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { RuleSettings, SelectorCandidate } from "../types/ruleDraft";
import { pickExistingNode } from "./nodePicker";
import { candidateDedupeKey } from "./candidateIdentity";
import { generateSelectorCandidates } from "./selectorStrategies";
import { buildVisualTargetIds, isClickWithinVisualTarget } from "./visualTarget";
import { applyExtraFeaturesToCandidates, normalizeExtraFeatureNodes } from "./regionCandidateExtraFeature";
import { REGION_CANDIDATE_CACHE_LIMIT, RegionCandidateCacheEntry, SAME_REGION_OFF_TARGET_PENALTY, buildRegionCandidateCacheKey, regionCandidateCache } from "./regionCandidateShared";
import { reapplySwipeDraftToCandidates } from "./regionCandidateSwipe";
import { candidateStabilityTier, effectiveScore, findCompactVisualRegion, hasStableSignal, hasTargetSignal, hasUsefulSelectorSignal, isInsideVisualRegion, nodeArea, sameBounds, selectorClickIds, visualTargetRank } from "./regionCandidateScoring";

/** 主入口：生成、去重、排序所有候选，供前端 CandidateList / CandidateSummary 渲染。 */
export function generateRegionSelectorCandidates({
  snapshot,
  ruleSettings,
  pickResult,
  extraFeatureNodes,
}: {
  snapshot: ParsedGkdSnapshot;
  ruleSettings: RuleSettings;
  pickResult: NodePickResult;
  extraFeatureNodes?: NormalizedSnapshotNode[];
}): SelectorCandidate[] {
  const isSwipeMode = ruleSettings.action === "swipe";
  const normalizedExtras = normalizeExtraFeatureNodes(
    pickResult,
    extraFeatureNodes,
  );
  const extraIds = normalizedExtras.map((n) => n.id);
  const cacheKey = buildRegionCandidateCacheKey(ruleSettings, pickResult, extraIds);
  let snapshotCache = regionCandidateCache.get(snapshot);
  const cached = snapshotCache?.get(cacheKey);
  if (cached) {
    if (!isSwipeMode) {
      return cached.candidates.slice();
    }
    const patched = reapplySwipeDraftToCandidates({
      candidates: cached.candidates,
      snapshot,
      ruleSettings,
    });
    const patchedClickIdsCache = new WeakMap<SelectorCandidate, number[]>();
    for (let i = 0; i < patched.length; i += 1) {
      const ids = cached.clickIdsById.get(patched[i].id);
      if (ids) patchedClickIdsCache.set(patched[i], ids);
    }
    return sortCandidates(
      snapshot,
      patched,
      cached.visualTargetIds,
      pickResult.pickedNode.id,
      !hasTargetSignal(pickResult.pickedNode),
      patchedClickIdsCache,
      isSwipeMode,
    );
  }

  let baseCandidates: SelectorCandidate[];
  let visualTargetIds: Set<number>;
  let clickIdsById: Map<string, number[]>;

  const baseCacheKey =
    extraIds.length > 0
      ? buildRegionCandidateCacheKey(ruleSettings, pickResult, [])
      : cacheKey;
  const cachedBase = extraIds.length > 0 ? snapshotCache?.get(baseCacheKey) : undefined;
  if (cachedBase) {
    baseCandidates = isSwipeMode
      ? reapplySwipeDraftToCandidates({
          candidates: cachedBase.candidates,
          snapshot,
          ruleSettings,
        })
      : cachedBase.candidates;
    visualTargetIds = cachedBase.visualTargetIds;
    clickIdsById = cachedBase.clickIdsById;
  } else {
    visualTargetIds = buildVisualTargetIds({
      snapshot,
      pickedNode: pickResult.pickedNode,
      clickableAncestor: pickResult.clickableAncestor,
    });
    const primary = generateForPick(snapshot, ruleSettings, pickResult);
    const sameRegionNodes = findSameRegionNodes(snapshot, pickResult.pickedNode, isSwipeMode);
    const clickIdsCache = new WeakMap<SelectorCandidate, number[]>();
    const sameRegionCandidates = sameRegionNodes.flatMap((node) => {
      const nodePick = pickExistingNode(snapshot, node);
      return generateForPick(snapshot, ruleSettings, nodePick).map((candidate) =>
        markSameRegionCandidate(
          snapshot,
          candidate,
          node,
          pickResult,
          visualTargetIds,
          clickIdsCache,
        ),
      );
    });
    baseCandidates = sortCandidates(
      snapshot,
      dedupeCandidates([...primary, ...sameRegionCandidates]),
      visualTargetIds,
      pickResult.pickedNode.id,
      !hasTargetSignal(pickResult.pickedNode),
      clickIdsCache,
      isSwipeMode,
    );
    clickIdsById = new Map<string, number[]>();
    for (let i = 0; i < baseCandidates.length; i += 1) {
      const ids = clickIdsCache.get(baseCandidates[i]);
      if (ids) clickIdsById.set(baseCandidates[i].id, ids);
    }
    if (extraIds.length > 0) {
      if (!snapshotCache) {
        snapshotCache = new Map<string, RegionCandidateCacheEntry>();
        regionCandidateCache.set(snapshot, snapshotCache);
      }
      snapshotCache.set(baseCacheKey, {
        candidates: baseCandidates,
        visualTargetIds,
        clickIdsById,
      });
    }
  }

  const finalCandidates =
    normalizedExtras.length > 0
      ? applyExtraFeaturesToCandidates({
          candidates: baseCandidates,
          snapshot,
          ruleSettings,
          extraFeatureNodes: normalizedExtras,
        })
      : baseCandidates;

  if (!snapshotCache) {
    snapshotCache = new Map<string, RegionCandidateCacheEntry>();
    regionCandidateCache.set(snapshot, snapshotCache);
  }
  if (snapshotCache.size >= REGION_CANDIDATE_CACHE_LIMIT) {
    const oldestKey = snapshotCache.keys().next().value;
    if (oldestKey !== undefined) {
      snapshotCache.delete(oldestKey);
    }
  }
  snapshotCache.set(cacheKey, {
    candidates: finalCandidates,
    visualTargetIds,
    clickIdsById,
  });

  return finalCandidates.slice();
}

export function generateForPick(
  snapshot: ParsedGkdSnapshot,
  ruleSettings: RuleSettings,
  pickResult: NodePickResult,
): SelectorCandidate[] {
  return generateSelectorCandidates({
    snapshot,
    ruleSettings,
    pickedNode: pickResult.pickedNode,
    ancestors: pickResult.ancestors,
    siblings: pickResult.siblings,
    clickableAncestor: pickResult.clickableAncestor,
    nearbyTextNodes: pickResult.nearbyTextNodes,
  });
}

export function findSameRegionNodes(
  snapshot: ParsedGkdSnapshot,
  pickedNode: NormalizedSnapshotNode,
  isSwipeMode: boolean,
): NormalizedSnapshotNode[] {
  // 整屏容器/遮罩没有“同框小控件”语义。若对这类节点继续枚举同区域节点，
  // 会把屏幕上几十个控件全部纳入候选生成（边界选点时会卡住主线程），
  // 且生成的候选大多点击目标偏离用户选点。只保留主目标自身的候选。
  const screenArea = Math.max(1, snapshot.screenWidth * snapshot.screenHeight);
  if (nodeArea(pickedNode) / screenArea >= 0.5) {
    return [];
  }

  const visualRegion = findCompactVisualRegion(snapshot, pickedNode);

  return snapshot.nodes
    .filter((node) => node.id !== pickedNode.id)
    .filter((node) => node.attr.visibleToUser)
    .filter((node) => hasUsefulSelectorSignal(node))
    .filter((node) => sameBounds(node, pickedNode) || isInsideVisualRegion(node, visualRegion))
    .sort((a, b) => {
      // 滑动模式不把同区域的可点击/跳过节点强行排到用户所选触发节点前面。
      if (!isSwipeMode && b.attr.clickable !== a.attr.clickable) {
        return Number(b.attr.clickable) - Number(a.attr.clickable);
      }
      if (hasStableSignal(b) !== hasStableSignal(a)) {
        return Number(hasStableSignal(b)) - Number(hasStableSignal(a));
      }
      return b.attr.depth - a.attr.depth;
    })
    .slice(0, 12);
}

export function markSameRegionCandidate(
  snapshot: ParsedGkdSnapshot,
  candidate: SelectorCandidate,
  node: NormalizedSnapshotNode,
  primaryPick: NodePickResult,
  visualTargetIds: Set<number>,
  clickIdsCache: WeakMap<SelectorCandidate, number[]>,
): SelectorCandidate {
  // 用户点的是图标，同框的文字标签候选会命中另一个节点。点击目标偏离用户选择时降权，
  // 让"图标 + 文字锚点"这类正确规则排到前面。
  const clickedIds = selectorClickIds(snapshot, candidate, clickIdsCache);
  const offTarget =
    clickedIds.length > 0 &&
    !isClickWithinVisualTarget(clickedIds, visualTargetIds);
  return {
    ...candidate,
    id: `same-region-${node.id}-${candidate.id}`,
    title: `同框节点 #${node.id} · ${candidate.title}`,
    rankPenalty: offTarget
      ? Math.max(candidate.rankPenalty ?? 0, SAME_REGION_OFF_TARGET_PENALTY)
      : candidate.rankPenalty ?? 0,
    debugReasons: [
      `同框节点 #${node.id} ${node.attr.name}`,
      ...(offTarget
        ? [
            `点击目标 #${clickedIds.join(",")} 与用户所选 #${primaryPick.pickedNode.id} 的视觉摞不同，排序降权`,
          ]
        : []),
      ...candidate.debugReasons,
    ],
  };
}

export function dedupeCandidates(candidates: SelectorCandidate[]): SelectorCandidate[] {
  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    const key = candidateDedupeKey(candidate);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function sortCandidates(
  snapshot: ParsedGkdSnapshot,
  candidates: SelectorCandidate[],
  visualTargetIds: Set<number>,
  pickedNodeId: number,
  pickedIsWeak: boolean,
  clickIdsCache: WeakMap<SelectorCandidate, number[]>,
  isSwipeMode: boolean,
): SelectorCandidate[] {
  return [...candidates].sort((a, b) => {
    const bRank = visualTargetRank(
      snapshot,
      b,
      visualTargetIds,
      pickedNodeId,
      pickedIsWeak,
      clickIdsCache,
      isSwipeMode,
    );
    const aRank = visualTargetRank(
      snapshot,
      a,
      visualTargetIds,
      pickedNodeId,
      pickedIsWeak,
      clickIdsCache,
      isSwipeMode,
    );
    if (aRank !== bRank) return aRank - bRank;
    const bTier = candidateStabilityTier(b);
    const aTier = candidateStabilityTier(a);
    if (aTier !== bTier) return aTier - bTier;
    const bScore = effectiveScore(b);
    const aScore = effectiveScore(a);
    if (bScore !== aScore) return bScore - aScore;
    if (b.risk.finalScore !== a.risk.finalScore) {
      return b.risk.finalScore - a.risk.finalScore;
    }
    return b.baseScore - a.baseScore;
  });
}
