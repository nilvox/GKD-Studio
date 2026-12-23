/** Split from aiCandidateVerification.ts — behavior preserved; public API is re-exported by ./aiCandidateVerification. */
import type { AiRuleCandidate } from "../types/aiRuleCandidate";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { GkdSwipeArg } from "../types/ruleDraft";
import { normalizeSwipeArgForCompare } from "./swipeExpression";
import { AiCandidateVerificationOptions, AutoRepairLoopResult, MAX_AI_REPAIR_ROUNDS } from "./aiCandidateVerificationTypes";
import { repairAiCandidate } from "./aiCandidateRepair";
import { scoreAndRankPreRepaired } from "./aiCandidateRanking";
import { assessAiAutoRepairNeed, buildAiStaticFailurePrompt } from "./aiCandidateAssessment";

export function candidateCoreFingerprint(candidate: AiRuleCandidate): string {
  const normalizedGroups = candidate.app.groups.map((group) => ({
    enable: group.enable ?? null,
    fastQuery: group.fastQuery ?? null,
    matchRoot: group.matchRoot ?? null,
    activityIds: group.activityIds ?? null,
    excludeActivityIds: group.excludeActivityIds ?? null,
    action: group.action ?? null,
    swipeArg: normalizeSwipeArgForCompare(group.swipeArg ?? null),
    position: normalizeSwipeArgForCompare(group.position ?? null),
    actionDelay:
      (group as { actionDelay?: number }).actionDelay ??
      (group as { delay?: number }).delay ??
      null,
    rules: group.rules.map((rule) => ({
      enable: rule.enable ?? null,
      matches: rule.matches ?? [],
      anyMatches: rule.anyMatches ?? [],
      excludeMatches: rule.excludeMatches ?? [],
      excludeAllMatches: rule.excludeAllMatches ?? [],
      action: rule.action ?? null,
      swipeArg: normalizeSwipeArgForCompare(rule.swipeArg ?? null),
      position: normalizeSwipeArgForCompare(rule.position ?? null),
      actionDelay: rule.actionDelay ?? (rule as { delay?: number }).delay ?? null,
      fastQuery: rule.fastQuery ?? null,
      matchRoot: rule.matchRoot ?? null,
      activityIds: rule.activityIds ?? null,
      excludeActivityIds: rule.excludeActivityIds ?? null,
      preKeys: rule.preKeys ?? null,
    })),
  }));
  return JSON.stringify({
    id: candidate.app.id,
    groups: normalizedGroups,
  });
}

export function deduplicateCandidatesByRule(
  candidates: AiRuleCandidate[],
): AiRuleCandidate[] {
  const seenFingerprints = new Set<string>();
  const out: AiRuleCandidate[] = [];
  for (const cand of candidates) {
    const fp = candidateCoreFingerprint(cand);
    if (seenFingerprints.has(fp)) continue;
    seenFingerprints.add(fp);
    out.push(cand);
  }
  return out;
}

/**
 * 静默自动“写-测-改”闭环：首轮生成后做本地验靶与稳定性评估；
 * 若存在 0 命中、错靶、硬编码像素坐标、缺 clickCenter、高危遮罩/CTA、倒计时或缺业务锚点等问题，
 * 自动触发最多 maxRepairRounds 轮（默认 2 轮）靶向返修，一旦通过体检立即提前结束。
 */
export async function runAiAutoRepairLoop(
  input: {
    snapshot: ParsedGkdSnapshot;
    pickedNode: NormalizedSnapshotNode | null;
    initialCandidates: AiRuleCandidate[];
    machineHint?: { matches: string[]; action?: string; swipeArg?: GkdSwipeArg } | null;
    maxRepairRounds?: number;
    requestRepairCandidates: (failurePrompt: string) => Promise<AiRuleCandidate[]>;
    options?: AiCandidateVerificationOptions;
  },
  options?: AiCandidateVerificationOptions,
): Promise<AutoRepairLoopResult> {
  const {
    snapshot,
    pickedNode,
    initialCandidates,
    machineHint = null,
    maxRepairRounds = 2,
    requestRepairCandidates,
  } = input;
  const effectiveOptions = options ?? input.options;

  const maxRounds = Math.min(
    MAX_AI_REPAIR_ROUNDS,
    Math.max(0, Math.floor(maxRepairRounds)),
  );

  // 首轮确定性纠偏（只做一次，后续复用已纠偏候选避免重复计数）
  let totalRepairedCount = 0;
  let currentPool: AiRuleCandidate[] = initialCandidates.map((cand) => {
    const res = repairAiCandidate(cand, snapshot, pickedNode);
    if (res.repaired) totalRepairedCount += 1;
    return res.candidate;
  });

  const usedIds = new Set<string>(currentPool.map((c) => c.id));
  const repairCandidateIds = new Set<string>();

  let currentRanked = scoreAndRankPreRepaired(
    snapshot,
    currentPool,
    pickedNode,
    effectiveOptions,
  );
  const initialBestScore = currentRanked.bestScore;

  const initialAssessment = assessAiAutoRepairNeed(
    snapshot,
    {
      rankedCandidates: currentRanked.rankedCandidates,
      verifications: currentRanked.verifications,
      bestPassed: currentRanked.bestPassed,
      repairedCount: totalRepairedCount,
    },
    pickedNode,
    effectiveOptions,
  );

  if (!initialAssessment.needsRepair || maxRounds === 0) {
    return {
      rankedCandidates: currentRanked.rankedCandidates,
      verifications: currentRanked.verifications,
      bestPassed: currentRanked.bestPassed,
      repairedCount: totalRepairedCount,
      autoRepairTriggered: false,
      autoRepairReasons: [],
      autoRepairSucceeded: false,
    };
  }

  let latestAssessment = initialAssessment;
  let autoRepairTriggered = false;
  let autoRepairError: string | undefined;

  for (let round = 1; round <= maxRounds; round += 1) {
    if (!latestAssessment.needsRepair) break;

    autoRepairTriggered = true;
    const failurePrompt = buildAiStaticFailurePrompt(
      {
        snapshot,
        candidates: currentRanked.rankedCandidates,
        verifications: currentRanked.verifications,
        pickedNode,
        qualityReasons: latestAssessment.reasons,
        machineHint,
        audience: "builtin",
        options: effectiveOptions,
      },
      effectiveOptions,
    );

    let roundCandidates: AiRuleCandidate[] = [];
    try {
      roundCandidates = await requestRepairCandidates(failurePrompt);
    } catch (cause) {
      autoRepairError =
        cause instanceof Error && cause.message
          ? cause.message
          : "自动返修请求失败";
      break;
    }

    if (roundCandidates.length === 0) {
      autoRepairError = "自动返修未返回候选";
      break;
    }

    const normalizedRepairs = roundCandidates.map((c, index) => {
      let nextId = c.id?.trim() || `ai-repair-r${round}-${index + 1}`;
      if (usedIds.has(nextId)) {
        let suffix = 1;
        while (usedIds.has(`${nextId}-r${round}-${suffix}`)) {
          suffix += 1;
        }
        nextId = `${nextId}-r${round}-${suffix}`;
      }
      usedIds.add(nextId);
      repairCandidateIds.add(nextId);

      const repaired = repairAiCandidate(
        { ...c, id: nextId },
        snapshot,
        pickedNode,
      );
      if (repaired.repaired) totalRepairedCount += 1;
      return repaired.candidate;
    });

    // 合并前按核心规则指纹语义去重，优先保留返修轮版本
    currentPool = deduplicateCandidatesByRule([
      ...normalizedRepairs,
      ...currentRanked.rankedCandidates,
    ]);
    currentRanked = scoreAndRankPreRepaired(
      snapshot,
      currentPool,
      pickedNode,
      effectiveOptions,
    );

    latestAssessment = assessAiAutoRepairNeed(
      snapshot,
      {
        rankedCandidates: currentRanked.rankedCandidates,
        verifications: currentRanked.verifications,
        bestPassed: currentRanked.bestPassed,
        repairedCount: totalRepairedCount,
      },
      pickedNode,
      effectiveOptions,
    );

    if (!latestAssessment.needsRepair) {
      break;
    }
  }

  const finalLimit = 4;
  const finalCandidates = currentRanked.rankedCandidates.slice(0, finalLimit);
  const finalVerifications = currentRanked.verifications.slice(0, finalLimit);
  const topCandidate = finalCandidates[0];
  const topFromRepair = Boolean(
    topCandidate && repairCandidateIds.has(topCandidate.id),
  );
  const autoRepairSucceeded = Boolean(
    autoRepairTriggered &&
      topFromRepair &&
      (currentRanked.bestPassed || !latestAssessment.needsRepair) &&
      (currentRanked.bestScore > initialBestScore || !latestAssessment.needsRepair),
  );

  return {
    rankedCandidates: finalCandidates,
    verifications: finalVerifications,
    bestPassed: currentRanked.bestPassed,
    repairedCount: totalRepairedCount,
    autoRepairTriggered,
    autoRepairReasons: initialAssessment.reasons,
    autoRepairSucceeded,
    ...(autoRepairError ? { autoRepairError } : {}),
  };
}
