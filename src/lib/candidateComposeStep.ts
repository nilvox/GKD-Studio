import { GKD_ACTION_VALUES } from "../data/composeCapabilities";
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { ComposeStep } from "../types/ruleComposer";
import type { SelectorCandidate } from "../types/ruleDraft";
import { composeSwipeFromGkd } from "./androidLite/swipe";
import { createComposeStep } from "./ruleComposer";

/**
 * 把已选候选转换成组装面板步骤。
 *
 * 候选步骤必须忠实保留候选自己的匹配器和动作；跨步骤的“上次选择”默认值只用于
 * 手动新建步骤，禁止在这里覆盖候选字段，否则会把上一条规则的记忆带进新规则。
 */
export function createCandidateComposeStep(
  snapshot: ParsedGkdSnapshot,
  candidate: SelectorCandidate,
  targetNodeId: number,
  stepId: string,
): ComposeStep | null {
  const created = createComposeStep(snapshot, targetNodeId, stepId);
  if (!created) return null;

  const rule = candidate.rule;
  const step: ComposeStep = {
    ...created,
    selectorForm: "full",
    contextMode: "target",
    matchesOverride: [...rule.matches],
    ruleName: candidate.title,
  };

  if (rule.action && GKD_ACTION_VALUES.has(rule.action)) {
    step.action = rule.action as ComposeStep["action"];
  } else {
    step.action = created.action;
  }
  step.actionDelay = rule.actionDelay ?? null;
  step.actionCd = rule.actionCd ?? null;
  step.actionMaximum = rule.actionMaximum ?? null;
  step.matchTime = rule.matchTime ?? null;
  step.resetMatch = rule.resetMatch ?? "";
  step.matchRoot = rule.matchRoot ?? null;
  step.fastQuery = rule.fastQuery ?? null;
  step.activityIds = Array.isArray(rule.activityIds)
    ? [...rule.activityIds]
    : rule.activityIds
      ? [rule.activityIds]
      : [];
  if (step.activityIds.length === 0 && snapshot.activityId) {
    step.activityIds = [snapshot.activityId];
  }
  if (rule.position) step.position = rule.position;
  if (rule.action === "swipe" && rule.swipeArg) {
    step.swipeArg = composeSwipeFromGkd(
      rule.swipeArg,
      snapshot,
      snapshot.nodeById.get(targetNodeId) ?? null,
    );
    step.swipeArgOverride = rule.swipeArg;
  }
  const asArray = (raw: unknown): unknown[] =>
    raw === undefined || raw === null ? [] : Array.isArray(raw) ? raw : [raw];
  const copyStrings = (raw: unknown): string[] | undefined => {
    const list = asArray(raw).filter((item): item is string => typeof item === "string");
    return list.length > 0 ? [...list] : undefined;
  };
  const copyNumbers = (raw: unknown): number[] | undefined => {
    const list = asArray(raw).filter((item): item is number => Number.isSafeInteger(item));
    return list.length > 0 ? [...list] : undefined;
  };
  const anyMatches = copyStrings(rule.anyMatches);
  if (anyMatches) step.anyMatches = anyMatches;
  const excludeMatches = copyStrings(rule.excludeMatches);
  if (excludeMatches) step.excludeMatches = excludeMatches;
  const excludeAllMatches = copyStrings(rule.excludeAllMatches);
  if (excludeAllMatches) step.excludeAllMatches = excludeAllMatches;
  const preKeys = copyNumbers(rule.preKeys);
  if (preKeys) step.preKeys = preKeys;
  step.matchDelay = rule.matchDelay ?? null;
  step.forcedTime = rule.forcedTime ?? null;
  step.order = rule.order ?? null;
  step.priorityTime = rule.priorityTime ?? null;
  step.priorityActionMaximum = rule.priorityActionMaximum ?? null;
  step.actionCdKey = rule.actionCdKey ?? null;
  step.actionMaximumKey = rule.actionMaximumKey ?? null;
  step.versionCode = rule.versionCode ?? null;
  step.versionName = rule.versionName ?? null;
  const excludeSnapshotUrls = copyStrings(rule.excludeSnapshotUrls);
  if (excludeSnapshotUrls) step.excludeSnapshotUrls = excludeSnapshotUrls;
  const excludeActivityIds = copyStrings(rule.excludeActivityIds);
  if (excludeActivityIds) step.excludeActivityIds = excludeActivityIds;
  const globalRule = rule as typeof rule & {
    matchAnyApp?: boolean;
    matchLauncher?: boolean;
    matchSystemApp?: boolean;
    apps?: ComposeStep["apps"];
  };
  if (globalRule.matchAnyApp !== undefined) step.matchAnyApp = globalRule.matchAnyApp;
  if (globalRule.matchLauncher !== undefined) step.matchLauncher = globalRule.matchLauncher;
  if (globalRule.matchSystemApp !== undefined) step.matchSystemApp = globalRule.matchSystemApp;
  if (globalRule.apps !== undefined) step.apps = globalRule.apps;
  return step;
}
