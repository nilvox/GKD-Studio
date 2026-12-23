/** Split from aiCandidateVerification.ts — behavior preserved; public API is re-exported by ./aiCandidateVerification. */
import type { AiRuleCandidate } from "../types/aiRuleCandidate";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import { isDynamicActivityId } from "./countdownText";
import { evaluateSwipeGuardrails } from "./swipeGuardrails";
import { AiCandidateVerification, AiCandidateVerificationOptions, CENTER_CLICK_ACTIONS, NON_CLICK_ACTIONS, RerankedAiCandidatesResult, ScoredCandidateEntry } from "./aiCandidateVerificationTypes";
import { getEffectiveAction, getEffectiveSwipeArg, isEffectiveSwipeRule, resolveEffectiveDelay, verifyAiCandidates } from "./aiCandidateVerificationEvaluation";
import { repairAiCandidate } from "./aiCandidateRepair";
import { collectCandidateRuleEntries, hasIncompatibleFastQuery } from "./aiCandidateAssessment";
import { collectContextualAnchorLiterals, hasDynamicCountdownLiteral, hasHardcodedPositionAttrs, hasNonGenericContextualAnchor, hasOnlyGenericSystemId, hasSemanticAttrInSelectors, isDangerousCtaNode, isOverlayOrHotAreaNode } from "./aiCandidateHeuristics";

export function scoreAndRankPreRepaired(
  snapshot: ParsedGkdSnapshot,
  candidates: AiRuleCandidate[],
  pickedNode: NormalizedSnapshotNode | null,
  options?: AiCandidateVerificationOptions,
): {
  scored: ScoredCandidateEntry[];
  rankedCandidates: AiRuleCandidate[];
  verifications: AiCandidateVerification[];
  bestPassed: boolean;
  bestScore: number;
} {
  const verifications = verifyAiCandidates(snapshot, candidates, pickedNode);
  const verifByCandidateId = new Map<string, AiCandidateVerification>();
  verifications.forEach((v) => verifByCandidateId.set(v.candidateId, v));

  const scored: ScoredCandidateEntry[] = candidates.map((candidate, originalIndex) => {
    const v = verifByCandidateId.get(candidate.id);
    let score = 0;

    if (v) {
      if (v.status === "pass") {
        if (v.hitPickedNode) {
          score = v.extraNodeIds.length === 0 ? 100 : 75;
        } else {
          score = 55;
        }
      } else if (
        v.status === "unknown" &&
        v.failureCodes.includes("picked_node_missing")
      ) {
        // 未选点场景：无法判断是否点中目标，但能成功匹配快照节点的候选应优于 0 命中或语法错误
        if (v.matchedNodeIds.length === 1 && !v.failureCodes.includes("zero_hit")) {
          score = 65; // 单节点命中
        } else if (
          v.matchedNodeIds.length > 1 &&
          !v.failureCodes.includes("zero_hit")
        ) {
          score = 50; // 多节点命中
        } else if (v.failureCodes.includes("zero_hit")) {
          score = 10;
        } else {
          score = 0;
        }
      } else {
        if (v.failureCodes.includes("activity_mismatch")) {
          score = 45;
        } else if (v.failureCodes.includes("wrong_target")) {
          score = 30;
        } else if (v.failureCodes.includes("multi_hit")) {
          score = 25;
        } else if (v.failureCodes.includes("zero_hit")) {
          score = 10;
        } else {
          score = 0;
        }
      }

      if (v.status === "pass" || v.status === "unknown") {
        score += executionReadinessAdjustment(snapshot, candidate, v, options);
      }

      // picked_node_missing 下禁止越过 70 分通过线
      if (v.failureCodes.includes("picked_node_missing")) {
        score = Math.min(score, 69);
      }
    }

    return { candidate, verification: v, score, originalIndex };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.originalIndex - b.originalIndex;
  });

  const rankedCandidates = scored.map((item) => item.candidate);
  const rankedVerifications = scored
    .map((item) => item.verification)
    .filter(Boolean) as AiCandidateVerification[];
  const top = scored[0];
  const bestScore = top?.score ?? 0;
  const bestPassed = Boolean(
    top &&
      top.verification &&
      top.verification.status === "pass" &&
      !top.verification.failureCodes.includes("picked_node_missing") &&
      bestScore >= 70,
  );

  return {
    scored,
    rankedCandidates,
    verifications: rankedVerifications,
    bestPassed,
    bestScore,
  };
}

/**
 * 本地静态验证重排：对候选执行自动纠偏、静态验证和多维度打分，高置信度通过的候选排在首位
 */
export function rerankAiCandidates(
  snapshot: ParsedGkdSnapshot,
  candidates: AiRuleCandidate[],
  pickedNode: NormalizedSnapshotNode | null,
  options?: AiCandidateVerificationOptions,
): RerankedAiCandidatesResult {
  let repairedCount = 0;
  const repairedCandidates = candidates.map((candidate) => {
    const res = repairAiCandidate(candidate, snapshot, pickedNode);
    if (res.repaired) repairedCount += 1;
    return res.candidate;
  });

  const ranked = scoreAndRankPreRepaired(
    snapshot,
    repairedCandidates,
    pickedNode,
    options,
  );

  return {
    rankedCandidates: ranked.rankedCandidates,
    verifications: ranked.verifications,
    bestPassed: ranked.bestPassed,
    repairedCount,
  };
}

export function executionReadinessAdjustment(
  snapshot: ParsedGkdSnapshot,
  candidate: AiRuleCandidate,
  verification: AiCandidateVerification,
  options?: AiCandidateVerificationOptions,
): number {
  const entries = collectCandidateRuleEntries(snapshot, candidate, verification);
  if (entries.length === 0) return 0;

  let delta = 0;
  let unclickablePenalized = false;
  let overlayPenalized = false;
  let ctaPenalized = false;
  let dynamicActivityPenalized = false;
  let countdownPenalized = false;
  let coordsPenalized = false;
  let noSemanticPenalized = false;
  let genericSystemIdPenalized = false;
  let fastQueryPenalized = false;
  let maxDelay = 0;

  let rulesWithSelectors = 0;
  let rulesWithAnchor = 0;
  const appliedSwipeWarnings = new Set<string>();

  for (const entry of entries) {
    const action = getEffectiveAction(entry.group, entry.rule);
    const isNonClickAction = Boolean(action && NON_CLICK_ACTIONS.has(action));
    const isCenterClick = Boolean(action && CENTER_CLICK_ACTIONS.has(action));

    // 滑动轨迹软风险（写死像素、落边缘手势区、距离过短、极端时长、缺 visibleToUser、冷却过短等）合入评分调整。
    if (isEffectiveSwipeRule(entry.group, entry.rule)) {
      const effectiveSwipeArg = getEffectiveSwipeArg(entry.group, entry.rule);
      if (effectiveSwipeArg) {
        const report = evaluateSwipeGuardrails({
          swipeArg: effectiveSwipeArg,
          snapshot,
          triggerNode: entry.primaryHitNode,
          rule: entry.rule,
          group: entry.group,
        });
        for (const warning of report.softWarnings) {
          if (appliedSwipeWarnings.has(warning.code)) continue;
          appliedSwipeWarnings.add(warning.code);
          delta += warning.penalty;
        }
      }
    }

    // 1. 实际点击目标（hitNodes[0]）clickable=false 检查，豁免 clickCenter/longClickCenter/back/swipe/none
    if (
      !unclickablePenalized &&
      !isNonClickAction &&
      !isCenterClick &&
      entry.primaryHitNode &&
      !entry.primaryHitNode.attr.clickable
    ) {
      delta -= 30;
      unclickablePenalized = true;
    }

    // 2. 命中大面积遮罩（>35%）或广告热区关键词
    if (
      !overlayPenalized &&
      !isNonClickAction &&
      entry.hitNodes.some((node) => isOverlayOrHotAreaNode(snapshot, node))
    ) {
      delta -= 40;
      overlayPenalized = true;
    }

    // 3. 命中危险正向 CTA 词（下载/安装/打开/查看详情/了解更多/跳转/购买）
    if (
      !ctaPenalized &&
      !isNonClickAction &&
      entry.hitNodes.some((node) => isDangerousCtaNode(node))
    ) {
      delta -= 45;
      ctaPenalized = true;
    }

    // 4. 动态 activityIds
    const scopes = [entry.group.activityIds, entry.rule.activityIds]
      .flat()
      .filter((item): item is string => typeof item === "string" && item.length > 0);
    if (!dynamicActivityPenalized && scopes.some((act) => isDynamicActivityId(act))) {
      delta -= 15;
      dynamicActivityPenalized = true;
    }

    // 5. 精确倒计时文本字面量
    if (!countdownPenalized && hasDynamicCountdownLiteral(entry.allMatches)) {
      delta -= 20;
      countdownPenalized = true;
    }

    // 6. 硬编码像素坐标（含复合括号）
    if (!coordsPenalized && hasHardcodedPositionAttrs(entry.allMatches)) {
      delta -= 40;
      coordsPenalized = true;
    }

    // 7. 语义属性 / 系统框架 ID 检查
    if (entry.allMatches.length > 0) {
      rulesWithSelectors += 1;
      if (!noSemanticPenalized && !hasSemanticAttrInSelectors(entry.allMatches)) {
        delta -= 25;
        noSemanticPenalized = true;
      } else if (
        !genericSystemIdPenalized &&
        hasOnlyGenericSystemId(entry.allMatches)
      ) {
        delta -= 25;
        genericSystemIdPenalized = true;
      }

      if (hasNonGenericContextualAnchor(entry.matches, entry.anyMatches)) {
        rulesWithAnchor += 1;
      }
    }

    // 8. fastQuery 不兼容惩罚（防御未经 repairAiCandidate 直接调用的情况）
    if (!fastQueryPenalized && hasIncompatibleFastQuery(snapshot, entry)) {
      delta -= 25;
      fastQueryPenalized = true;
    }

    // 9. 继承的 actionDelay / delay
    const effectiveDelay = resolveEffectiveDelay(entry.group, entry.rule);
    if (effectiveDelay > maxDelay) maxDelay = effectiveDelay;
  }

  if (rulesWithSelectors > 0) {
    if (rulesWithAnchor === rulesWithSelectors) {
      delta += 12;
    } else if (collectContextualAnchorLiterals(snapshot).length > 0) {
      delta -= 15;
    }
  }

  if (!options?.allowActionDelay && maxDelay >= 1000) {
    delta -= maxDelay >= 2000 ? 30 : 20;
  }

  return delta;
}
