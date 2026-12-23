/** Split from ruleComposer.ts — behavior preserved; public API is re-exported by ./ruleComposer. */
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { GkdIntegerMatcher, GkdStringMatcher } from "../types/ruleDraft";
import type { GkdActionName } from "../data/composeCapabilities";

export const BACK_TRIGGER_SELECTOR = "[parent=null]";

/** 根据节点可点击性推荐动作；与单步候选的默认一致。 */
export function recommendAction(node: NormalizedSnapshotNode | null): GkdActionName {
  if (!node) return "back";
  if (node.attr.clickable) return "click";
  if (node.attr.longClickable) return "longClick";
  return "clickCenter";
}

export function nonNegativeInt(value: number | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (!Number.isFinite(value) || value < 0) return undefined;
  return Math.round(value);
}

export function positiveInt(value: number | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (!Number.isFinite(value) || value < 1) return undefined;
  return Math.round(value);
}

export function safeInt(value: number | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (!Number.isFinite(value)) return undefined;
  return Math.round(value);
}

export function normalizeStringList(value: string[] | undefined): string | string[] | undefined {
  if (!value) return undefined;
  const list = value.map((item) => item.trim()).filter(Boolean);
  if (list.length === 0) return undefined;
  return list.length === 1 ? list[0] : list;
}

export function normalizeStringArray(value: string[] | undefined): string[] | undefined {
  if (!value) return undefined;
  const list = value.map((item) => item.trim()).filter(Boolean);
  return list.length > 0 ? [...new Set(list)] : undefined;
}

export function normalizeIntegerMatcher(
  value: GkdIntegerMatcher | null | undefined,
): GkdIntegerMatcher | undefined {
  if (!value) return undefined;
  const next: GkdIntegerMatcher = {};
  const include = value.include?.filter(Number.isFinite);
  const exclude = value.exclude?.filter(Number.isFinite);
  if (include?.length) next.include = [...new Set(include)];
  if (exclude?.length) next.exclude = [...new Set(exclude)];
  if (typeof value.minimum === "number" && Number.isFinite(value.minimum)) {
    next.minimum = value.minimum;
  }
  if (typeof value.maximum === "number" && Number.isFinite(value.maximum)) {
    next.maximum = value.maximum;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

export function normalizeStringMatcher(
  value: GkdStringMatcher | null | undefined,
): GkdStringMatcher | undefined {
  if (!value) return undefined;
  const next: GkdStringMatcher = {};
  const include = normalizeStringArray(value.include);
  const exclude = normalizeStringArray(value.exclude);
  const pattern = value.pattern?.trim();
  if (include) next.include = include;
  if (exclude) next.exclude = exclude;
  if (pattern) next.pattern = pattern;
  return Object.keys(next).length > 0 ? next : undefined;
}
