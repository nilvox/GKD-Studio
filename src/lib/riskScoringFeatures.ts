/** Split from riskScoring.ts — behavior preserved; public API is re-exported by ./riskScoring. */
import { DANGEROUS_CLICK_WORDS, GENERIC_ACTION_TEXT } from "../data/riskWords";
import { isDynamicActivityId } from "./countdownText";
import { nodeArea } from "../types/gkdSnapshot";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { RiskItem, RuleDraft, SelectorPlan } from "../types/ruleDraft";
import { detectSwipeAnchor } from "./swipeExpression";
import { getPlanSelectors, usesExactDynamicCountdownText, usesUnprotectedGenericText } from "./riskScoringDetect";

export function addHitCountScore(items: RiskItem[], hitCount: number): void {
  if (hitCount === 1) {
    items.push({
      label: "唯一命中",
      value: 18,
      reason: "当前快照只命中一个点击目标",
    });
    return;
  }

  if (hitCount === 0) {
    items.push({
      label: "未命中",
      value: -50,
      reason: "生成 selector 在当前快照没有点击目标",
    });
    return;
  }

  items.push({
    label: "多命中",
    value: -12 * (hitCount - 1),
    reason: `当前快照命中 ${hitCount} 个点击目标`,
  });
}

export function addActivityScore(
  items: RiskItem[],
  activityIds: string | string[] | undefined,
  allowNoActivityIds: boolean,
): void {
  const normalizedIds = (
    Array.isArray(activityIds) ? activityIds : activityIds ? [activityIds] : []
  )
    .map((id) => id.trim())
    .filter(Boolean);

  if (normalizedIds.length > 0) {
    if (normalizedIds.some((id) => isDynamicActivityId(id))) {
      items.push({
        label: "动态 activityIds",
        value: -15,
        reason: "activityIds 含运行期或 SDK 动态后缀，换实例或升级后易失配",
      });
    } else {
      items.push({
        label: "activityIds",
        value: 12,
        reason: "规则被限制在当前 Activity",
      });
    }
  } else if (allowNoActivityIds) {
    items.push({
      label: "短窗口替代",
      value: 4,
      reason: "未限制 Activity，但有短窗口/单次点击约束",
    });
  } else {
    items.push({
      label: "缺少 activityIds",
      value: -18,
      reason: "非明确开屏场景不建议裸 selector",
    });
  }
}

export function addBoundsScore(
  items: RiskItem[],
  snapshot: ParsedGkdSnapshot,
  target: NormalizedSnapshotNode | null,
  rule: RuleDraft,
): void {
  if (!target) return;
  const screenArea = snapshot.screenWidth * snapshot.screenHeight;
  const ratio = screenArea > 0 ? nodeArea(target.attr) / screenArea : 1;
  const isSwipe = rule.action === "swipe";

  if (isSwipe) {
    if (ratio <= 0.03) {
      items.push({
        label: "小目标",
        value: 12,
        reason: "触发节点面积不超过屏幕 3%",
      });
      return;
    }
    if (ratio <= 0.08) {
      items.push({
        label: "目标尺寸",
        value: 6,
        reason: "触发节点面积不超过屏幕 8%",
      });
      return;
    }
    const anchor = rule.swipeArg ? detectSwipeAnchor(rule.swipeArg) : "screen";
    const hasSemantic = Boolean(
      target.attr.text || target.attr.desc || target.attr.id || target.attr.vid,
    );
    if (anchor === "node") {
      // 按节点滑动允许卡片/列表容器：仅在近乎整屏且无任何语义锚点时给轻警示。
      if (ratio > 0.9 && !hasSemantic) {
        items.push({
          label: "整屏无锚点容器",
          value: -10,
          reason: "按节点滑动的触发节点几乎覆盖整屏且无文字/资源锚点，可能是误选的背景容器。",
        });
      }
      return;
    }
    // 按屏幕滑动：仅在无具体 text/desc/id/vid 的泛化整屏容器时保留误触警示。
    if (!hasSemantic && ratio > 0.85) {
      items.push({
        label: "全屏目标",
        value: -60,
        reason: "触发节点几乎覆盖全屏且无文字/资源锚点，极可能是背景遮罩或广告容器",
      });
    } else if (!hasSemantic && ratio > 0.35) {
      items.push({
        label: "目标过大",
        value: -35,
        reason: "触发节点面积超过屏幕 35% 且无具体锚点，可能是泛化整屏容器",
      });
    }
    return;
  }

  if (ratio <= 0.03) {
    items.push({
      label: "小目标",
      value: 12,
      reason: "点击目标面积不超过屏幕 3%",
    });
    return;
  }

  if (ratio <= 0.08) {
    items.push({
      label: "目标尺寸",
      value: 6,
      reason: "点击目标面积不超过屏幕 8%",
    });
    return;
  }

  if (ratio > 0.85) {
    items.push({
      label: "全屏目标",
      value: -60,
      reason: "点击目标几乎覆盖全屏，极可能是背景遮罩或广告容器",
    });
    return;
  }

  if (ratio > 0.35) {
    items.push({
      label: "目标过大",
      value: -35,
      reason: "点击目标面积超过屏幕 35%",
    });
    return;
  }

  if (ratio > 0.2) {
    items.push({
      label: "目标偏大",
      value: -18,
      reason: "点击目标面积超过屏幕 20%",
    });
  }
}

export function addClickableScore(
  items: RiskItem[],
  target: NormalizedSnapshotNode | null,
  action?: string,
): void {
  if (!target) return;
  // 滑动规则不依赖节点是否可点击：trigger node 无需 clickable，完全豁免点击降权。
  if (action === "swipe") return;

  if (target.attr.clickable) {
    items.push({
      label: "可点击目标",
      value: 8,
      reason: "最终点击节点本身 clickable=true",
    });
  } else if (action === "clickCenter" || action === "longClickCenter") {
    items.push({
      label: "不可点击目标",
      value: -8,
      reason: "最终点击节点不可点击，已使用 clickCenter 坐标点击",
    });
  } else {
    items.push({
      label: "不可点击且未坐标点击",
      value: -22,
      reason: "最终点击节点 clickable=false 且未使用 clickCenter，无障碍点击可能无效",
    });
  }
}

export function addAnonymousAnchorScore(items: RiskItem[], plan: SelectorPlan): void {
  const hasSemanticAnchor = getPlanSelectors(plan).some((selector) =>
    selector.conditions.some(
      (condition) =>
        condition.attr === "id" ||
        condition.attr === "vid" ||
        condition.attr === "text" ||
        condition.attr === "desc",
    ),
  );
  if (hasSemanticAnchor) return;
  items.push({
    label: "无语义锚点",
    value: -35,
    reason: "纯匿名结构选择器缺少文字或资源 ID 锚点，同页面极易误触",
  });
}

export function addTextRiskScore(
  items: RiskItem[],
  clickNodes: NormalizedSnapshotNode[],
  plan: SelectorPlan,
  action?: string,
): void {
  if (clickNodes.length === 0) return;

  // 滑动规则不会点进下载/详情，豁免危险 CTA 词的点击误触重罚。
  if (action !== "swipe") {
    const hasDangerousHit = clickNodes.some((node) => {
      const nodeText = [
        node.attr.text,
        node.attr.desc,
        node.attr.id,
        node.attr.vid,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return DANGEROUS_CLICK_WORDS.some((word) =>
        nodeText.includes(word.toLowerCase()),
      );
    });

    if (hasDangerousHit) {
      items.push({
        label: "危险 CTA",
        value: -90,
        reason:
          clickNodes.length > 1
            ? "命中集合中包含下载、安装、打开等高危 CTA 节点"
            : "最终点击目标含下载、安装、打开等高危词",
      });
    }
  }

  const target = clickNodes[0];
  const text = target.attr.text ?? target.attr.desc ?? "";
  if (
    text &&
    GENERIC_ACTION_TEXT.includes(text) &&
    usesUnprotectedGenericText(plan, text)
  ) {
    items.push({
      label: "泛化短词",
      value: -20,
      reason: "短动作词缺少上下文 selector",
    });
  }
}

export function addDynamicCountdownScore(items: RiskItem[], plan: SelectorPlan): void {
  if (!usesExactDynamicCountdownText(plan)) return;

  items.push({
    label: "动态倒计时",
    value: -45,
    reason: "selector 匹配了含具体秒数的跳过倒计时文本，跨秒数不稳定",
  });
}
