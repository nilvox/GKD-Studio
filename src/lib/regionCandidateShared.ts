/** Split from regionCandidates.ts — behavior preserved; public API is re-exported by ./regionCandidates. */
import type { NodePickResult, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { RuleSettings, SelectorCandidate } from "../types/ruleDraft";

/** 同框候选点击目标偏离用户所选控件时的排序降权分。 */
export const SAME_REGION_OFF_TARGET_PENALTY = 30;

/** 达到该基础分的候选不视为“弱兜底”，可以优先按命中目标排序。 */
export const STRONG_TARGET_BASE_SCORE = 70;

/**
 * 跨版本稳定性分层。数值来自 2,230 对“同一应用同一控件、不同快照”的实测
 * （`bench/cross-version.bench.ts`）：stableResourceSemantic 约 98%，
 * exactId/exactVid/typePlusExactAttr/textSkipGuarded 约 69%–77%，
 * 其余写法（文字上下文、多命中收窄、匿名结构）约 0%–59%。
 * 只分三档，是因为中间几种写法在两半数据上波动很大，细排名不可靠。
 * 同一档内保持原有分数顺序，不影响单张快照的命中判断。
 */
export const STRATEGY_STABILITY_TIER: Record<string, number> = {
  stableResourceSemantic: 1,
  exactId: 2,
  exactVid: 2,
  typePlusExactAttr: 2,
  textSkipGuarded: 2,
  clickParentByChildIdVid: 2,
};

export interface RegionCandidateCacheEntry {
  candidates: SelectorCandidate[];
  visualTargetIds: Set<number>;
  clickIdsById: Map<string, number[]>;
}

export const REGION_CANDIDATE_CACHE_LIMIT = 24;

export const regionCandidateCache = new WeakMap<
  ParsedGkdSnapshot,
  Map<string, RegionCandidateCacheEntry>
>();

export function buildRegionCandidateCacheKey(
  ruleSettings: RuleSettings,
  pickResult: NodePickResult,
  extraFeatureNodeIds: number[],
): string {
  return JSON.stringify([
    pickResult.pickedNode.id,
    pickResult.clickableAncestor?.id ?? -1,
    extraFeatureNodeIds,
    ruleSettings.groupName,
    ruleSettings.activityIds,
    ruleSettings.matchTime,
    ruleSettings.actionMaximum,
    ruleSettings.actionCd,
    ruleSettings.resetMatch,
    ruleSettings.action ?? "",
    ruleSettings.actionDelay ?? null,
    ruleSettings.forcedTime ?? null,
    ruleSettings.matchRoot ?? null,
  ]);
}

export const extraFeatureSelectorCache = new WeakMap<
  ParsedGkdSnapshot,
  Map<number, string[]>
>();
