/** Split from selectorStrategyNarrowing.ts — behavior preserved; public API is re-exported by ./selectorStrategyNarrowing. */
import { CONTEXT_HINT_WORDS } from "../data/riskWords";
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { GenerationContext, MvpStrategyName, SelectorPlan, SimpleSelector } from "../types/ruleDraft";
import { exactSelector } from "./selectorSerialize";
import { validateSelectorPlan } from "./selectorMatcher";
import { CandidateSeed, NarrowContext, NarrowStrength, NarrowTarget } from "./selectorStrategyTypes";
import { isGenericText, isObfuscatedResourceId, nodeText, selectorForTextNode, shortTypeName } from "./selectorStrategyNodeText";
import { fallbackTypeName, preferredTextualAttr } from "./selectorStrategySelection";

export function narrowingTargetSelectors(node: NormalizedSnapshotNode): NarrowTarget[] {
  const result: NarrowTarget[] = [];
  const seen = new Set<string>();
  const push = (selector: SimpleSelector, label: string) => {
    const key = JSON.stringify(selector);
    if (seen.has(key)) return;
    seen.add(key);
    result.push({ selector, label });
  };

  if (preferredTextualAttr(node)) {
    push(selectorForTextNode(node), "文本");
  }
  if (node.attr.vid && !isObfuscatedResourceId(node.attr.vid)) {
    push(
      {
        typeName: shortTypeName(node),
        conditions: [
          { attr: "vid", op: "eq", value: node.attr.vid },
          ...(node.attr.visibleToUser
            ? [{ attr: "visibleToUser" as const, op: "eq" as const, value: true }]
            : []),
        ],
      },
      "vid",
    );
  }
  if (node.attr.id && !isObfuscatedResourceId(node.attr.id)) {
    push(
      {
        typeName: shortTypeName(node),
        conditions: [
          { attr: "id", op: "eq", value: node.attr.id },
          ...(node.attr.visibleToUser
            ? [{ attr: "visibleToUser" as const, op: "eq" as const, value: true }]
            : []),
        ],
      },
      "id",
    );
  }
  if (node.attr.clickable) {
    push(
      {
        typeName: shortTypeName(node),
        conditions: [
          { attr: "clickable", op: "eq", value: true },
          { attr: "visibleToUser", op: "eq", value: true },
        ],
      },
      "可点类型",
    );
  }
  push(structuralTargetSelectorWithoutSize(node), "无尺寸结构");
  push(structuralTargetSelector(node, "relaxed"), "宽松结构");

  return result;
}

export function relaxedUpperBound(px: number): number {
  const padded = Math.max(px + 20, Math.ceil(px * 1.25));
  return Math.ceil(padded / 10) * 10;
}

export function structuralTargetSelectorWithoutSize(
  node: NormalizedSnapshotNode,
): SimpleSelector {
  const conditions: SimpleSelector["conditions"] = [];
  if (node.attr.clickable) {
    conditions.push({ attr: "clickable", op: "eq", value: true });
  }
  conditions.push({ attr: "visibleToUser", op: "eq", value: true });
  conditions.push({
    attr: "childCount",
    op: "eq",
    value: node.attr.childCount,
  });
  return {
    typeName: fallbackTypeName(node),
    conditions,
  };
}

/**
 * 匿名控件的结构选择器：类型 + 可点性 + 子节点数 + 尺寸上限。
 * 默认使用带容差的宽松上限，避免不同版本/DPI 差几个像素就 0 命中。
 */
export function structuralTargetSelector(
  node: NormalizedSnapshotNode,
  mode: "relaxed" | "tight" = "relaxed",
): SimpleSelector {
  const base = structuralTargetSelectorWithoutSize(node);
  const conditions = [...base.conditions];
  if (node.attr.width > 0) {
    conditions.push({
      attr: "width",
      op: "lte",
      value: mode === "relaxed" ? relaxedUpperBound(node.attr.width) : node.attr.width,
    });
  }
  if (node.attr.height > 0) {
    conditions.push({
      attr: "height",
      op: "lte",
      value: mode === "relaxed" ? relaxedUpperBound(node.attr.height) : node.attr.height,
    });
  }
  return {
    typeName: base.typeName,
    conditions,
  };
}

export function narrowingContextSelector(
  node: NormalizedSnapshotNode,
): NarrowContext | null {
  if (preferredTextualAttr(node)) {
    return { selector: selectorForTextNode(node), strength: "text" };
  }
  if (node.attr.vid && !isObfuscatedResourceId(node.attr.vid)) {
    return {
      selector: exactSelector("vid", node.attr.vid, shortTypeName(node)),
      strength: "resource",
    };
  }
  if (node.attr.id && !isObfuscatedResourceId(node.attr.id)) {
    return {
      selector: exactSelector("id", node.attr.id, shortTypeName(node)),
      strength: "resource",
    };
  }
  if (node.attr.childCount > 0) {
    const conditions: SimpleSelector["conditions"] = [
      { attr: "childCount", op: "eq", value: node.attr.childCount },
      { attr: "visibleToUser", op: "eq", value: true },
    ];
    return {
      selector: {
        typeName: shortTypeName(node),
        conditions,
      },
      strength: "structure",
    };
  }
  return null;
}

export function narrowScore(
  kind: "ancestor" | "sibling" | "parent",
  strength: NarrowStrength,
): number {
  const table = {
    ancestor: { text: 86, resource: 82, structure: 70 },
    sibling: { text: 82, resource: 78, structure: 66 },
    parent: { text: 84, resource: 80, structure: 68 },
  } as const;
  return table[kind][strength];
}

export function selectorHitCount(
  snapshot: GenerationContext["snapshot"],
  selector: SimpleSelector,
): number {
  return validateSelectorPlan(snapshot, { kind: "simple", selector }).hitCount;
}

export function planHitsExactly(
  snapshot: GenerationContext["snapshot"],
  plan: SelectorPlan,
  nodeId: number,
): boolean {
  const validation = validateSelectorPlan(snapshot, plan);
  return (
    validation.hitCount === 1 && validation.clickNodes[0]?.id === nodeId
  );
}

export function isWholeScreenAncestor(
  snapshot: GenerationContext["snapshot"],
  node: NormalizedSnapshotNode,
): boolean {
  return (
    Math.max(0, node.attr.width) * Math.max(0, node.attr.height) >=
    snapshot.screenWidth * snapshot.screenHeight * 0.9
  );
}

export function singleSeed(
  strategyName: MvpStrategyName,
  title: string,
  baseScore: number,
  selector: SimpleSelector,
  debugReasons: string[],
): CandidateSeed {
  return {
    strategyName,
    title,
    baseScore,
    plan: {
      kind: "simple",
      selector,
    },
    groupName: strategyName === "textSkipGuarded" ? "开屏广告" : "功能类-自动生成",
    debugReasons,
  };
}

export function addVisibleToUser(selector: SimpleSelector): SimpleSelector {
  if (selector.conditions.some((condition) => condition.attr === "visibleToUser")) {
    return selector;
  }
  return {
    ...selector,
    conditions: [
      ...selector.conditions,
      { attr: "visibleToUser", op: "eq", value: true },
    ],
  };
}

/** 滑动模式下给目标选择器默认补 [visibleToUser=true]，防止 ViewPager 离屏节点反复狂滑。 */
export function ensureSwipeVisibleToUser(plan: SelectorPlan): SelectorPlan {
  switch (plan.kind) {
    case "simple":
      return { kind: "simple", selector: addVisibleToUser(plan.selector) };
    case "parentChild":
      return plan.clickTarget === "parent"
        ? { ...plan, parent: addVisibleToUser(plan.parent) }
        : { ...plan, child: addVisibleToUser(plan.child) };
    case "sibling":
      return { ...plan, target: addVisibleToUser(plan.target) };
    case "contextSibling":
      return { ...plan, target: addVisibleToUser(plan.target) };
    case "matchesChain":
      return { ...plan, target: addVisibleToUser(plan.target) };
    case "ancestorDescendant":
      return { ...plan, descendant: addVisibleToUser(plan.descendant) };
    case "expression":
      return plan;
  }
}

export function findContextTextNode(
  context: GenerationContext,
): NormalizedSnapshotNode | null {
  const nonFullscreenAncestors = context.ancestors.filter(
    (node) => !isWholeScreenAncestor(context.snapshot, node),
  );
  const all = [
    ...context.siblings,
    ...nonFullscreenAncestors,
    ...context.nearbyTextNodes,
    ...context.ancestors,
  ];
  return (
    all.find((node) => {
      const text = nodeText(node);
      if (!text || text === nodeText(context.pickedNode)) return false;
      return CONTEXT_HINT_WORDS.some((word) => text.includes(word));
    }) ??
    all.find((node) => {
      const text = nodeText(node);
      return Boolean(text && text.length >= 3 && !isGenericText(text));
    }) ??
    null
  );
}
