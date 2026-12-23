/** Split from actionPlan.ts — behavior preserved; public API is re-exported by ./actionPlan. */
import { detectAdSdkForNode } from "../data/adSdkSignatures";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { MvpStrategyName, RuleActionPlan, RuleSettings, SelectorPlan, SelectorValidation } from "../types/ruleDraft";
import { isDynamicActivityId, isDynamicCountdownText } from "./countdownText";
import { parseActivityIdsSetting } from "./activityIds";
import { serializePlan } from "./selectorSerialize";
import { evaluateSwipeGuardrails, resolveSwipeDraftToArg } from "./swipeGuardrails";
import { ancestorsOf, hasAdContext, hasSafeClickableAncestor, hasWebViewContext, isAncestorOf, isAppEntryAd, isCrossLayerPlan, isDangerousActionNode, isGenericDismissAction, isLargeAdContainer, isSmallDismissControlWithContext, isSmallNativeDismissControl, isSplashActivity, isWebViewNode, uniqueNodes } from "./actionPlanHelpers";
import { buildBaseDebugAdvice, pickCountdownDelay, readActionText } from "./actionPlanDiagnose";
import { applyExplicitActionSettings, buildSwipeDebugAdvice } from "./actionPlanApply";

export function buildActionPlan(input: {
  snapshot: ParsedGkdSnapshot;
  pickedNode: NormalizedSnapshotNode;
  plan: SelectorPlan;
  validation: SelectorValidation;
  strategyName: MvpStrategyName;
  ruleSettings: RuleSettings;
}): RuleActionPlan {
  const {
    snapshot,
    pickedNode,
    plan,
    validation,
    strategyName,
    ruleSettings,
  } = input;
  const targetNode = validation.clickNodes[0] ?? pickedNode;
  const relatedNodes = uniqueNodes([
    pickedNode,
    targetNode,
    ...validation.clickNodes,
    ...validation.supportNodes,
    ...ancestorsOf(snapshot, pickedNode),
    ...ancestorsOf(snapshot, targetNode),
  ]);
  const pickedInAdLayer = hasAdContext(snapshot, pickedNode);
  const targetInAdLayer = hasAdContext(snapshot, targetNode);
  const pickedInWebView = hasWebViewContext(snapshot, pickedNode);
  const targetInWebView = hasWebViewContext(snapshot, targetNode);
  const planCrossesLayer = isCrossLayerPlan(plan);
  const hasCountdown = relatedNodes.some((node) =>
    isDynamicCountdownText(readActionText(node)),
  );
  const hasNativeDismissTarget = isSmallNativeDismissControl(snapshot, targetNode);
  const siblingAdSdk =
    pickedNode.pid >= 0
      ? (snapshot.nodeById.get(pickedNode.pid)?.children ?? []).some((id) => {
          const sib = snapshot.nodeById.get(id);
          return Boolean(sib && sib.attr.visibleToUser && detectAdSdkForNode(sib) !== null);
        })
      : false;
  const hasWebOrAdContext =
    targetInWebView ||
    pickedInWebView ||
    planCrossesLayer ||
    relatedNodes.some((node) => isWebViewNode(node)) ||
    (!hasNativeDismissTarget &&
      (targetInAdLayer ||
        pickedInAdLayer ||
        siblingAdSdk ||
        relatedNodes.some((node) => isLargeAdContainer(snapshot, node))));
  const hasDynamicFullscreenContext =
    hasWebOrAdContext ||
    isSplashActivity(snapshot.activityId) ||
    (!hasNativeDismissTarget &&
      relatedNodes.some((node) => isLargeAdContainer(snapshot, node)));
  const rawSnapshotActivity = (snapshot.activityId ?? "").trim();
  const hasDynamicActivity = Boolean(
    rawSnapshotActivity && isDynamicActivityId(rawSnapshotActivity),
  );
  const safeSnapshotActivity = hasDynamicActivity ? "" : rawSnapshotActivity;
  const configuredActivityIds = parseActivityIdsSetting(ruleSettings.activityIds);
  const configuredActivityValue =
    configuredActivityIds.length === 1
      ? configuredActivityIds[0]
      : configuredActivityIds.length > 1
        ? configuredActivityIds
        : undefined;
  const needsActivityGuard =
    configuredActivityIds.length === 0 &&
    Boolean(safeSnapshotActivity) &&
    isGenericDismissAction(targetNode, relatedNodes);
  const hasExplicitNativeSkipButton =
    !pickedInWebView &&
    !targetInWebView &&
    (hasNativeDismissTarget ||
      (targetNode.attr.clickable &&
        isSmallDismissControlWithContext(snapshot, targetNode, relatedNodes)));
  const shouldApplyCountdownRetry =
    hasCountdown &&
    (hasWebOrAdContext ||
      (!hasExplicitNativeSkipButton &&
        !targetNode.attr.clickable &&
        !hasSafeClickableAncestor(snapshot, targetNode)));
  const likelyCoveredStableNode =
    strategyName === "stableResourceSemantic" &&
    pickedInAdLayer &&
    targetNode.id !== pickedNode.id &&
    !isAncestorOf(snapshot, targetNode, pickedNode);
  const actionPlan: RuleActionPlan = {
    rankAdjustment: 0,
    riskNotes: [],
    debugAdvice: buildBaseDebugAdvice(),
  };

  const isSwipeMode = ruleSettings.action === "swipe";

  if (!isSwipeMode) {
    if (hasWebOrAdContext || planCrossesLayer) {
      actionPlan.action = "clickCenter";
      actionPlan.matchRoot = true;
      actionPlan.rankAdjustment += 4;
      if (hasWebOrAdContext) {
        actionPlan.fastQuery = false;
      }
      actionPlan.riskNotes.push(
        "目标处于 WebView/广告容器或跨层级 selector，默认用 clickCenter 并开启 matchRoot。",
      );
    } else if (!targetNode.attr.clickable) {
      actionPlan.action = "clickCenter";
      actionPlan.riskNotes.push(
        "最终点击节点 clickable=false，默认使用 clickCenter 坐标点击，避免 clickNode 无效。",
      );
    }

    if (!targetNode.attr.clickable && hasSafeClickableAncestor(snapshot, targetNode)) {
      actionPlan.rankAdjustment -= 12;
    }
    if (strategyName === "clickableAncestorText") {
      actionPlan.action = "click";
      actionPlan.rankAdjustment += 30;
    }
  }

  if (shouldApplyCountdownRetry) {
    actionPlan.actionDelay = pickCountdownDelay(relatedNodes);
    actionPlan.actionMaximum = 3;
    actionPlan.actionCd = 1000;
    actionPlan.rankAdjustment += 6;
    actionPlan.riskNotes.push(
      "检测到跳过倒计时，延迟点击并允许重试，避免过早点一次后规则休眠。",
    );
  }

  if (needsActivityGuard) {
    actionPlan.activityIds = [safeSnapshotActivity];
    actionPlan.rankAdjustment += 10;
    actionPlan.riskNotes.push(
      "跳过/关闭类泛化动作默认补充当前 Activity，降低误触并减少无效扫描。",
    );
  } else if (configuredActivityIds.length === 0 && hasDynamicActivity) {
    actionPlan.riskNotes.push(
      "当前 Activity 含动态后缀，未自动锁定到 activityIds，避免换实例或 SDK 升级后失配。",
    );
  }

  if (hasDynamicFullscreenContext) {
    actionPlan.activityIds =
      configuredActivityValue ??
      actionPlan.activityIds ??
      // activityId 为 null/空串或动态后缀时不能自动锁死进 activityIds。
      (safeSnapshotActivity ? [safeSnapshotActivity] : undefined);
    actionPlan.forcedTime = 10000;
    actionPlan.matchTime = 10000;
    actionPlan.riskNotes.push(
      "动态全屏广告可能不稳定触发无障碍事件，建议 forcedTime=10000。",
    );
  } else if (ruleSettings.matchTime !== null) {
    actionPlan.matchTime = ruleSettings.matchTime;
  }

  if (isSplashActivity(snapshot.activityId) || isAppEntryAd(ruleSettings)) {
    actionPlan.resetMatch = "app";
  } else if (ruleSettings.resetMatch) {
    actionPlan.resetMatch = ruleSettings.resetMatch;
  }

  if (!shouldApplyCountdownRetry) {
    if (ruleSettings.actionMaximum !== null) {
      actionPlan.actionMaximum = ruleSettings.actionMaximum;
    }
    if (ruleSettings.actionCd !== null) {
      actionPlan.actionCd = ruleSettings.actionCd;
    }
  }

  applyExplicitActionSettings(actionPlan, ruleSettings, {
    hasDynamicFullscreenContext,
    shouldApplyCountdownRetry,
  });

  if (strategyName === "adContainerSkipFallback" && pickedInAdLayer) {
    actionPlan.rankAdjustment += 25;
    actionPlan.riskNotes.push(
      "用户实际点击位于 WebView 广告层，优先把该层的跳过按钮作为动作目标。",
    );
  }

  if (likelyCoveredStableNode) {
    actionPlan.rankAdjustment -= 35;
    actionPlan.riskNotes.push(
      "稳定原生 ID 可能被上层 WebView/广告层遮挡，不能因为资源 ID 稳定就阻断兜底规则。",
    );
  }

  if (!isSwipeMode && isDangerousActionNode(targetNode)) {
    actionPlan.rankAdjustment -= 60;
    actionPlan.riskNotes.push(
      "点击目标疑似下载、打开、详情或广告热区，禁止作为首选动作目标。",
    );
  }

  if (isSwipeMode) {
    actionPlan.action = "swipe";
    const resolved = resolveSwipeDraftToArg(ruleSettings.swipeDraft);
    if (resolved.ok) {
      actionPlan.swipeArg = resolved.swipeArg;
      const report = evaluateSwipeGuardrails({
        swipeArg: resolved.swipeArg,
        snapshot,
        triggerNode: targetNode,
        rule: {
          matches: serializePlan(plan),
          activityIds: ruleSettings.activityIds.trim()
            ? ruleSettings.activityIds
            : undefined,
          matchTime: ruleSettings.matchTime ?? undefined,
          actionMaximum: ruleSettings.actionMaximum ?? undefined,
          actionCd: ruleSettings.actionCd ?? undefined,
        },
      });
      for (let i = 0; i < report.hardErrors.length; i += 1) {
        actionPlan.riskNotes.push(`滑动硬阻断：${report.hardErrors[i]}`);
      }
      for (let i = 0; i < report.softWarnings.length; i += 1) {
        const warning = report.softWarnings[i];
        actionPlan.riskNotes.push(`滑动风险：${warning.label}（${warning.reason}）`);
      }
    } else {
      const firstError = Object.keys(resolved.errors)
        .map((key) => `${key}：${resolved.errors[key]}`)
        .join("；");
      actionPlan.riskNotes.push(`滑动草稿尚不完整，暂不生成 swipeArg：${firstError}`);
    }
    actionPlan.debugAdvice = buildSwipeDebugAdvice();
  }

  return actionPlan;
}
