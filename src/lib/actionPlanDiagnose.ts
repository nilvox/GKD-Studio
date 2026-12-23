/** Split from actionPlan.ts — behavior preserved; public API is re-exported by ./actionPlan. */
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import { isDynamicCountdownText } from "./countdownText";
import { RuleRunDiagnosis, RuleRunObservation } from "./actionPlanTypes";

export function diagnoseRuleRun(
  observation: RuleRunObservation,
): { diagnosis: RuleRunDiagnosis; debugAdvice: string[] } {
  if (observation.clickedWrongTarget) {
    return {
      diagnosis: "dangerous_or_wrong_target",
      debugAdvice: [
        "点错广告或打开详情时，先检查危险 CTA 黑名单、广告热区和 selector 命中节点。",
        ...buildBaseDebugAdvice(),
      ],
    };
  }

  if (observation.uiStateChanged === true) {
    return {
      diagnosis: "success",
      debugAdvice: ["selector 匹配、动作执行后 UI 已变化，规则可进入收紧参数阶段。"],
    };
  }

  if (observation.intermittent) {
    return {
      diagnosis: "unstable_timing_or_refresh",
      debugAdvice: [
        "偶尔关闭偶尔失败时，优先检查 forcedTime、actionDelay、WebView 动态刷新和倒计时变化。",
        ...buildBaseDebugAdvice(),
      ],
    };
  }

  if (!observation.selectorMatched && !observation.hasTriggerRecord) {
    return {
      diagnosis: "selector_failed",
      debugAdvice: [
        "没有触发记录时，优先检查 selector、activityIds、matchRoot 和 matchTime 窗口。",
        ...buildBaseDebugAdvice(),
      ],
    };
  }

  if (
    observation.hasTriggerRecord ||
    observation.selectorMatched ||
    observation.actionExecuted
  ) {
    if (observation.uiStateChanged === false) {
      return {
        diagnosis: "action_failed_or_too_early",
        debugAdvice: [
          "有触发记录但广告没关，说明 selector 已经匹配，优先调整 actionDelay、clickCenter、actionMaximum 和 actionCd。",
          ...buildBaseDebugAdvice(),
        ],
      };
    }
  }

  return {
    diagnosis: "unknown",
    debugAdvice: buildBaseDebugAdvice(),
  };
}

export function buildBaseDebugAdvice(): string[] {
  return [
    "没触发：检查 selector 是否命中、activityIds 是否过窄、是否需要 matchRoot。",
    "有触发但没关：检查 actionDelay、clickCenter、actionMaximum、actionCd。",
    "偶尔关偶尔不关：检查 forcedTime、倒计时变化和 WebView 动态刷新。",
    "点错广告：检查危险 CTA 黑名单、广告热区和大面积可点击容器。",
  ];
}

export function pickCountdownDelay(nodes: NormalizedSnapshotNode[]): number {
  const countdownText = nodes.map(readActionText).find(isDynamicCountdownText);
  const number = countdownText?.match(/\d+/)?.[0];
  if (!number) return 2500;

  return Math.max(2500, Math.min(Number(number) * 800, 3500));
}

export function readActionText(node: NormalizedSnapshotNode): string {
  return node.attr.text ?? node.attr.desc ?? "";
}
