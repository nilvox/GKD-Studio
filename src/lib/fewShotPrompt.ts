/** Split from fewShotRetrieval.ts — behavior preserved; public API is re-exported by ./fewShotRetrieval. */
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import { ANCHOR_WORDS, FewShotContext, FewShotHit, FewShotNodeBrief, FewShotQuery, FewShotTarget } from "./fewShotTypes";
import { buildFeatureTokens, extractEffectiveResourceId, shortClassName } from "./fewShotRetrievalCore";

export function describeNode(node: FewShotNodeBrief): string {
  const parts = [shortClassName(node.name)];
  if (node.vid) parts.push(`vid="${node.vid}"`);
  if (node.text) parts.push(`text="${node.text}"`);
  if (node.desc) parts.push(`desc="${node.desc}"`);
  parts.push(node.clickable ? "clickable=true" : "clickable=false");
  return parts.join(" ");
}

export function describeTarget(target: FewShotTarget): string {
  const parts = [shortClassName(target.name)];
  if (target.vid) parts.push(`vid="${target.vid}"`);
  if (target.text) parts.push(`text="${target.text}"`);
  if (target.desc) parts.push(`desc="${target.desc}"`);
  parts.push(target.clickable ? "clickable=true" : "clickable=false");
  if (target.childCount !== null) parts.push(`childCount=${target.childCount}`);
  if (target.bounds?.length === 4) {
    const [left, top, right, bottom] = target.bounds;
    parts.push(`bounds=[${left},${top},${right},${bottom}]`);
  }
  return parts.join(" ");
}

export function describeTargetForExample(target: FewShotTarget): string {
  const parts = [shortClassName(target.name)];
  if (target.vid) parts.push(`vid="${target.vid}"`);
  if (target.text) parts.push(`text="${target.text}"`);
  if (target.desc) parts.push(`desc="${target.desc}"`);
  parts.push(target.clickable ? "clickable=true" : "clickable=false");
  if (target.childCount !== null) parts.push(`childCount=${target.childCount}`);
  return parts.join(" ");
}

/** 拼装可直接喂给大模型的 few-shot prompt。 */
export function buildFewShotPrompt(
  query: FewShotQuery,
  examples: FewShotHit[],
): string {
  const lines: string[] = [];
  lines.push("你是 GKD 规则专家。根据给定的目标控件和局部界面上下文，输出一条 GKD 选择器。");
  lines.push("");
  lines.push("## 目标控件（必须唯一命中它）");
  lines.push(describeTarget(query.target));
  lines.push(`层级路径：${query.context.targetPath || "未知"}`);

  if (query.context.siblings.length > 0) {
    lines.push("");
    lines.push("## 同层兄弟节点");
    for (const sibling of query.context.siblings.slice(0, 8)) {
      lines.push(`- ${describeNode(sibling)}`);
    }
  }
  if (query.context.anchors.length > 0) {
    lines.push("");
    lines.push("## 语义锚点");
    for (const anchor of query.context.anchors.slice(0, 6)) {
      const words = anchor.anchorWords?.length ? ` (锚点: ${anchor.anchorWords.join("/")})` : "";
      lines.push(`- ${describeNode(anchor)}${words}`);
    }
  }

  if (examples.length > 0) {
    lines.push("");
    lines.push("## 相似历史案例（官方标准答案）");
    examples.forEach((hit, index) => {
      lines.push(
        `案例 ${index + 1}（相似度 ${hit.score.toFixed(2)}，来自 ${hit.record.appName}）：`,
      );
      lines.push(`  目标：${describeTarget(hit.record.target)}`);
      const siblings = hit.record.context.siblings.slice(0, 3).map(describeNode);
      if (siblings.length > 0) lines.push(`  上下文：${siblings.join("；")}`);
      lines.push(`  答案：${hit.record.selector}`);
    });
  }

  lines.push("");
  lines.push("## 输出要求");
  lines.push("- 只输出选择器字符串，不要解释、不要代码块");
  lines.push("- 优先使用 vid/id/text/desc 等稳定属性；目标没有稳定属性时，用相邻文字做锚点");
  lines.push("- 选择器必须在当前界面上唯一命中目标控件，不能点到广告或其它按钮");
  return lines.join("\n");
}

/** 把检索到的官方案例格式化成完整规则 prompt 的一段；只教写法，不泄漏当前答案。 */
export function formatFewShotExamples(examples: FewShotHit[]): string[] {
  const lines: string[] = [];
  examples.forEach((hit, index) => {
    lines.push(
      `案例 ${index + 1}（相似度 ${hit.score.toFixed(2)}，来自 ${hit.record.appName}，形态 ${hit.record.selectorShape.kind}）：`,
    );
    lines.push(`  目标：${describeTargetForExample(hit.record.target)}`);
    const siblings = hit.record.context.siblings.slice(0, 3).map(describeNode);
    if (siblings.length > 0) lines.push(`  上下文：${siblings.join("；")}`);
    lines.push(`  答案：${hit.record.selector}`);
  });
  return lines;
}

export function toBrief(node: NormalizedSnapshotNode): FewShotNodeBrief {
  const hits: string[] = [];
  const resId = extractEffectiveResourceId(node);
  const text = `${node.attr.text ?? ""} ${node.attr.desc ?? ""} ${resId ?? ""}`.toLowerCase();
  for (const word of ANCHOR_WORDS) {
    if (text.includes(word.toLowerCase())) hits.push(word);
  }
  return {
    id: node.id,
    name: node.attr.name,
    vid: resId,
    text: node.attr.text,
    desc: node.attr.desc,
    clickable: node.attr.clickable,
    visible: node.attr.visibleToUser,
    ...(hits.length > 0 ? { anchorWords: [...new Set(hits)] } : {}),
  };
}

/** 从实时快照构建检索 query，供软件内直接调用。 */
export function buildQueryFromSnapshot(
  snapshot: ParsedGkdSnapshot,
  targetNode: NormalizedSnapshotNode,
  ancestors: NormalizedSnapshotNode[],
  siblings: NormalizedSnapshotNode[],
): FewShotQuery {
  const target: FewShotTarget = {
    id: targetNode.id,
    name: targetNode.attr.name,
    vid: extractEffectiveResourceId(targetNode),
    text: targetNode.attr.text,
    desc: targetNode.attr.desc,
    clickable: targetNode.attr.clickable,
    childCount: targetNode.attr.childCount,
    depth: targetNode.attr.depth,
    bounds: [
      targetNode.attr.left,
      targetNode.attr.top,
      targetNode.attr.right,
      targetNode.attr.bottom,
    ],
  };
  const ancestorBriefs = ancestors.slice(0, 4).map(toBrief);
  const siblingBriefs = siblings
    .filter((node) => node.attr.visibleToUser)
    .slice(0, 8)
    .map(toBrief);

  // ancestors[0] 是 targetNode 的直接父节点（id === targetNode.pid），
  // 扫描 targetNode.pid（同父兄弟）与 ancestors[1]?.id（叔节点）避免重复。
  const scanIds = new Set<number>([
    targetNode.pid,
    ...(ancestors[1] ? [ancestors[1].id] : []),
  ]);
  const anchors: FewShotNodeBrief[] = [];
  for (const node of snapshot.nodes) {
    if (node.id === targetNode.id || !scanIds.has(node.pid)) continue;
    if (!node.attr.visibleToUser) continue;
    const brief = toBrief(node);
    if (brief.anchorWords?.length) anchors.push(brief);
    if (anchors.length >= 8) break;
  }

  const context: FewShotContext = {
    ancestors: ancestorBriefs,
    siblings: siblingBriefs,
    anchors,
    targetPath: [
      ...ancestorBriefs.map((node) => shortClassName(node.name)).reverse(),
      shortClassName(targetNode.attr.name),
    ].join(" > "),
  };
  return { target, context, features: buildFeatureTokens({ target, context }) };
}
