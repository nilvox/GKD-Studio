/** Split from selectorStrategyNarrowing.ts — behavior preserved; public API is re-exported by ./selectorStrategyNarrowing. */
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { GenerationContext, SelectorPlan } from "../types/ruleDraft";
import { CandidateSeed, NARROWING_MAX_CONTEXTS, NARROWING_MAX_TARGET_SELECTORS, NarrowTarget } from "./selectorStrategyTypes";
import { groupNameForContext, nodeText, semanticNodeText } from "./selectorStrategyNodeText";
import { isWholeScreenAncestor, narrowScore, narrowingContextSelector, narrowingTargetSelectors, planHitsExactly, selectorHitCount } from "./selectorStrategyNarrowingShared";

/**
 * 多命中收窄：目标自身的选择器命中多个控件时，补一个唯一的祖先、兄弟或父容器
 * 约束，直到只剩用户所选控件。只接受“收窄后精确点中目标”的结果。
 */
export function ambiguousTargetNarrowing(context: GenerationContext): CandidateSeed[] {
  const seeds: CandidateSeed[] = [];
  let ambiguousTargets = 0;

  for (const target of narrowingTargetSelectors(context.pickedNode)) {
    if (ambiguousTargets >= NARROWING_MAX_TARGET_SELECTORS) break;
    const hitCount = selectorHitCount(context.snapshot, target.selector);
    if (hitCount <= 1) continue;
    ambiguousTargets += 1;

    seeds.push(
      ...narrowByDescendant(context, target, hitCount),
      ...narrowByAncestor(context, target, hitCount),
      ...narrowBySibling(context, target, hitCount),
      ...narrowByParent(context, target, hitCount),
    );
  }

  return seeds;
}

/**
 * 后代锚点收窄：当用户选中的是可点外层容器/悬浮窗（如 @[vid="frog_float"] 或 @[vid="reason1_layout"]），
 * 自身在界面上重复出现时，用其内部唯一的子文本或子资源收窄并保持点击外层容器。
 */
export function narrowByDescendant(
  context: GenerationContext,
  target: NarrowTarget,
  targetHitCount: number,
): CandidateSeed[] {
  const picked = context.pickedNode;
  if (picked.attr.childCount <= 0) return [];

  const descendants = collectVisibleDescendants(context.snapshot, picked.id, 3);
  const seeds: CandidateSeed[] = [];

  for (const child of descendants.slice(0, 10)) {
    const childCtx = narrowingContextSelector(child);
    if (!childCtx || childCtx.strength === "structure") continue;

    const isDirectChild = child.pid === picked.id;
    const plan: SelectorPlan = isDirectChild
      ? {
          kind: "parentChild",
          parent: target.selector,
          child: childCtx.selector,
          clickTarget: "parent",
        }
      : {
          kind: "ancestorDescendant",
          ancestor: { ...target.selector, at: true },
          descendant: childCtx.selector,
        };

    if (!planHitsExactly(context.snapshot, plan, picked.id)) continue;

    seeds.push({
      strategyName: "ambiguousTargetNarrowing",
      title: isDirectChild ? "子锚点收窄父容器" : "后代锚点收窄容器",
      baseScore: childCtx.strength === "text" ? 88 : 86,
      plan,
      groupName: groupNameForContext(child, "功能类-自动生成"),
      debugReasons: [
        `目标${target.label}命中 ${targetHitCount} 个控件，用内部${isDirectChild ? "子节点" : "后代"} ${semanticNodeText(child) || child.attr.vid || child.attr.id || child.attr.name} 收窄`,
      ],
    });
    break;
  }

  return seeds;
}

export function collectVisibleDescendants(
  snapshot: GenerationContext["snapshot"],
  rootId: number,
  maxDepth: number,
): NormalizedSnapshotNode[] {
  const out: NormalizedSnapshotNode[] = [];
  const queue: Array<{ id: number; depth: number }> = [{ id: rootId, depth: 0 }];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.depth >= maxDepth) continue;
    const node = snapshot.nodeById.get(current.id);
    if (!node) continue;
    for (const childId of node.children) {
      const child = snapshot.nodeById.get(childId);
      if (!child) continue;
      if (child.attr.visibleToUser) out.push(child);
      queue.push({ id: childId, depth: current.depth + 1 });
    }
  }
  return out;
}

export function narrowByAncestor(
  context: GenerationContext,
  target: NarrowTarget,
  targetHitCount: number,
): CandidateSeed[] {
  for (const ancestor of context.ancestors.slice(0, NARROWING_MAX_CONTEXTS)) {
    if (isWholeScreenAncestor(context.snapshot, ancestor)) continue;
    const narrowContext = narrowingContextSelector(ancestor);
    if (!narrowContext) continue;
    // 祖先本身不唯一时，祖先 + 目标组合仍可能唯一，交给最终验证判断。
    const ancestorHits = selectorHitCount(context.snapshot, narrowContext.selector);
    if (ancestorHits === 0 || ancestorHits > 8) continue;

    const plan: SelectorPlan = {
      kind: "ancestorDescendant",
      ancestor: narrowContext.selector,
      descendant: target.selector,
    };
    if (!planHitsExactly(context.snapshot, plan, context.pickedNode.id)) continue;

    return [
      {
        strategyName: "ambiguousTargetNarrowing",
        title: "祖先上下文收窄",
        baseScore: narrowScore("ancestor", narrowContext.strength),
        plan,
        groupName: groupNameForContext(ancestor, "功能类-自动生成"),
        debugReasons: [
          `目标${target.label}命中 ${targetHitCount} 个控件，用唯一祖先 ${nodeText(ancestor) || ancestor.attr.id || ancestor.attr.vid || ancestor.attr.name} 收窄`,
        ],
      },
    ];
  }

  return [];
}

export function narrowBySibling(
  context: GenerationContext,
  target: NarrowTarget,
  targetHitCount: number,
): CandidateSeed[] {
  const siblings = [...context.siblings].sort(
    (a, b) =>
      Math.abs(a.attr.index - context.pickedNode.attr.index) -
      Math.abs(b.attr.index - context.pickedNode.attr.index),
  );

  for (const sibling of siblings.slice(0, NARROWING_MAX_CONTEXTS)) {
    const distance = Math.abs(
      sibling.attr.index - context.pickedNode.attr.index,
    );
    if (distance < 1 || distance > 6) continue;
    const narrowContext = narrowingContextSelector(sibling);
    if (!narrowContext) continue;
    if (selectorHitCount(context.snapshot, narrowContext.selector) !== 1) continue;

    const relation =
      context.pickedNode.attr.index > sibling.attr.index ? "next" : "previous";
    // 距离 ≥2 时优先尝试弹性距离 +n/-n：在当前快照仍能唯一命中时，跨版本增删兄弟节点不易断裂
    if (distance >= 2 && narrowContext.strength !== "structure") {
      const flexiblePlan: SelectorPlan = {
        kind: "contextSibling",
        context: narrowContext.selector,
        target: target.selector,
        relation,
        distance: "n",
      };
      if (planHitsExactly(context.snapshot, flexiblePlan, context.pickedNode.id)) {
        return [
          {
            strategyName: "ambiguousTargetNarrowing",
            title: "相邻兄弟弹性收窄",
            baseScore: narrowScore("sibling", narrowContext.strength) + 1,
            plan: flexiblePlan,
            groupName: groupNameForContext(sibling, "功能类-自动生成"),
            debugReasons: [
              `目标${target.label}命中 ${targetHitCount} 个控件，用唯一兄弟 ${semanticNodeText(sibling) || sibling.attr.id || sibling.attr.vid || sibling.attr.name} 弹性距离收窄`,
            ],
          },
        ];
      }
    }

    const plan: SelectorPlan = {
      kind: "contextSibling",
      context: narrowContext.selector,
      target: target.selector,
      relation,
      distance,
    };
    if (!planHitsExactly(context.snapshot, plan, context.pickedNode.id)) continue;

    return [
      {
        strategyName: "ambiguousTargetNarrowing",
        title: "相邻兄弟收窄",
        baseScore: narrowScore("sibling", narrowContext.strength),
        plan,
        groupName: groupNameForContext(sibling, "功能类-自动生成"),
        debugReasons: [
          `目标${target.label}命中 ${targetHitCount} 个控件，用唯一兄弟 ${semanticNodeText(sibling) || sibling.attr.id || sibling.attr.vid || sibling.attr.name} 收窄`,
        ],
      },
    ];
  }

  return [];
}

export function narrowByParent(
  context: GenerationContext,
  target: NarrowTarget,
  targetHitCount: number,
): CandidateSeed[] {
  // 收窄要找“目标的直接父容器”，不能直接用 clickableAncestor：
  // 目标自己可点时，clickableAncestor 就是目标本身。
  const parent = context.ancestors[0] ?? context.clickableAncestor;
  if (!parent) return [];
  const narrowContext = narrowingContextSelector(parent);
  if (!narrowContext) return [];
  // 父容器本身不一定唯一；父 + 子组合起来唯一即可。
  // 例如两个同尺寸按钮的父容器都是 childCount=2，但只有一个父容器下面有目标类型。
  const parentHits = selectorHitCount(context.snapshot, narrowContext.selector);
  if (parentHits === 0 || parentHits > 8) return [];

  const plan: SelectorPlan = {
    kind: "parentChild",
    parent: narrowContext.selector,
    child: target.selector,
    clickTarget: "child",
  };
  if (!planHitsExactly(context.snapshot, plan, context.pickedNode.id)) return [];

  return [
    {
      strategyName: "ambiguousTargetNarrowing",
      title: "父容器收窄",
      baseScore: narrowScore("parent", narrowContext.strength),
      plan,
      groupName: groupNameForContext(parent, "功能类-自动生成"),
      debugReasons: [
        `目标${target.label}命中 ${targetHitCount} 个控件，用唯一父容器收窄`,
      ],
    },
  ];
}
