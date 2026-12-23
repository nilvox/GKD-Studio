import type { AiRuleCandidate } from "../../types/aiRuleCandidate";
import { generateRegionSelectorCandidates } from "../regionCandidates";
import {
  evaluateGkdSwipeArg,
  normalizeSwipeArgForCompare,
} from "../swipeExpression";
import { buildCoordinateEnv } from "../swipeGuardrails";
import type {
  NormalizedSnapshotNode,
  NodePickResult,
  ParsedGkdSnapshot,
} from "../../types/gkdSnapshot";
import type {
  GkdSwipeArg,
  RuleSettings,
  SelectorCandidate,
  SwipeDirectionPreset,
} from "../../types/ruleDraft";

export function buildCandidates(
  snapshot: ParsedGkdSnapshot,
  ruleSettings: RuleSettings,
  pickResult: NodePickResult,
  extraFeatureNodes?: NormalizedSnapshotNode[],
): SelectorCandidate[] {
  return generateRegionSelectorCandidates({
    snapshot,
    ruleSettings,
    pickResult,
    extraFeatureNodes,
  });
}

export function getCandidatePrimarySwipeArg(
  candidate: AiRuleCandidate,
): GkdSwipeArg | null {
  for (const group of candidate.app.groups) {
    for (const rule of group.rules) {
      const action = rule.action ?? group.action;
      const swipeArg =
        rule.swipeArg !== undefined ? rule.swipeArg : group.swipeArg;
      if ((action === "swipe" || swipeArg) && swipeArg) return swipeArg;
    }
  }
  return null;
}

export function resolveSwipeArgDirection(
  swipeArg: GkdSwipeArg,
  snapshot: ParsedGkdSnapshot,
  triggerNode: NormalizedSnapshotNode | null,
): SwipeDirectionPreset {
  const evaluation = evaluateGkdSwipeArg(
    swipeArg,
    buildCoordinateEnv(snapshot, triggerNode),
  );
  if (!evaluation.ok || evaluation.isPressOnly) return "custom";
  return evaluation.direction === "custom" ? "custom" : evaluation.direction;
}

export function sameSwipeArg(first: GkdSwipeArg, second: GkdSwipeArg): boolean {
  return (
    JSON.stringify(normalizeSwipeArgForCompare(first)) ===
    JSON.stringify(normalizeSwipeArgForCompare(second))
  );
}

/**
 * 选场景后重算候选，同时保留用户之前手选的卡片（按 matches 匹配）。
 * 单步模式和 flow 模式的每步编辑器都可复用。
 */
export function applyScenarioToCandidates(args: {
  nextSettings: RuleSettings;
  snapshot: ParsedGkdSnapshot;
  pickResult: NodePickResult | null;
  previousCandidates: SelectorCandidate[];
  previousSelectedId: string | null;
  extraFeatureNodes?: NormalizedSnapshotNode[];
}): {
  nextCandidates: SelectorCandidate[];
  nextSelected: SelectorCandidate | null;
} {
  if (!args.pickResult) {
    return { nextCandidates: [], nextSelected: null };
  }
  const nextCandidates = buildCandidates(
    args.snapshot,
    args.nextSettings,
    args.pickResult,
    args.extraFeatureNodes,
  );
  const previousSelected = args.previousCandidates.find(
    (candidate) => candidate.id === args.previousSelectedId,
  );
  const previousMatchesKey =
    previousSelected?.rule.matches.join(" && ") ?? null;
  let nextSelected: SelectorCandidate | null = nextCandidates[0] ?? null;
  if (previousMatchesKey) {
    const kept = nextCandidates.find(
      (candidate) => candidate.rule.matches.join(" && ") === previousMatchesKey,
    );
    if (kept) nextSelected = kept;
  }
  return { nextCandidates, nextSelected };
}
