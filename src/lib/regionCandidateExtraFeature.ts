/** Split from regionCandidates.ts — behavior preserved; public API is re-exported by ./regionCandidates. */
import type { NodePickResult, NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { RuleSettings, SelectorCandidate } from "../types/ruleDraft";
import { pickExistingNode } from "./nodePicker";
import { generateSelectorCandidates } from "./selectorStrategies";
import { validateAppRuleAgainstSnapshot } from "./selectorMatcher";
import { canSelectorFastQuery } from "./selectorAdapter";
import { scoreCandidate } from "./riskScoring";
import { extraFeatureSelectorCache } from "./regionCandidateShared";

/** 为单个补充特征节点挑选最稳的一组前置识别 selector（纯特征识别，不强求 clickable/@）。 */
export function resolveBestExtraFeatureSelectors(
  snapshot: ParsedGkdSnapshot,
  featureNode: NormalizedSnapshotNode,
  ruleSettings: RuleSettings,
): string[] {
  let perSnapshot = extraFeatureSelectorCache.get(snapshot);
  const cached = perSnapshot?.get(featureNode.id);
  if (cached) return cached;

  const featurePick = pickExistingNode(snapshot, featureNode);
  const featureSettings: RuleSettings = {
    ...ruleSettings,
    action: "swipe",
    swipeDraft: undefined,
  };
  const candidates = generateSelectorCandidates({
    snapshot,
    ruleSettings: featureSettings,
    pickedNode: featurePick.pickedNode,
    ancestors: featurePick.ancestors,
    siblings: featurePick.siblings,
    clickableAncestor: featurePick.clickableAncestor,
    nearbyTextNodes: featurePick.nearbyTextNodes,
  });
  const best = candidates[0];
  const selectors = best ? best.rule.matches.filter(Boolean) : [];

  if (!perSnapshot) {
    perSnapshot = new Map<number, string[]>();
    extraFeatureSelectorCache.set(snapshot, perSnapshot);
  }
  if (perSnapshot.size >= 64) {
    const oldestKey = perSnapshot.keys().next().value;
    if (oldestKey !== undefined) perSnapshot.delete(oldestKey);
  }
  perSnapshot.set(featureNode.id, selectors);
  return selectors;
}

export function normalizeExtraFeatureNodes(
  pickResult: NodePickResult,
  extraFeatureNodes?: NormalizedSnapshotNode[],
): NormalizedSnapshotNode[] {
  if (!extraFeatureNodes || extraFeatureNodes.length === 0) return [];
  const seen = new Set<number>([pickResult.pickedNode.id]);
  const list: NormalizedSnapshotNode[] = [];
  for (let i = 0; i < extraFeatureNodes.length; i += 1) {
    const node = extraFeatureNodes[i];
    if (!node || seen.has(node.id)) continue;
    seen.add(node.id);
    list.push(node);
  }
  return list;
}

export function applyExtraFeaturesToCandidates({
  candidates,
  snapshot,
  ruleSettings,
  extraFeatureNodes,
}: {
  candidates: SelectorCandidate[];
  snapshot: ParsedGkdSnapshot;
  ruleSettings: RuleSettings;
  extraFeatureNodes: NormalizedSnapshotNode[];
}): SelectorCandidate[] {
  if (extraFeatureNodes.length === 0 || candidates.length === 0) {
    return candidates;
  }
  const extraSelectors: string[] = [];
  const extraSelectorSet = new Set<string>();
  for (let i = 0; i < extraFeatureNodes.length; i += 1) {
    const pickedSelectors = resolveBestExtraFeatureSelectors(
      snapshot,
      extraFeatureNodes[i],
      ruleSettings,
    );
    for (let j = 0; j < pickedSelectors.length; j += 1) {
      const sel = pickedSelectors[j];
      if (!extraSelectorSet.has(sel)) {
        extraSelectorSet.add(sel);
        extraSelectors.push(sel);
      }
    }
  }
  if (extraSelectors.length === 0) {
    return candidates;
  }

  const allowNoActivityIds =
    ruleSettings.matchTime !== null &&
    ruleSettings.matchTime <= 8000 &&
    ruleSettings.actionMaximum === 1;
  const extraLabels = extraFeatureNodes.map((n) => `#${n.id}`).join("、");

  return candidates.map((candidate) => {
    const mergedMatches: string[] = [];
    const seenSel = new Set<string>();
    for (let i = 0; i < extraSelectors.length; i += 1) {
      const sel = extraSelectors[i];
      if (!seenSel.has(sel)) {
        seenSel.add(sel);
        mergedMatches.push(sel);
      }
    }
    for (let i = 0; i < candidate.rule.matches.length; i += 1) {
      const sel = candidate.rule.matches[i];
      if (!seenSel.has(sel)) {
        seenSel.add(sel);
        mergedMatches.push(sel);
      }
    }
    // 如果主目标原本就在前置中重复出现，确保最后一项仍是主目标 selector，以保动作目标不变。
    const primaryLast = candidate.rule.matches[candidate.rule.matches.length - 1];
    if (
      primaryLast &&
      mergedMatches[mergedMatches.length - 1] !== primaryLast
    ) {
      const idx = mergedMatches.indexOf(primaryLast);
      if (idx >= 0) mergedMatches.splice(idx, 1);
      mergedMatches.push(primaryLast);
    }

    const canFastQuery =
      candidate.rule.fastQuery === true &&
      mergedMatches.every((sel) => canSelectorFastQuery(sel));
    const nextRule = {
      ...candidate.rule,
      matches: mergedMatches,
    };
    if (canFastQuery) {
      nextRule.fastQuery = true;
    } else {
      delete nextRule.fastQuery;
    }
    const nextActionPlan = {
      ...candidate.actionPlan,
      fastQuery: canFastQuery ? true : undefined,
    };
    const nextValidation = validateAppRuleAgainstSnapshot(snapshot, {
      id: snapshot.appId,
      name: snapshot.appInfo?.name ?? snapshot.appId,
      groups: [{ key: 0, name: candidate.groupName, rules: [nextRule] }],
    })[0];
    const nextRisk = scoreCandidate({
      baseScore: candidate.baseScore,
      snapshot,
      plan: candidate.plan,
      rule: nextRule,
      validation: nextValidation,
      allowNoActivityIds,
    });
    return {
      ...candidate,
      rule: nextRule,
      actionPlan: nextActionPlan,
      validation: nextValidation,
      risk: nextRisk,
      debugReasons: [
        `联合补充特征 ${extraLabels}（AND 必须同时出现）`,
        ...candidate.debugReasons,
      ],
    };
  });
}
