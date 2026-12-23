/** Split from selectorStrategies.ts — behavior preserved; public API is re-exported by ./selectorStrategies. */
import { isDynamicCountdownText, isSkipLikeText } from "./countdownText";
import { analyzeTextAnchors } from "./textVariable";
import { analyzeTextTemplate } from "./textVariableSelector";
import type { GenerationContext, SelectorCondition } from "../types/ruleDraft";
import { exactSelector } from "./selectorSerialize";
import { CandidateSeed } from "./selectorStrategyTypes";
import { findContextTextNode, singleSeed } from "./selectorStrategyNarrowing";
import { extractDynamicNumericPrefix, groupNameForContext, hasDynamicNumericPart, isGenericText, isHighCollisionGenericResource, isMachineAssetText, isObfuscatedResourceId, nodeText, selectorForTextNode, semanticNodeText, shortTypeName, skipTextSelector } from "./selectorStrategyNodeText";
import { preferredTextualAttr } from "./selectorStrategySelection";

export function exactVid(context: GenerationContext): CandidateSeed[] {
  const vid = context.pickedNode.attr.vid;
  if (!vid) return [];
  const seeds: CandidateSeed[] = [];
  if (context.pickedNode.attr.visibleToUser) {
    seeds.push(
      singleSeed(
        "exactVid",
        "精确 vid（可见）",
        96,
        {
          conditions: [
            { attr: "vid", op: "eq", value: vid },
            { attr: "visibleToUser", op: "eq", value: true },
          ],
        },
        [`点击可见节点 vid=${vid}`],
      ),
    );
    const stableText = semanticNodeText(context.pickedNode);
    if (
      stableText &&
      !isDynamicCountdownText(stableText) &&
      !hasDynamicNumericPart(stableText) &&
      isHighCollisionGenericResource(vid)
    ) {
      seeds.push(
        singleSeed(
          "exactVid",
          "精确 vid + 文本守卫",
          97,
          {
            conditions: [
              { attr: "vid", op: "eq", value: vid },
              {
                attr: context.pickedNode.attr.text ? "text" : "desc",
                op: "eq",
                value: stableText,
              },
              { attr: "visibleToUser", op: "eq", value: true },
            ],
          },
          [`点击泛化 vid=${vid} 且匹配文本 ${stableText}`],
        ),
      );
    }
  }
  seeds.push(
    singleSeed("exactVid", "精确 vid", 95, exactSelector("vid", vid), [
      `点击节点 vid=${vid}`,
    ]),
  );
  return seeds;
}

export function exactId(context: GenerationContext): CandidateSeed[] {
  const id = context.pickedNode.attr.id;
  if (!id) return [];
  const seeds: CandidateSeed[] = [];
  if (context.pickedNode.attr.visibleToUser) {
    seeds.push(
      singleSeed(
        "exactId",
        "精确 id（可见）",
        94,
        {
          conditions: [
            { attr: "id", op: "eq", value: id },
            { attr: "visibleToUser", op: "eq", value: true },
          ],
        },
        [`点击可见节点 id=${id}`],
      ),
    );
  }
  seeds.push(
    singleSeed("exactId", "精确 id", 93, exactSelector("id", id), [
      `点击节点 id=${id}`,
    ]),
  );
  return seeds;
}

export function exactDesc(context: GenerationContext): CandidateSeed[] {
  const desc = context.pickedNode.attr.desc;
  if (!desc || isMachineAssetText(desc)) return [];
  return [
    singleSeed("exactDesc", "精确 desc", 82, exactSelector("desc", desc), [
      `点击节点 desc=${desc}`,
    ]),
  ];
}

export function typePlusExactAttr(context: GenerationContext): CandidateSeed[] {
  const node = context.pickedNode;
  const typeName = shortTypeName(node);
  const attr = preferredTextualAttr(node);
  if (!attr) return [];
  if (attr.key === "text" && isDynamicCountdownText(attr.value)) return [];

  const seeds: CandidateSeed[] = [];
  const dynamicPrefix =
    attr.key === "text" ? extractDynamicNumericPrefix(attr.value) : null;
  if (dynamicPrefix && node.attr.visibleToUser) {
    seeds.push(
      singleSeed(
        "typePlusExactAttr",
        "类型 + 稳定文本前缀",
        86,
        {
          typeName,
          conditions: [
            { attr: "text", op: "startsWith", value: dynamicPrefix },
            { attr: "visibleToUser", op: "eq", value: true },
          ],
        },
        [`文本含动态数值，使用前缀 ${dynamicPrefix} 提升跨版本稳定性`],
      ),
    );
  }

  // 文本中间有动态变量（如「使用 37.82MB 流量下载」「距离活动结束 03:12:45 还有奖品」）时，
  // 优先产出「稳定 vid/id + 前缀/后缀（支持 fastQuery）」，正则作为兜底。
  const template = analyzeTextTemplate(attr.value);
  if (template.hasVariable && (template.prefix || template.suffix)) {
    const stableRes =
      node.attr.vid &&
      !isObfuscatedResourceId(node.attr.vid) &&
      !isHighCollisionGenericResource(node.attr.vid)
        ? ({ attr: "vid", value: node.attr.vid } as const)
        : node.attr.id &&
            !isObfuscatedResourceId(node.attr.id) &&
            !isHighCollisionGenericResource(node.attr.id)
          ? ({ attr: "id", value: node.attr.id } as const)
          : null;
    const baseResConditions = stableRes
      ? [{ attr: stableRes.attr, op: "eq" as const, value: stableRes.value }]
      : [];
    const visConditions = node.attr.visibleToUser
      ? [{ attr: "visibleToUser" as const, op: "eq" as const, value: true }]
      : [];

    if (template.prefix && template.suffix) {
      if (stableRes) {
        seeds.push(
          singleSeed(
            "typePlusExactAttr",
            `稳定 ${stableRes.attr} + 文本前后缀`,
            91,
            {
              typeName,
              conditions: [
                ...baseResConditions,
                { attr: attr.key, op: "startsWith", value: template.prefix },
                { attr: attr.key, op: "endsWith", value: template.suffix },
                ...visConditions,
              ],
            },
            [
              `文本含中间变量，结合稳定 ${stableRes.attr}=${stableRes.value} 与前缀「${template.prefix}」+ 后缀「${template.suffix}」（支持 fastQuery）`,
            ],
          ),
        );
      }
      seeds.push(
        singleSeed(
          "typePlusExactAttr",
          "类型 + 文本前后缀",
          88,
          {
            typeName,
            conditions: [
              { attr: attr.key, op: "startsWith", value: template.prefix },
              { attr: attr.key, op: "endsWith", value: template.suffix },
              ...visConditions,
            ],
          },
          [
            `文本含中间变量，使用前缀「${template.prefix}」+ 后缀「${template.suffix}」（支持 fastQuery）`,
          ],
        ),
      );
    }

    if (template.prefix && template.prefix !== dynamicPrefix) {
      if (stableRes) {
        seeds.push(
          singleSeed(
            "typePlusExactAttr",
            `稳定 ${stableRes.attr} + 文本前缀`,
            90,
            {
              typeName,
              conditions: [
                ...baseResConditions,
                { attr: attr.key, op: "startsWith", value: template.prefix },
                ...visConditions,
              ],
            },
            [
              `文本含动态变量，使用稳定 ${stableRes.attr}=${stableRes.value} + 前缀「${template.prefix}」（支持 fastQuery）`,
            ],
          ),
        );
      }
      seeds.push(
        singleSeed(
          "typePlusExactAttr",
          "类型 + 文本前缀",
          86,
          {
            typeName,
            conditions: [
              { attr: attr.key, op: "startsWith", value: template.prefix },
              ...visConditions,
            ],
          },
          [`文本含动态变量，使用前缀「${template.prefix}」（支持 fastQuery）`],
        ),
      );
    }

    if (template.suffix && !template.prefix) {
      seeds.push(
        singleSeed(
          "typePlusExactAttr",
          stableRes ? `稳定 ${stableRes.attr} + 文本后缀` : "类型 + 文本后缀",
          stableRes ? 89 : 84,
          {
            typeName,
            conditions: [
              ...baseResConditions,
              { attr: attr.key, op: "endsWith", value: template.suffix },
              ...visConditions,
            ],
          },
          [`文本开头含动态变量，使用后缀「${template.suffix}」`],
        ),
      );
    }

    if (template.regex) {
      seeds.push(
        singleSeed(
          "typePlusExactAttr",
          stableRes ? `稳定 ${stableRes.attr} + 变量正则` : "类型 + 变量正则（兜底）",
          stableRes ? 85 : 79,
          {
            typeName,
            conditions: [
              ...baseResConditions,
              { attr: attr.key, op: "matches", value: template.regex },
              ...visConditions,
            ],
          },
          [
            stableRes
              ? `文本含动态变量，用稳定 ${stableRes.attr} + 正则兜底（保留 fastQuery）`
              : "纯正则兜底匹配动态变量（不支持 fastQuery，建议优先选用前缀/后缀或稳定 vid/id）",
          ],
        ),
      );
    }
  }

  if (typeName && node.attr.visibleToUser) {
    seeds.push(
      singleSeed(
        "typePlusExactAttr",
        "类型 + 精确属性（可见）",
        85,
        {
          typeName,
          conditions: [
            { attr: attr.key, op: "eq", value: attr.value },
            { attr: "visibleToUser", op: "eq", value: true },
          ],
        },
        [`使用 ${typeName} + visibleToUser 限制 ${attr.key}`],
      ),
    );
  }

  if (typeName) {
    seeds.push(
      singleSeed(
        "typePlusExactAttr",
        "类型 + 精确属性",
        84,
        exactSelector(attr.key, attr.value, typeName),
        [`使用 ${typeName} 限制裸 ${attr.key}`],
      ),
    );
  }
  return seeds;
}

export function textMiddleVariable(context: GenerationContext): CandidateSeed[] {
  const node = context.pickedNode;
  const text = node.attr.text ?? node.attr.desc ?? "";
  const info = analyzeTextAnchors(text);
  if (!info.hasVariable || !info.prefix || !info.suffix) return [];
  const attrKey = node.attr.text ? "text" : "desc";
  const conditions: SelectorCondition[] = [
    { attr: attrKey, op: "startsWith", value: info.prefix },
    { attr: attrKey, op: "endsWith", value: info.suffix },
  ];
  if (node.attr.visibleToUser) {
    conditions.push({ attr: "visibleToUser", op: "eq", value: true });
  }
  return [
    singleSeed(
      "typePlusExactAttr",
      "文本中间变量（前后缀）",
      84,
      {
        typeName: shortTypeName(node),
        conditions,
      },
      [
        `文本含 ${info.variableCount} 处动态数字，改用前缀“${info.prefix}”+后缀“${info.suffix}”`,
      ],
    ),
  ];
}

export function exactTextWithContext(context: GenerationContext): CandidateSeed[] {
  const attr = preferredTextualAttr(context.pickedNode);
  if (!attr || !isGenericText(attr.value)) return [];
  if (attr.key === "text" && isDynamicCountdownText(attr.value)) return [];

  const contextNode = findContextTextNode(context);
  if (!contextNode) return [];

  const contextSelector = selectorForTextNode(contextNode);
  const targetSelector = exactSelector(
    attr.key,
    attr.value,
    shortTypeName(context.pickedNode),
  );

  return [
    {
      strategyName: "exactTextWithContext",
      title: "上下文 + 精确文本",
      baseScore: 80,
      plan: {
        kind: "matchesChain",
        context: contextSelector,
        target: targetSelector,
      },
      groupName: groupNameForContext(contextNode, "功能类-自动生成"),
      debugReasons: [`${attr.value} 是泛化短词，补充上下文 ${nodeText(contextNode)}`],
    },
  ];
}

export function textSkipGuarded(context: GenerationContext): CandidateSeed[] {
  const text = context.pickedNode.attr.text ?? context.pickedNode.attr.desc;
  if (!text || !isSkipLikeText(text)) return [];

  return [
    singleSeed("textSkipGuarded", "归一化跳过文本", 78, skipTextSelector(undefined, text), [
      "包含跳过语义，并归一化倒计时文本",
    ]),
  ];
}
