/** Split from selectorStrategies.ts — behavior preserved; public API is re-exported by ./selectorStrategies. */
import type { MvpStrategyName, SelectorPlan, SimpleSelector } from "../types/ruleDraft";

export interface CandidateSeed {
  strategyName: MvpStrategyName;
  title: string;
  baseScore: number;
  plan: SelectorPlan;
  groupName: string;
  debugReasons: string[];
}

/** 候选点击目标偏离用户所选控件（且不是其可点祖先）时的排序降权分。 */
export const OFF_TARGET_RANK_PENALTY = 25;

/** 滑动模式下应跳过的点击专属策略：这些策略会把可点击父容器/广告容器抬上来。 */
export const SWIPE_SKIPPED_STRATEGIES: Record<string, true> = {
  clickableAncestorFallback: true,
  clickParentDirectChildText: true,
  clickParentByChildIdVid: true,
  adContainerSkipFallback: true,
  imageCloseButton: true,
  clickableAncestorText: true,
};

export type NarrowStrength = "text" | "resource" | "structure";

export interface NarrowTarget {
  selector: SimpleSelector;
  label: string;
}

export interface NarrowContext {
  selector: SimpleSelector;
  strength: NarrowStrength;
}

export const NARROWING_MAX_TARGET_SELECTORS = 4;

export const NARROWING_MAX_CONTEXTS = 6;
