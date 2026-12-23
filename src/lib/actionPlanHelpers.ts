/** Split from actionPlan.ts — behavior preserved; public API is re-exported by ./actionPlan. */
import { detectAdSdkForNode } from "../data/adSdkSignatures";
import { nodeArea } from "../types/gkdSnapshot";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { RuleSettings, SelectorPlan } from "../types/ruleDraft";
import { findSafeClickableAncestor } from "./visualTarget";

export function isGenericDismissAction(
  targetNode: NormalizedSnapshotNode,
  relatedNodes: NormalizedSnapshotNode[],
): boolean {
  return [targetNode, ...relatedNodes].some((node) => {
    const value = [
      node.attr.text,
      node.attr.desc,
      node.attr.id,
      node.attr.vid,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return (
      value.includes("跳过") ||
      value.includes("关闭") ||
      value.includes("取消") ||
      value.includes("暂不") ||
      /(^|[_\-.])(skip|close|cancel)([_\-.]|$)/.test(value)
    );
  });
}

export function isCrossLayerPlan(plan: SelectorPlan): boolean {
  return plan.kind === "ancestorDescendant" || plan.kind === "matchesChain";
}

export function hasWebViewContext(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): boolean {
  return [node, ...ancestorsOf(snapshot, node)].some(isWebViewNode);
}

export function hasAdContext(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): boolean {
  return [node, ...ancestorsOf(snapshot, node)].some(isAdLikeNode);
}

export function ancestorsOf(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): NormalizedSnapshotNode[] {
  const ancestors: NormalizedSnapshotNode[] = [];
  let pid = node.pid;
  while (pid >= 0) {
    const parent = snapshot.nodeById.get(pid);
    if (!parent) break;
    ancestors.push(parent);
    pid = parent.pid;
  }
  return ancestors;
}

export function hasSafeClickableAncestor(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): boolean {
  return findSafeClickableAncestor(snapshot, node) !== null;
}

export function isAncestorOf(
  snapshot: ParsedGkdSnapshot,
  ancestor: NormalizedSnapshotNode,
  node: NormalizedSnapshotNode,
): boolean {
  let pid = node.pid;
  while (pid >= 0) {
    if (pid === ancestor.id) return true;
    pid = snapshot.nodeById.get(pid)?.pid ?? -1;
  }
  return false;
}

export function isWebViewNode(node: NormalizedSnapshotNode): boolean {
  return node.attr.name.toLowerCase().includes("webview");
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

export function isLargeAdContainer(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): boolean {
  const screenArea = snapshot.screenWidth * snapshot.screenHeight;
  if (screenArea <= 0) return false;
  return nodeArea(node.attr) / screenArea > 0.35 && isAdLikeNode(node);
}

export function isSmallNativeDismissControl(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): boolean {
  if (!node.attr.clickable) return false;
  const screenArea = snapshot.screenWidth * snapshot.screenHeight;
  const ratio = screenArea > 0 ? nodeArea(node.attr) / screenArea : 1;
  if (ratio > 0.08) return false;

  const value = [node.attr.id, node.attr.vid, node.attr.text, node.attr.desc]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (isDangerousActionNode(node)) return false;
  if (
    value.includes("shade") ||
    value.includes("mask") ||
    value.includes("hotarea") ||
    value.includes("hot_area") ||
    value.includes("click_area") ||
    value.includes("clickarea") ||
    value.includes("ad_click") ||
    value.includes("splash_click")
  ) {
    return false;
  }

  return (
    value.includes("跳过") ||
    value.includes("关闭") ||
    value.includes("skip_ll") ||
    value.includes("skip_btn") ||
    value.includes("sound_and_skip") ||
    value.includes("sound_skip") ||
    value.includes("btn_skip") ||
    value.includes("tv_ad_skip") ||
    value.includes("ad_skip") ||
    value.includes("close") ||
    value.includes("cancel")
  );
}

export function isSmallDismissControlWithContext(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
  relatedNodes: NormalizedSnapshotNode[],
): boolean {
  if (!node.attr.clickable) return false;
  const screenArea = snapshot.screenWidth * snapshot.screenHeight;
  const ratio = screenArea > 0 ? nodeArea(node.attr) / screenArea : 1;
  if (ratio > 0.08) return false;
  if (isDangerousActionNode(node)) return false;

  return isGenericDismissAction(node, relatedNodes);
}

export function isSplashActivity(activityId: string | null | undefined): boolean {
  return (activityId ?? "").toLowerCase().includes("splash");
}

export function isAppEntryAd(settings: RuleSettings): boolean {
  return settings.groupName.includes("开屏") || settings.groupName.includes("全屏广告");
}

export function isDangerousActionNode(node: NormalizedSnapshotNode): boolean {
  const value = [node.attr.text, node.attr.desc, node.attr.id, node.attr.vid]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return [
    "下载",
    "安装",
    "打开",
    "立即打开",
    "查看详情",
    "了解更多",
    "跳转",
    "第三方应用",
    "软件商店",
    "福利",
    "领取",
    "购买",
    "会员",
    "开通",
    "广告热区",
    "hotarea",
    "splashhotarea",
    "shade",
    "mask",
    "click_area",
    "clickarea",
    "click_group",
  ].some((word) => value.includes(word.toLowerCase()));
}

export function uniqueNodes(nodes: NormalizedSnapshotNode[]): NormalizedSnapshotNode[] {
  const seen = new Set<number>();
  return nodes.filter((node) => {
    if (seen.has(node.id)) return false;
    seen.add(node.id);
    return true;
  });
}

export function removeUndefined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined),
  ) as T;
}
