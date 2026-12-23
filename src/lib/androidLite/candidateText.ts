// 候选摘要的纯文本格式化函数，不依赖 React。
import { formatSwipeSummary } from "../swipeGuardrails";
import type { ParsedGkdSnapshot } from "../../types/gkdSnapshot";
import type { RuleSettings, SelectorCandidate } from "../../types/ruleDraft";
export function sameRegionLabel(candidate: SelectorCandidate): string | null {
  const reason = candidate.debugReasons.find((item) => item.startsWith("同框节点 #"));
  return reason ? `同框候选：${reason.replace("同框节点 ", "")}` : null;
}

export function riskLabel(level: SelectorCandidate["risk"]["level"]): string {
  if (level === "low") return "低风险";
  if (level === "medium") return "中风险";
  return "高风险";
}

export function humanStrategyTitle(strategyName: SelectorCandidate["strategyName"]): string {
  const titles: Record<SelectorCandidate["strategyName"], string> = {
    stableResourceSemantic: "稳定资源 + 跳过语义",
    exactVid: "控件 vid 定位",
    exactId: "完整 id 定位",
    exactDesc: "无障碍描述定位",
    typePlusExactAttr: "控件类型收窄",
    exactTextWithContext: "上下文保护短文本",
    textSkipGuarded: "开屏跳过按钮",
  clickableAncestorText: "角标改点可点容器",
    clickParentDirectChildText: "点击可点父节点",
    clickParentByChildIdVid: "子控件定位父点击",
    simpleSiblingCancelVsCTA: "旁边按钮确认位置",
    simpleContextRelation: "同层提示确认位置",
    ambiguousTargetNarrowing: "多命中自动收窄",
    imageCloseButton: "图片关闭按钮",
    structuralTargetFallback: "匿名控件结构定位",
    adContainerSkipFallback: "广告容器内跳过兜底",
    clickableAncestorFallback: "可点击父区域兜底",
    visibleNodeFallback: "可见节点兜底",
    negativeActionVariantUnion: "否定动作变体合并",
  };
  return titles[strategyName];
}

export function humanStrategyDesc(candidate: SelectorCandidate): string {
  const hitText =
    candidate.validation.hitCount === 1
      ? "当前快照唯一命中"
      : `当前快照命中 ${candidate.validation.hitCount} 个`;
  const suffix: Record<SelectorCandidate["strategyName"], string> = {
    stableResourceSemantic: "优先避开倒计时文本",
    exactVid: "通常比文本更稳定",
    exactId: "适合原生控件",
    exactDesc: "适合关闭图标或无文字按钮",
    typePlusExactAttr: "比裸文本更稳",
    exactTextWithContext: "适合取消、暂不、关闭这类短词",
    textSkipGuarded: "限制尺寸、长度和可见性",
    clickableAncestorText: "数字角标不可点时，改点带标签的可点父容器",
    clickParentDirectChildText: "文字不可点时使用",
    clickParentByChildIdVid: "图标在子层、热区在父层时使用",
    simpleSiblingCancelVsCTA: "避免点到升级、允许等正向按钮",
    simpleContextRelation: "适合简单弹窗结构",
    ambiguousTargetNarrowing: "用唯一祖先或相邻文字排除同名控件",
    imageCloseButton: "目标是无文字图片按钮，用可点击性和尺寸锁定，换分辨率需复核",
    structuralTargetFallback: "用 childCount/尺寸/index 区分匿名控件，需复核",
    adContainerSkipFallback: "适合作为 WebView 广告兜底",
    clickableAncestorFallback: "目标无稳定属性时的低分兜底",
    visibleNodeFallback: "避免候选为空，需人工复核",
    negativeActionVariantUnion: "合并同义否定词，跨 App 复用",
  };
  return `${hitText}，${suffix[candidate.strategyName]}`;
}

export function formatScoreNote(candidate: SelectorCandidate): string {
  const penalty =
    candidate.risk.penaltyScore < 0 ? ` ${candidate.risk.penaltyScore}` : "";
  const rank =
    candidate.actionPlan.rankAdjustment !== 0
      ? `；执行策略排序 ${
          candidate.actionPlan.rankAdjustment > 0 ? "+" : ""
        }${candidate.actionPlan.rankAdjustment}`
      : "";

  return `评分 = min(100, 基础分和加分 ${candidate.risk.positiveScore})${penalty} = ${candidate.risk.finalScore}${rank}`;
}

export function formatCandidateAction(candidate: SelectorCandidate): string {
  const plan = candidate.actionPlan;
  const swipeArg = plan.swipeArg ?? candidate.rule.swipeArg;
  const isSwipe =
    plan.action === "swipe" ||
    candidate.rule.action === "swipe" ||
    Boolean(swipeArg);
  const parts = [
    isSwipe
      ? `滑动（${swipeArg ? formatSwipeSummary(swipeArg) : "缺少轨迹"}）`
      : plan.action
        ? `action=${plan.action}`
        : "",
    plan.actionDelay ? `delay=${plan.actionDelay}` : "",
    plan.actionMaximum ? `max=${plan.actionMaximum}` : "",
    plan.actionCd ? `cd=${plan.actionCd}` : "",
    plan.forcedTime ? `forced=${plan.forcedTime}` : "",
    plan.matchRoot ? "matchRoot" : "",
  ].filter(Boolean);

  return parts.length ? parts.join(" / ") : "默认点击";
}

export function reconcileActivity(
  current: RuleSettings,
  previousSnapshot: ParsedGkdSnapshot | null,
  nextSnapshot: ParsedGkdSnapshot,
): RuleSettings {
  if (!previousSnapshot) return current;
  if (current.activityIds.trim() !== previousSnapshot.activityId) return current;
  return {
    ...current,
    activityIds: nextSnapshot.activityId ?? "",
  };
}

/** 取 Activity 路径最后两段用于短展示；桌面/系统界面快照的 activityId 可能为 null。 */
export function shortActivity(activityId: string | null | undefined): string {
  return activityId?.split(".").slice(-2).join(".") ?? "未知页面";
}
