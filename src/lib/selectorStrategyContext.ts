/** Split from selectorStrategies.ts — behavior preserved; public API is re-exported by ./selectorStrategies. */
import { CONTEXT_HINT_WORDS, NEGATIVE_ACTION_TEXT, NEGATIVE_ACTION_VARIANT_GROUPS, POSITIVE_CTA_TEXT } from "../data/riskWords";
import { isDynamicCountdownText, isSkipLikeText } from "./countdownText";
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { GenerationContext, SelectorPlan, SimpleSelector } from "../types/ruleDraft";
import { clickableSelector, exactSelector } from "./selectorSerialize";
import { CandidateSeed } from "./selectorStrategyTypes";
import { hasClickableActionResourceAncestor, hasPreferredSkipControlDescendant, hasStableActionResource, isAdContainerNode, isDangerousActionNode, isDescendantOf, isGenericSkipContainer, stableActionResourceScore } from "./selectorStrategyRisk";
import { childStableSelector, fallbackNodeSelector, preferredTextualAttr, stableContainerSelector, stableResourceSelector } from "./selectorStrategySelection";
import { groupNameForContext, hasDynamicNumericPart, nodeText, resourceText, selectorForTextNode, shortTypeName, skipTextSelector } from "./selectorStrategyNodeText";
import { collectVisibleDescendants, isWholeScreenAncestor, planHitsExactly, selectorHitCount, structuralTargetSelector } from "./selectorStrategyNarrowing";

export function stableResourceSemantic(context: GenerationContext): CandidateSeed[] {
  const seeds: CandidateSeed[] = [];
  context.snapshot.nodes
    .filter((node) => node.attr.visibleToUser)
    .filter((node) => hasStableActionResource(node))
    .filter((node) => !isDangerousActionNode(node))
    .forEach((node) => {
      if (isGenericSkipContainer(node) && hasPreferredSkipControlDescendant(context, node)) {
        return;
      }
      if (!node.attr.clickable && hasClickableActionResourceAncestor(context, node)) {
        return;
      }
      const selector = stableResourceSelector(node);
      if (!selector) return;
      const actionResourceScore = stableActionResourceScore(node);
      seeds.push({
        strategyName: "stableResourceSemantic",
        title: "稳定资源 ID + 动作语义",
        baseScore: actionResourceScore,
        plan: {
          kind: "simple",
          selector,
        },
        groupName: resourceText(node).includes("跳过") ? "开屏广告" : "功能类-自动生成",
        debugReasons: [
          `发现稳定动作资源 ${node.attr.id ?? node.attr.vid}`,
          `动作语义 ${resourceText(node) || "来自资源名"}`,
        ],
      });
    });
  return seeds;
}

export function adContainerSkipFallback(context: GenerationContext): CandidateSeed[] {
  const seeds: CandidateSeed[] = [];
  const skipNodes = context.snapshot.nodes.filter((node) => {
    const text = node.attr.text ?? node.attr.desc ?? "";
    return node.attr.visibleToUser && isSkipLikeText(text) && !isDangerousActionNode(node);
  });

  for (const container of context.snapshot.nodes.filter(isAdContainerNode)) {
    const ancestor = stableContainerSelector(container);
    if (!ancestor) continue;

    const descendant = skipNodes.find((node) => isDescendantOf(context, node, container));
    if (!descendant) continue;

    seeds.push({
      strategyName: "adContainerSkipFallback",
      title: "点击 WebView 广告右上角跳过",
      baseScore: 88,
      plan: {
        kind: "ancestorDescendant",
        ancestor,
        descendant: skipTextSelector(shortTypeName(descendant), descendant.attr.text ?? descendant.attr.desc ?? undefined),
      },
      groupName: "开屏广告",
      debugReasons: [
        `跳过节点位于广告容器 ${container.attr.id ?? container.attr.vid ?? container.attr.name} 内`,
      ],
    });
  }

  return seeds;
}

export function clickableAncestorText(context: GenerationContext): CandidateSeed[] {
  const node = context.pickedNode;
  const ancestor = context.clickableAncestor;
  if (!ancestor || node.attr.clickable) return [];
  const raw = (node.attr.text ?? node.attr.desc ?? "").trim();
  const isBadge = /^\d{1,3}$/.test(raw);
  const isSmall =
    Boolean(raw) &&
    raw.length <= 24 &&
    node.attr.width * node.attr.height <=
      context.snapshot.screenWidth * context.snapshot.screenHeight * 0.04;
  if (!isBadge && !isSmall) return [];

  const ancestorSelector: SimpleSelector = {
    typeName: shortTypeName(ancestor),
    at: true,
    conditions: [
      ...(ancestor.attr.vid
        ? [{ attr: "vid" as const, op: "eq" as const, value: ancestor.attr.vid }]
        : []),
      { attr: "clickable", op: "eq", value: true },
    ],
  };

  let labelNode: NormalizedSnapshotNode | undefined;
  if (isBadge) {
    const descendants: NormalizedSnapshotNode[] = [];
    const collect = (parent: NormalizedSnapshotNode) => {
      for (const id of parent.children ?? []) {
        const child = context.snapshot.nodeById.get(id);
        if (!child) continue;
        descendants.push(child);
        collect(child);
      }
    };
    collect(ancestor);
    labelNode = descendants.find((child) => {
      if (child.id === node.id || !child.attr.visibleToUser) return false;
      const value = (child.attr.text ?? "").trim();
      return (
        value.length >= 2 &&
        !/^\d+$/.test(value) &&
        !hasDynamicNumericPart(value)
      );
    });
  } else {
    labelNode = node;
  }
  if (!labelNode) return [];
  const textualKey = (labelNode.attr.text ?? "").trim() ? "text" : "desc";
  const textualValue = (labelNode.attr.text ?? labelNode.attr.desc ?? "").trim();
  if (!textualValue) return [];

  return [
    {
      strategyName: "clickableAncestorText",
      title: "点击可点容器 + 标签文字",
      baseScore: 94,
      plan: {
        kind: "ancestorDescendant",
        ancestor: ancestorSelector,
        descendant: exactSelector(
          textualKey,
          textualValue,
          shortTypeName(labelNode),
        ),
      },
      groupName: "功能类-自动生成",
      debugReasons: [
        "不可点击的小节点改为点击其可点击父容器，并用标签文字锁定目标",
      ],
    },
  ];
}

export function clickParentDirectChildText(context: GenerationContext): CandidateSeed[] {
  const text = context.pickedNode.attr.text;
  const parent = context.clickableAncestor;
  if (!text || !parent || context.pickedNode.attr.clickable) return [];
  const child = isDynamicCountdownText(text)
    ? skipTextSelector(shortTypeName(context.pickedNode), text)
    : exactSelector("text", text, shortTypeName(context.pickedNode));

  return [
    {
      strategyName: "clickParentDirectChildText",
      title: "点击父节点 + 子文本",
      baseScore: 76,
      plan: {
        kind: "parentChild",
        parent: clickableSelector(),
        child,
        clickTarget: "parent",
      },
      groupName: "功能类-自动生成",
      debugReasons: ["子文本不可点击，最近 clickable 祖先可作为点击目标"],
    },
  ];
}

export function clickParentByChildIdVid(context: GenerationContext): CandidateSeed[] {
  const parent = context.clickableAncestor;
  if (!parent || context.pickedNode.attr.clickable) return [];

  const childSelector = childStableSelector(context.pickedNode);
  if (!childSelector) return [];

  return [
    {
      strategyName: "clickParentByChildIdVid",
      title: "点击父节点 + 子稳定属性",
      baseScore: 79,
      plan: {
        kind: "parentChild",
        parent: clickableSelector(),
        child: childSelector,
        clickTarget: "parent",
      },
      groupName: "功能类-自动生成",
      debugReasons: ["子节点有稳定属性，但点击热区在父节点"],
    },
  ];
}

export function clickableAncestorFallback(context: GenerationContext): CandidateSeed[] {
  const parent = context.clickableAncestor;
  if (!parent || context.pickedNode.attr.clickable) return [];
  if (preferredTextualAttr(context.pickedNode) || childStableSelector(context.pickedNode)) {
    return [];
  }

  return [
    {
      strategyName: "clickableAncestorFallback",
      title: "可点击父区域兜底",
      baseScore: 46,
      plan: {
        kind: "simple",
        selector: fallbackNodeSelector(parent, { requireClickable: true }),
      },
      groupName: "功能类-自动生成",
      debugReasons: [
        "点击节点缺少 id/vid/text/desc，使用最近可点击父区域作为低分兜底。",
      ],
    },
  ];
}

export function visibleNodeFallback(context: GenerationContext): CandidateSeed[] {
  const node = context.pickedNode;
  if (preferredTextualAttr(node) || childStableSelector(node)) return [];
  if (!node.attr.clickable && context.clickableAncestor) return [];

  return [
    {
      strategyName: "visibleNodeFallback",
      title: "可见节点兜底",
      baseScore: node.attr.clickable ? 42 : 32,
      plan: {
        kind: "simple",
        selector: fallbackNodeSelector(node, { requireClickable: node.attr.clickable }),
      },
      groupName: "功能类-自动生成",
      debugReasons: [
        "目标节点缺少稳定属性，生成低分兜底 selector，主要用于避免候选为空和辅助人工判断。",
      ],
    },
  ];
}

export function negativeActionVariantUnion(context: GenerationContext): CandidateSeed[] {
  const node = context.pickedNode;
  const text = node.attr.text;
  if (!text) return [];

  // 在同义否定词变体组里找 pickedNode.text 属于哪个组。
  const variantGroup = NEGATIVE_ACTION_VARIANT_GROUPS.find((group) =>
    group.some((word) => word === text),
  );
  if (!variantGroup || variantGroup.length <= 1) return [];

  // 组内只有 1 个词等于 text 时才需要合并，否则 text 本身就是唯一的词。
  const allVariants = variantGroup;
  const typeName = shortTypeName(node);

  return [
    {
      strategyName: "negativeActionVariantUnion",
      title: "否定动作变体合并",
      baseScore: 65,
      plan: {
        kind: "simple",
        selector: {
          typeName,
          conditions: [
            { attr: "text", op: "orEq", value: allVariants },
            { attr: "visibleToUser", op: "eq", value: true },
          ],
        },
      },
      groupName: groupNameForContextByText(text, "功能类-自动生成"),
      debugReasons: [
        `"${text}" 属于同义否定词组 (${allVariants.join(" / ")})，合并为 orEq 变体`,
      ],
    },
  ];
}

export function groupNameForContextByText(text: string, fallback: string): string {
  if (text.includes("权限")) return "权限提示";
  if (text.includes("通知")) return "通知提示";
  if (text.includes("更新") || text.includes("升级")) return "更新提示";
  if (text.includes("评价") || text.includes("评分") || text.includes("好评")) {
    return "评价提示";
  }
  if (text.includes("青少年")) return "青少年模式";
  return fallback;
}

export function simpleSiblingCancelVsCTA(context: GenerationContext): CandidateSeed[] {
  const attr = preferredTextualAttr(context.pickedNode);
  if (!attr || !NEGATIVE_ACTION_TEXT.includes(attr.value)) return [];

  const ctaSibling = context.siblings.find((node) => {
    const value = nodeText(node);
    return value && POSITIVE_CTA_TEXT.some((word) => value.includes(word));
  });

  if (!ctaSibling) return [];

  const relation = ctaSibling.attr.index > context.pickedNode.attr.index ? "next" : "previous";
  const distance = Math.abs(ctaSibling.attr.index - context.pickedNode.attr.index);

  if (distance < 1 || distance > 5) return [];

  return [
    {
      strategyName: "simpleSiblingCancelVsCTA",
      title: "取消按钮 + 同层 CTA",
      baseScore: 74,
      plan: {
        kind: "sibling",
        target: exactSelector(attr.key, attr.value, shortTypeName(context.pickedNode)),
        neighbor: selectorForTextNode(ctaSibling),
        relation,
        distance,
      },
      groupName: groupNameForContext(ctaSibling, "功能类-自动生成"),
      debugReasons: [`${attr.value} 与 ${nodeText(ctaSibling)} 是同层相邻动作`],
    },
  ];
}

export function simpleContextRelation(context: GenerationContext): CandidateSeed[] {
  const targetText = context.pickedNode.attr.text ?? context.pickedNode.attr.desc;
  if (!targetText) return anonymousClickableContextRelation(context);
  if (context.pickedNode.pid < 0) return [];

  const contextSibling = context.siblings.find((node) => {
    const value = nodeText(node);
    return value && CONTEXT_HINT_WORDS.some((word) => value.includes(word));
  });

  if (!contextSibling) return [];

  // contextSibling 序列化为「上下文 <关系符> 目标」，所以这里按目标相对上下文的方位取符号。
  const relation =
    context.pickedNode.attr.index > contextSibling.attr.index ? "next" : "previous";
  const distance = Math.abs(context.pickedNode.attr.index - contextSibling.attr.index);

  if (distance < 1 || distance > 5) return [];

  const contextSel = selectorForTextNode(contextSibling);
  const targetSel = selectorForTextNode(context.pickedNode);
  const groupName = groupNameForContext(contextSibling, "功能类-自动生成");
  const baseReason = `目标与上下文 ${nodeText(contextSibling)} 在同一父节点下`;

  const seeds: CandidateSeed[] = [
    {
      strategyName: "simpleContextRelation",
      title: "一跳上下文关系",
      baseScore: 72,
      plan: {
        kind: "contextSibling",
        context: contextSel,
        target: targetSel,
        relation,
        distance,
      },
      groupName,
      debugReasons: [baseReason],
    },
  ];

  // 教程 §5.3.2.3.2：当上下文与目标之间间隔 ≥2 个节点时，
  // 同 App 不同快照里这个距离可能漂移（如 keep 广告 +1 / +2 两个变体）。
  // 额外产出一条 +(n) 多项式候选作为兼容变体，baseScore 降 4 分体现不确定性。
  // n 从 1 起递增，但父节点子节点有限，不会死循环。
  if (distance >= 2) {
    seeds.push({
      strategyName: "simpleContextRelation",
      title: "上下文 + 多项式距离",
      baseScore: 68,
      plan: {
        kind: "contextSibling",
        context: contextSel,
        target: targetSel,
        relation,
        distance: "n",
      },
      groupName,
      debugReasons: [
        `${baseReason}，且距离为 ${distance}，额外用 +(n) 兼容间距漂移`,
      ],
    });
  }

  return seeds;
}

/**
 * 匿名可点控件（无 vid/id/text/desc）用相邻文字做锚点。
 * 官方真值里大量出现 `@ImageView[clickable=true] - [text="反馈"]` 这类写法：
 * 关闭图标本身没有任何稳定属性，只能靠旁边的文案定位。
 */
export function anonymousClickableContextRelation(
  context: GenerationContext,
): CandidateSeed[] {
  const picked = context.pickedNode;
  if (picked.attr.vid || picked.attr.id || picked.attr.desc) return [];

  if (picked.attr.clickable) {
    const anchor = context.siblings
      .filter((node) => node.attr.visibleToUser)
      .map((node) => ({ node, value: nodeText(node) }))
      .filter(
        ({ value }) =>
          Boolean(value) && value!.length <= 16 && !/^\d+$/.test(value!),
      )
      .sort((a, b) => a.value!.length - b.value!.length)[0];
    if (anchor) {
      const distance = Math.abs(picked.attr.index - anchor.node.attr.index);
      if (distance >= 1 && distance <= 4) {
        const relation =
          anchor.node.attr.index > picked.attr.index ? "next" : "previous";
        const contextSel = selectorForTextNode(anchor.node);
        const groupName = groupNameForContext(anchor.node, "功能类-自动生成");
        const reason = `目标无稳定资源名，用相邻文字 ${anchor.value} 锚定`;

        return [
          {
            strategyName: "simpleContextRelation",
            title: "匿名图标 + 相邻文字锚点",
            baseScore: 76,
            plan: {
              kind: "sibling",
              target: { ...clickableSelector(true), typeName: shortTypeName(picked) },
              neighbor: contextSel,
              relation,
              distance,
            },
            groupName,
            debugReasons: [reason],
          },
          {
            strategyName: "simpleContextRelation",
            title: "匿名可点控件 + 相邻文字锚点",
            baseScore: 74,
            plan: {
              kind: "sibling",
              target: clickableSelector(true),
              neighbor: contextSel,
              relation,
              distance,
            },
            groupName,
            debugReasons: [reason],
          },
        ];
      }
    }
  }

  // 无属性匿名关闭图标（如弹窗右上角 X）在既不可点又无 clickable 祖先时，回退找同弹窗容器内唯一的文本锚点
  if (picked.attr.clickable || context.clickableAncestor) return [];
  const container = context.ancestors.find(
    (ancestor) => !isWholeScreenAncestor(context.snapshot, ancestor) && ancestor.attr.childCount >= 2,
  );
  if (!container) return [];
  const containerTexts = collectVisibleDescendants(context.snapshot, container.id, 6)
    .filter((node) => node.id !== picked.id)
    .map((node) => ({ node, value: nodeText(node) }))
    .filter(
      ({ node, value }) =>
        Boolean(value) &&
        value!.length >= 2 &&
        value!.length <= 18 &&
        selectorHitCount(context.snapshot, selectorForTextNode(node)) === 1,
    );
  const bestAnchor =
    containerTexts.find(({ value }) =>
      [...CONTEXT_HINT_WORDS, ...POSITIVE_CTA_TEXT].some((word) => value!.includes(word)),
    ) ?? containerTexts[0];
  if (!bestAnchor) return [];

  const targetSelector = structuralTargetSelector(picked, "relaxed");
  const plan: SelectorPlan = {
    kind: "matchesChain",
    context: selectorForTextNode(bestAnchor.node),
    target: targetSelector,
  };
  if (!planHitsExactly(context.snapshot, plan, picked.id)) return [];

  return [
    {
      strategyName: "simpleContextRelation",
      title: "弹窗语义锚点 + 匿名关闭图标",
      baseScore: 66,
      plan,
      groupName: groupNameForContext(bestAnchor.node, "弹窗广告"),
      debugReasons: [`匿名关闭控件缺少稳定属性，绑定同弹窗唯一语义文本「${bestAnchor.value}」防全页误触`],
    },
  ];
}
