/** Split from actionPlan.ts — behavior preserved; public API is re-exported by ./actionPlan. */
import { DEFAULT_RULE_SETTINGS } from "../data/ruleSettings";
import type { RuleActionPlan, RuleDraft, RuleSettings } from "../types/ruleDraft";
import { removeUndefined } from "./actionPlanHelpers";

export function buildSwipeDebugAdvice(): string[] {
  return [
    "滑动没生效：到 GKD 设置开启「轨迹提示」，核对绿/橙落点与时长是否贴合触发节点。",
    "滑不动：把起点挪离屏幕边缘手势区，或改用「按屏幕滑动」并加大起终点距离。",
    "反复狂滑：给选择器补 [visibleToUser=true]，并锁定 activityIds 或设置 actionMaximum/actionCd。",
  ];
}

export function applyExplicitActionSettings(
  actionPlan: RuleActionPlan,
  ruleSettings: RuleSettings,
  context: {
    hasDynamicFullscreenContext: boolean;
    shouldApplyCountdownRetry: boolean;
  },
): void {
  const isDefaultSplashPreset =
    ruleSettings.groupName === DEFAULT_RULE_SETTINGS.groupName &&
    ruleSettings.resetMatch === DEFAULT_RULE_SETTINGS.resetMatch;

  if (ruleSettings.action) {
    actionPlan.action = ruleSettings.action;
  }
  if (ruleSettings.actionDelay !== null && ruleSettings.actionDelay !== undefined) {
    actionPlan.actionDelay = ruleSettings.actionDelay;
  }
  if (ruleSettings.forcedTime !== null && ruleSettings.forcedTime !== undefined) {
    actionPlan.forcedTime = ruleSettings.forcedTime;
  }
  if (ruleSettings.matchRoot !== null && ruleSettings.matchRoot !== undefined) {
    actionPlan.matchRoot = ruleSettings.matchRoot;
  }
  if (ruleSettings.matchTime !== null && ruleSettings.matchTime !== undefined) {
    const keepDynamicMatchTime =
      context.hasDynamicFullscreenContext &&
      isDefaultSplashPreset &&
      ruleSettings.matchTime === DEFAULT_RULE_SETTINGS.matchTime;
    if (!keepDynamicMatchTime) {
      actionPlan.matchTime = ruleSettings.matchTime;
    }
  }
  if (ruleSettings.actionMaximum !== null && ruleSettings.actionMaximum !== undefined) {
    const keepCountdownMaximum =
      context.shouldApplyCountdownRetry &&
      isDefaultSplashPreset &&
      ruleSettings.actionMaximum === DEFAULT_RULE_SETTINGS.actionMaximum;
    if (!keepCountdownMaximum) {
      actionPlan.actionMaximum = ruleSettings.actionMaximum;
    }
  }
  if (ruleSettings.actionCd !== null && ruleSettings.actionCd !== undefined) {
    actionPlan.actionCd = ruleSettings.actionCd;
  }
}

export function applyActionPlanToRule(
  rule: RuleDraft,
  actionPlan: RuleActionPlan,
): RuleDraft {
  const nextFastQuery =
    actionPlan.fastQuery === false
      ? undefined
      : actionPlan.fastQuery ?? rule.fastQuery;
  const finalAction = actionPlan.action ?? rule.action;
  const nextSwipeArg =
    finalAction === "swipe" ? actionPlan.swipeArg ?? rule.swipeArg : undefined;
  return removeUndefined({
    ...rule,
    fastQuery: nextFastQuery,
    activityIds: actionPlan.activityIds ?? rule.activityIds,
    action: actionPlan.action,
    actionDelay: actionPlan.actionDelay,
    matchTime: actionPlan.matchTime,
    actionMaximum: actionPlan.actionMaximum,
    actionCd: actionPlan.actionCd,
    forcedTime: actionPlan.forcedTime,
    matchRoot: actionPlan.matchRoot,
    resetMatch: actionPlan.resetMatch,
    swipeArg: nextSwipeArg,
    position: finalAction === "swipe" ? undefined : rule.position,
  });
}
