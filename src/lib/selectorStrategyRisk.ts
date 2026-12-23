/** Split from selectorStrategies.ts — behavior preserved; public API is re-exported by ./selectorStrategies. */
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { GenerationContext } from "../types/ruleDraft";
import { parseActivityIdsSetting } from "./activityIds";

export function hasStableActionResource(node: NormalizedSnapshotNode): boolean {
  const resource = `${node.attr.id ?? ""} ${node.attr.vid ?? ""}`.toLowerCase();
  if (isAdSdkOverlayResource(resource)) return false;

  return /(^|[_\-.])(skip|close|cancel)([_\-.]|$)/.test(resource) ||
    resource.includes("skipad") ||
    resource.includes("skipview") ||
    resource.includes("skipbtn") ||
    resource.includes("closebtn") ||
    resource.includes("tv_ad_skip") ||
    resource.includes("ad_skip") ||
    resource.includes("btn_skip") ||
    resource.includes("btn_close") ||
    resource.includes("_close") ||
    resource.includes("_cancel");
}

export function stableActionResourceScore(node: NormalizedSnapshotNode): number {
  const resource = `${node.attr.id ?? ""} ${node.attr.vid ?? ""}`.toLowerCase();

  if (
    resource.includes("skip_ll") ||
    resource.includes("skip_btn") ||
    resource.includes("btn_skip") ||
    resource.includes("tv_ad_skip") ||
    resource.includes("ad_skip")
  ) {
    return 99;
  }

  if (
    resource.includes("sound_and_skip") ||
    resource.includes("sound_skip") ||
    resource.includes("skip_layout")
  ) {
    return 90;
  }

  return 98;
}

export function isGenericSkipContainer(node: NormalizedSnapshotNode): boolean {
  const resource = `${node.attr.id ?? ""} ${node.attr.vid ?? ""}`.toLowerCase();
  return (
    resource.includes("sound_and_skip") ||
    resource.includes("sound_skip") ||
    resource.includes("skip_layout")
  );
}

export function hasPreferredSkipControlDescendant(
  context: GenerationContext,
  node: NormalizedSnapshotNode,
): boolean {
  return context.snapshot.nodes.some((candidate) => {
    if (candidate.id === node.id || !candidate.attr.visibleToUser) return false;
    if (!isDescendantOf(context, candidate, node)) return false;
    return stableActionResourceScore(candidate) > stableActionResourceScore(node);
  });
}

export function hasClickableActionResourceAncestor(
  context: GenerationContext,
  node: NormalizedSnapshotNode,
): boolean {
  let pid = node.pid;
  let depth = 0;
  while (pid >= 0 && depth < 3) {
    const ancestor = context.snapshot.nodeById.get(pid);
    if (!ancestor) break;
    if (
      ancestor.attr.clickable &&
      ancestor.attr.visibleToUser &&
      hasStableActionResource(ancestor) &&
      !isDangerousActionNode(ancestor)
    ) {
      return true;
    }
    pid = ancestor.pid;
    depth += 1;
  }
  return false;
}

export function isAdContainerNode(node: NormalizedSnapshotNode): boolean {
  const value = `${node.attr.id ?? ""} ${node.attr.vid ?? ""} ${node.attr.name}`.toLowerCase();
  if (
    value.includes("skip") ||
    value.includes("click_group") ||
    value.includes("shade") ||
    value.includes("mask")
  ) {
    return false;
  }
  return (
    value.includes("advert") ||
    value.includes("splash") ||
    value.includes("nativead") ||
    value.includes("ptgadvertlayout") ||
    /\bad\b/.test(value)
  );
}

export function isDangerousActionNode(node: NormalizedSnapshotNode): boolean {
  const value = [
    node.attr.text,
    node.attr.desc,
    node.attr.id,
    node.attr.vid,
  ]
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

export function isAdSdkOverlayResource(resource: string): boolean {
  const hasSkipOrClose =
    resource.includes("skip") ||
    resource.includes("close") ||
    resource.includes("cancel");
  const hasOverlaySignal =
    resource.includes("shade") ||
    resource.includes("mask") ||
    resource.includes("hotarea") ||
    resource.includes("hot_area") ||
    resource.includes("click_area") ||
    resource.includes("clickarea") ||
    resource.includes("click_group") ||
    resource.includes("ad_click") ||
    resource.includes("splash_click");

  return hasOverlaySignal && (hasSkipOrClose || resource.includes("click_group"));
}

export function isDescendantOf(
  context: GenerationContext,
  node: NormalizedSnapshotNode,
  ancestor: NormalizedSnapshotNode,
): boolean {
  let pid = node.pid;
  while (pid >= 0) {
    if (pid === ancestor.id) return true;
    pid = context.snapshot.nodeById.get(pid)?.pid ?? -1;
  }
  return false;
}

export function hasShortOneShotWindow(
  settings: GenerationContext["ruleSettings"],
): boolean {
  return (
    parseActivityIdsSetting(settings.activityIds).length === 0 &&
    settings.matchTime !== null &&
    settings.matchTime <= 30000 &&
    settings.actionMaximum === 1 &&
    (settings.resetMatch === "app" || settings.resetMatch === "match")
  );
}
