/** Split from selectorStrategies.ts — behavior preserved; public API is re-exported by ./selectorStrategies. */
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { SimpleSelector } from "../types/ruleDraft";
import { exactSelector } from "./selectorSerialize";
import { isMachineAssetText, isObfuscatedResourceId, resourceText, semanticTextPrefix, shortTypeName } from "./selectorStrategyNodeText";

export function preferredTextualAttr(
  node: NormalizedSnapshotNode,
): { key: "text" | "desc"; value: string } | null {
  if (node.attr.text && !isMachineAssetText(node.attr.text)) {
    return { key: "text", value: node.attr.text };
  }
  if (node.attr.desc && !isMachineAssetText(node.attr.desc)) {
    return { key: "desc", value: node.attr.desc };
  }
  return null;
}

export function childStableSelector(node: NormalizedSnapshotNode): SimpleSelector | null {
  if (node.attr.vid && !isObfuscatedResourceId(node.attr.vid)) {
    return exactSelector("vid", node.attr.vid, shortTypeName(node));
  }
  if (node.attr.id && !isObfuscatedResourceId(node.attr.id)) {
    return exactSelector("id", node.attr.id, shortTypeName(node));
  }
  if (node.attr.desc && !isMachineAssetText(node.attr.desc)) {
    return exactSelector("desc", node.attr.desc, shortTypeName(node));
  }
  return null;
}

export function stableResourceSelector(node: NormalizedSnapshotNode): SimpleSelector | null {
  const resourceAttr = node.attr.vid ? "vid" : node.attr.id ? "id" : null;
  const resourceValue = node.attr.vid ?? node.attr.id;
  if (!resourceAttr || !resourceValue) return null;

  const conditions: SimpleSelector["conditions"] = [
    { attr: resourceAttr, op: "eq", value: resourceValue },
  ];
  const text = resourceText(node);
  const prefix = text ? semanticTextPrefix(text) : null;
  const textAttr = node.attr.text ? "text" : node.attr.desc ? "desc" : null;

  if (prefix && textAttr) {
    conditions.push({ attr: textAttr, op: prefix.op, value: prefix.value });
  }

  conditions.push({ attr: "visibleToUser", op: "eq", value: true });

  return {
    conditions,
  };
}

export function stableContainerSelector(node: NormalizedSnapshotNode): SimpleSelector | null {
  const typeName = containerTypeName(node);
  if (node.attr.id) return exactSelector("id", node.attr.id, typeName);
  if (node.attr.vid) return exactSelector("vid", node.attr.vid, typeName);
  return null;
}

export function fallbackNodeSelector(
  node: NormalizedSnapshotNode,
  options: { requireClickable: boolean },
): SimpleSelector {
  const conditions: SimpleSelector["conditions"] = [];

  if (options.requireClickable) {
    conditions.push({ attr: "clickable", op: "eq", value: true });
  }

  conditions.push({ attr: "visibleToUser", op: "eq", value: true });

  if (node.attr.width > 0) {
    conditions.push({ attr: "width", op: "lte", value: node.attr.width });
  }
  if (node.attr.height > 0) {
    conditions.push({ attr: "height", op: "lte", value: node.attr.height });
  }

  return {
    typeName: fallbackTypeName(node),
    conditions,
  };
}

export function containerTypeName(node: NormalizedSnapshotNode): string | undefined {
  const short = node.attr.name.slice(node.attr.name.lastIndexOf(".") + 1);
  if (!short || short === "View") return undefined;
  return short;
}

export function fallbackTypeName(node: NormalizedSnapshotNode): string | undefined {
  const short = node.attr.name.slice(node.attr.name.lastIndexOf(".") + 1);
  if (!short || short === "View") return undefined;
  return short;
}
