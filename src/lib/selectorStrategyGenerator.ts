/** Split from selectorStrategies.ts — behavior preserved; public API is re-exported by ./selectorStrategies. */
import type { GenerationContext, SelectorCandidate } from "../types/ruleDraft";
import { applyActionPlanToRule, buildActionPlan } from "./actionPlan";
import { candidateDedupeKey } from "./candidateIdentity";
import { parseActivityIdsSetting } from "./activityIds";
import { scoreCandidate } from "./riskScoring";
import { createRuleDraft, serializePlan } from "./selectorSerialize";
import { validateAppRuleAgainstSnapshot } from "./selectorMatcher";
import { buildVisualTargetIds, isClickWithinVisualTarget } from "./visualTarget";
import { adContainerSkipFallback, clickParentByChildIdVid, clickParentDirectChildText, clickableAncestorFallback, clickableAncestorText, negativeActionVariantUnion, simpleContextRelation, simpleSiblingCancelVsCTA, stableResourceSemantic, visibleNodeFallback } from "./selectorStrategyContext";
import { exactDesc, exactId, exactTextWithContext, exactVid, textMiddleVariable, textSkipGuarded, typePlusExactAttr } from "./selectorStrategyTextTargets";
import { ambiguousTargetNarrowing, ensureSwipeVisibleToUser, imageCloseButton, structuralTargetFallback } from "./selectorStrategyNarrowing";
import { CandidateSeed, OFF_TARGET_RANK_PENALTY, SWIPE_SKIPPED_STRATEGIES } from "./selectorStrategyTypes";
import { hasShortOneShotWindow } from "./selectorStrategyRisk";

export function generateSelectorCandidates(
  context: GenerationContext,
): SelectorCandidate[] {
  const isSwipeMode = context.ruleSettings.action === "swipe";
  const rawSeeds = [
    ...stableResourceSemantic(context),
    ...exactVid(context),
    ...exactId(context),
    ...exactDesc(context),
    ...typePlusExactAttr(context),
    ...textMiddleVariable(context),
    ...exactTextWithContext(context),
    ...textSkipGuarded(context),
    ...clickableAncestorText(context),
    ...clickParentDirectChildText(context),
    ...clickParentByChildIdVid(context),
    ...simpleSiblingCancelVsCTA(context),
    ...simpleContextRelation(context),
    ...ambiguousTargetNarrowing(context),
    ...imageCloseButton(context),
    ...structuralTargetFallback(context),
    ...adContainerSkipFallback(context),
    ...clickableAncestorFallback(context),
    ...visibleNodeFallback(context),
    ...negativeActionVariantUnion(context),
  ];
  const seeds = rawSeeds
    .filter(
      (seed) => !isSwipeMode || SWIPE_SKIPPED_STRATEGIES[seed.strategyName] !== true,
    )
    .map((seed) =>
      isSwipeMode ? { ...seed, plan: ensureSwipeVisibleToUser(seed.plan) } : seed,
    );

  const visualTargetIds = buildVisualTargetIds({
    snapshot: context.snapshot,
    pickedNode: context.pickedNode,
    clickableAncestor: context.clickableAncestor,
  });
  const candidates = seeds
    .map((seed, index) => buildCandidate(context, seed, index, visualTargetIds))
    // 收窄候选必须真的收窄成功。动作计划可能在最后一步放宽选择器，
    // 这里以最终规则验证为准，避免“收窄后反而点到别的控件”。
    .filter(
      (candidate) =>
        candidate.strategyName !== "ambiguousTargetNarrowing" ||
        (candidate.validation.hitCount === 1 &&
          candidate.validation.clickNodes[0]?.id === context.pickedNode.id),
    );
  return dedupeCandidates(candidates).sort((a, b) => {
    const bEffectiveScore = effectiveCandidateScore(b);
    const aEffectiveScore = effectiveCandidateScore(a);
    if (bEffectiveScore !== aEffectiveScore) {
      return bEffectiveScore - aEffectiveScore;
    }
    if (b.risk.finalScore !== a.risk.finalScore) {
      return b.risk.finalScore - a.risk.finalScore;
    }
    return b.baseScore - a.baseScore;
  });
}

export function buildCandidate(
  context: GenerationContext,
  seed: CandidateSeed,
  index: number,
  visualTargetIds: Set<number>,
): SelectorCandidate {
  const baseRule = createRuleDraft(
    seed.plan,
    context.ruleSettings,
    seed.title,
  );
  const configuredActivityIds = parseActivityIdsSetting(context.ruleSettings.activityIds);
  const configuredActivityValue =
    configuredActivityIds.length === 1
      ? configuredActivityIds[0]
      : configuredActivityIds.length > 1
        ? configuredActivityIds
        : undefined;
  const actionPlan = buildActionPlan({
    snapshot: context.snapshot,
    pickedNode: context.pickedNode,
    plan: seed.plan,
    validation: validateAppRuleAgainstSnapshot(context.snapshot, {
      id: context.snapshot.appId,
      name: context.snapshot.appInfo?.name ?? context.snapshot.appId,
      groups: [
        {
          key: 0,
          name: context.ruleSettings.groupName.trim() || seed.groupName,
          ...(configuredActivityValue !== undefined
            ? { activityIds: configuredActivityValue }
            : {}),
          rules: [{ key: 0, matches: serializePlan(seed.plan) }],
        },
      ],
    })[0],
    strategyName: seed.strategyName,
    ruleSettings: context.ruleSettings,
  });
  const rule = applyActionPlanToRule(baseRule, actionPlan);
  const validation = validateAppRuleAgainstSnapshot(context.snapshot, {
    id: context.snapshot.appId,
    name: context.snapshot.appInfo?.name ?? context.snapshot.appId,
    groups: [{ key: 0, name: context.ruleSettings.groupName.trim() || seed.groupName, rules: [rule] }],
  })[0];
  const risk = scoreCandidate({
    baseScore: seed.baseScore,
    snapshot: context.snapshot,
    plan: seed.plan,
    rule,
    validation,
    allowNoActivityIds: hasShortOneShotWindow(context.ruleSettings),
  });

  // 用户点的是哪个控件，规则就该点哪个控件。点击目标跑到别的节点上的候选
  // （例如整屏扫描出来的同名关闭按钮、同框文字标签）一律降权。
  const clickedIds = validation.clickNodes.map((node) => node.id);
  const offTarget =
    clickedIds.length > 0 &&
    !isClickWithinVisualTarget(clickedIds, visualTargetIds);

  return {
    id: `${seed.strategyName}-${index}`,
    strategyName: seed.strategyName,
    title: seed.title,
    plan: seed.plan,
    rule,
    actionPlan,
    groupName: context.ruleSettings.groupName.trim() || seed.groupName,
    baseScore: seed.baseScore,
    rankPenalty: offTarget ? OFF_TARGET_RANK_PENALTY : 0,
    validation,
    risk,
    riskNotes: actionPlan.riskNotes,
    debugAdvice: actionPlan.debugAdvice,
    debugReasons: [
      ...seed.debugReasons,
      ...(offTarget
        ? [
            `点击目标 #${clickedIds.join(",")} 偏离所选控件 #${context.pickedNode.id} 的视觉摞，排序降权`,
          ]
        : []),
      `matches: ${serializePlan(seed.plan).join(" && ")}`,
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

export function effectiveCandidateScore(candidate: SelectorCandidate): number {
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
