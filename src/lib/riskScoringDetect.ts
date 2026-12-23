/** Split from riskScoring.ts — behavior preserved; public API is re-exported by ./riskScoring. */
import { detectAdSdkForNode } from "../data/adSdkSignatures";
import { isDynamicCountdownText } from "./countdownText";
import { nodeArea } from "../types/gkdSnapshot";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { SelectorPlan, SimpleSelector } from "../types/ruleDraft";

export function hasContext(plan: SelectorPlan): boolean {
  return (
    plan.kind === "matchesChain" ||
    plan.kind === "contextSibling" ||
    plan.kind === "sibling"
  );
}

export function usesUnprotectedGenericText(plan: SelectorPlan, text: string): boolean {
  if (hasContext(plan)) return false;
  if (hasGuardedTextSelector(plan)) return false;

  switch (plan.kind) {
    case "simple":
      return selectorUsesGenericText(plan.selector, text);
    case "parentChild":
      return (
        selectorUsesGenericText(plan.child, text) ||
        selectorUsesGenericText(plan.parent, text)
      );
    case "sibling":
    case "contextSibling":
    case "matchesChain":
      return false;
    case "ancestorDescendant":
      return (
        selectorUsesGenericText(plan.descendant, text) ||
        selectorUsesGenericText(plan.ancestor, text)
      );
    case "expression":
      return false;
  }
}

export function hasGuardedTextSelector(plan: SelectorPlan): boolean {
  const selectors = getPlanSelectors(plan);
  return selectors.some((selector) => {
    const hasText = selector.conditions.some((condition) => {
      return condition.attr === "text" || condition.attr === "desc";
    });
    if (!hasText) return false;

    const guardAttrs = new Set(selector.conditions.map((condition) => condition.attr));
    return (
      (guardAttrs.has("text.length") && guardAttrs.has("visibleToUser")) ||
      (hasStableResourceAnchor(selector) && guardAttrs.has("visibleToUser"))
    );
  });
}

export function hasStableResourceAnchor(selector: SimpleSelector): boolean {
  return selector.conditions.some((condition) => {
    return (
      (condition.attr === "id" || condition.attr === "vid") &&
      condition.op === "eq"
    );
  });
}

export function selectorUsesGenericText(
  selector: SimpleSelector,
  text: string,
): boolean {
  return selector.conditions.some((condition) => {
    if (condition.attr !== "text" && condition.attr !== "desc") return false;
    const value = String(condition.value);
    return value === text || text.includes(value) || value.includes(text);
  });
}

export function usesExactDynamicCountdownText(plan: SelectorPlan): boolean {
  return getPlanSelectors(plan).some((selector) =>
    selector.conditions.some((condition) => {
      if (condition.attr !== "text" && condition.attr !== "desc") return false;
      const value = String(condition.value).trim();
      if (!value) return false;
      if (condition.op === "eq") {
        return isDynamicCountdownText(value);
      }
      if (
        condition.op === "startsWith" ||
        condition.op === "contains" ||
        condition.op === "endsWith"
      ) {
        return isCountdownDigitLiteral(value);
      }
      return false;
    }),
  );
}

export function isCountdownDigitLiteral(value: string): boolean {
  if (isDynamicCountdownText(value)) return true;
  if (/^(?:跳过|skip)[\s|｜·•:：\-/()（）]*\d+/i.test(value)) return true;
  if (/\d+[\s|｜·•:：\-/()（）]*(?:s|秒)?[\s|｜·•:：\-/()（）]*后?[\s|｜·•:：\-/()（）]*(?:跳过|skip)/i.test(value)) {
    return true;
  }
  if (/^\(?（?\d+\s*(?:s|秒)[)）]?$/i.test(value)) return true;
  return false;
}

export function hasAdAncestor(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): boolean {
  let pid = node.pid;
  while (pid >= 0) {
    const parent = snapshot.nodeById.get(pid);
    if (!parent) return false;
    if (isAdLikeNode(parent)) return true;
    pid = parent.pid;
  }
  return false;
}

export function isLargeAdHotArea(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): boolean {
  const screenArea = snapshot.screenWidth * snapshot.screenHeight;
  const ratio = screenArea > 0 ? nodeArea(node.attr) / screenArea : 1;
  return ratio > 0.2 && isAdLikeNode(node);
}

export function isAdSdkOverlayTarget(node: NormalizedSnapshotNode): boolean {
  const value = [node.attr.id, node.attr.vid, node.attr.desc, node.attr.text]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const hasSkipOrClose =
    value.includes("skip") ||
    value.includes("跳过") ||
    value.includes("close") ||
    value.includes("关闭");
  const hasOverlaySignal =
    value.includes("shade") ||
    value.includes("mask") ||
    value.includes("hotarea") ||
    value.includes("hot_area") ||
    value.includes("click_area") ||
    value.includes("clickarea") ||
    value.includes("click_group") ||
    value.includes("ad_click") ||
    value.includes("splash_click");

  return hasOverlaySignal && (hasSkipOrClose || isAdLikeValue(value) || value.includes("click_group"));
}

export function isAdLikeValue(value: string): boolean {
  return (
    value.includes("advert") ||
    value.includes("splash") ||
    value.includes("interstitial") ||
    value.includes("nativead") ||
    value.includes("ad_") ||
    value.includes("_ad")
  );
}

export function isAdLikeNode(node: NormalizedSnapshotNode): boolean {
  if (detectAdSdkForNode(node) !== null) return true;
  const value = `${node.attr.id ?? ""} ${node.attr.vid ?? ""} ${node.attr.name}`.toLowerCase();
  return (
    value.includes("advert") ||
    value.includes("splash") ||
    value.includes("interstitial") ||
    value.includes("nativead") ||
    value.includes("ptgadvertlayout") ||
    value.includes("hotarea") ||
    /\bad\b/.test(value)
  );
}

export function isSkipOrCloseNode(node: NormalizedSnapshotNode): boolean {
  const value = [node.attr.text, node.attr.desc, node.attr.id, node.attr.vid]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return (
    value.includes("跳过") ||
    value.includes("关闭") ||
    value.includes("skip") ||
    value.includes("close") ||
    value.includes("cancel")
  );
}

export function getPlanSelectors(plan: SelectorPlan): SimpleSelector[] {
  switch (plan.kind) {
    case "simple":
      return [plan.selector];
    case "parentChild":
      return [plan.parent, plan.child];
    case "sibling":
      return [plan.target, plan.neighbor];
    case "contextSibling":
      return [plan.context, plan.target];
    case "matchesChain":
      return [plan.context, plan.target];
    case "ancestorDescendant":
      return [plan.ancestor, plan.descendant];
    case "expression":
      return [];
  }
}
