/** Split from selectorStrategyNarrowing.ts — behavior preserved; public API is re-exported by ./selectorStrategyNarrowing. */
import type { GenerationContext, SelectorPlan, SimpleSelector } from "../types/ruleDraft";
import { CandidateSeed } from "./selectorStrategyTypes";
import { isObfuscatedResourceId, shortTypeName } from "./selectorStrategyNodeText";
import { preferredTextualAttr } from "./selectorStrategySelection";
import { planHitsExactly, structuralTargetSelector, structuralTargetSelectorWithoutSize } from "./selectorStrategyNarrowingShared";

/**
 * 匿名控件的结构兜底：没有 text/desc/id/vid 时，用类型、可点性、
 * childCount 和尺寸收窄；仍不唯一时再尝试 index / depth。
 */
/**
 * 匿名图片关闭按钮：没有 text/desc/id/vid 时，用类型、可点性和尺寸收窄；
 * 仍不唯一时再尝试 index / depth。
 */
export function imageCloseButton(context: GenerationContext): CandidateSeed[] {
  const node = context.pickedNode;
  if (!node.attr.clickable) return [];
  if (node.attr.id || node.attr.vid || node.attr.desc) return [];
  if (preferredTextualAttr(node)) return [];
  if (!/image/i.test(shortTypeName(node) ?? "")) return [];
  const width = node.attr.width;
  const height = node.attr.height;
  if (width <= 0 || height <= 0) return [];

  const baseConditions: SimpleSelector["conditions"] = [
    { attr: "clickable", op: "eq", value: true },
    { attr: "visibleToUser", op: "eq", value: true },
  ];
  const variants: Array<{ conditions: SimpleSelector["conditions"]; score: number; note: string }> = [
    {
      conditions: [
        ...baseConditions,
        { attr: "width", op: "eq", value: width },
        { attr: "height", op: "eq", value: height },
      ],
      score: 90,
      note: "按当前快照尺寸精确定位",
    },
    {
      conditions: [
        ...baseConditions,
        { attr: "width", op: "gte", value: Math.max(0, width - 30) },
        { attr: "width", op: "lte", value: width + 30 },
        { attr: "height", op: "gte", value: Math.max(0, height - 30) },
        { attr: "height", op: "lte", value: height + 30 },
      ],
      score: 86,
      note: "留 30px 尺寸容差，适配不同分辨率",
    },
  ];
  for (const variant of variants) {
    const plan: SelectorPlan = {
      kind: "simple",
      selector: { typeName: shortTypeName(node), conditions: variant.conditions },
    };
    if (!planHitsExactly(context.snapshot, plan, node.id)) continue;
    return [
      {
        strategyName: "imageCloseButton",
        title: "图片关闭按钮（尺寸定位）",
        baseScore: variant.score,
        plan,
        groupName: "功能类-自动生成",
        debugReasons: [
          "目标是无 id/vid/desc 的可点击图片，按可点击性 + 尺寸锁定；换分辨率后需复核",
          variant.note,
        ],
      },
    ];
  }
  return [];
}

export function structuralTargetFallback(context: GenerationContext): CandidateSeed[] {
  const node = context.pickedNode;
  if (
    preferredTextualAttr(node) ||
    (node.attr.id && !isObfuscatedResourceId(node.attr.id)) ||
    (node.attr.vid && !isObfuscatedResourceId(node.attr.vid))
  ) {
    return [];
  }

  const sizeFreeBase = structuralTargetSelectorWithoutSize(node);
  const relaxedBase = structuralTargetSelector(node, "relaxed");
  const tightBase = structuralTargetSelector(node, "tight");
  const variants: Array<{
    selector: SimpleSelector;
    score: number;
    suffix: string;
  }> = [
    { selector: sizeFreeBase, score: 69, suffix: "（无尺寸锁死）" },
    { selector: relaxedBase, score: 68, suffix: "（宽松尺寸）" },
    { selector: tightBase, score: 66, suffix: "" },
    {
      selector: {
        ...relaxedBase,
        conditions: [
          ...relaxedBase.conditions,
          { attr: "index", op: "eq", value: node.attr.index },
        ],
      },
      score: 60,
      suffix: " + index",
    },
    {
      selector: {
        ...relaxedBase,
        conditions: [
          ...relaxedBase.conditions,
          { attr: "depth", op: "eq", value: node.attr.depth },
        ],
      },
      score: 60,
      suffix: " + depth",
    },
    {
      selector: {
        ...tightBase,
        conditions: [
          ...tightBase.conditions,
          { attr: "index", op: "eq", value: node.attr.index },
          { attr: "depth", op: "eq", value: node.attr.depth },
        ],
      },
      score: 56,
      suffix: " + index + depth",
    },
  ];

  for (const variant of variants) {
    const plan: SelectorPlan = { kind: "simple", selector: variant.selector };
    if (!planHitsExactly(context.snapshot, plan, node.id)) continue;
    return [
      {
        strategyName: "structuralTargetFallback",
        title: "匿名控件结构定位",
        baseScore: variant.score,
        plan,
        groupName: "功能类-自动生成",
        debugReasons: [
          `目标无稳定文字/资源名，用类型、childCount${variant.suffix}收窄到唯一控件；换版本后需复核`,
        ],
      },
    ];
  }

  return [];
}
