/** Split from fewShotRetrieval.ts — behavior preserved; public API is re-exported by ./fewShotRetrieval. */
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import { BARE_SINGLE_TEXT_OR_DESC_RE, CONTEXT_RELATION_SELECTOR_RE, FewShotContext, FewShotHit, FewShotQuery, FewShotRecord, FewShotTarget, RESOURCE_ID_SELECTOR_RE, SYSTEM_GENERIC_ID_PREFIX, TOKEN_WEIGHTS } from "./fewShotTypes";

export function tokenWeight(token: string): number {
  for (const [pattern, weight] of TOKEN_WEIGHTS) {
    if (pattern.test(token)) return weight;
  }
  return 0.2;
}

export function bucket(value: number | null, cuts: Array<[number, string]>): string {
  if (value === null || value === undefined) return "na";
  for (const [edge, label] of cuts) {
    if (value <= edge) return label;
  }
  return cuts[cuts.length - 1][1] + "+";
}

export function shortClassName(name: string): string {
  return name.split(".").pop() || name;
}

/** 提取节点的有效资源标识：优先 vid，否则取非系统通用 id 的后缀名称。 */
export function extractEffectiveResourceId(node: NormalizedSnapshotNode): string | null {
  const vid = node.attr.vid?.trim();
  if (vid) return vid;
  const id = node.attr.id?.trim();
  if (!id || SYSTEM_GENERIC_ID_PREFIX.test(id)) return null;
  const slashIndex = id.lastIndexOf("/");
  const shortId = slashIndex >= 0 ? id.slice(slashIndex + 1).trim() : id;
  return shortId || null;
}

/** 同分排序优先含上下文关系或资源 ID 锚点的写法，避免把裸泛用词排在前面。 */
export function selectorTieBreakPriority(record: FewShotRecord): number {
  const selector = record.selector.trim();
  let priority = 0;
  if (
    record.selectorShape.hasHierarchy ||
    record.selectorShape.hasSibling ||
    CONTEXT_RELATION_SELECTOR_RE.test(selector)
  ) {
    priority += 3;
  }
  if (RESOURCE_ID_SELECTOR_RE.test(selector)) {
    priority += 2;
  }
  if (record.selectorShape.hasAt || selector.includes("@")) {
    priority += 1;
  }
  if (BARE_SINGLE_TEXT_OR_DESC_RE.test(selector)) {
    priority -= 2;
  }
  return priority;
}

export function compareFewShotHits(a: FewShotHit, b: FewShotHit): number {
  if (Math.abs(b.score - a.score) > 1e-9) return b.score - a.score;
  const priorityDiff =
    selectorTieBreakPriority(b.record) - selectorTieBreakPriority(a.record);
  if (priorityDiff !== 0) return priorityDiff;
  const lengthDiff = a.record.selector.length - b.record.selector.length;
  if (lengthDiff !== 0) return lengthDiff;
  return a.record.id < b.record.id ? -1 : a.record.id > b.record.id ? 1 : 0;
}

/** 从目标与上下文生成检索特征 token。 */
export function buildFeatureTokens(input: {
  target: FewShotTarget;
  context: FewShotContext;
  selectorShape?: FewShotRecord["selectorShape"];
}): string[] {
  const { target, context, selectorShape } = input;
  const tokens = new Set<string>([
    "cls:" + shortClassName(target.name || "View"),
    "vid:" + (target.vid ? "yes" : "no"),
    "txt:" + (target.text ? "yes" : "no"),
    "desc:" + (target.desc ? "yes" : "no"),
    "click:" + (target.clickable ? "yes" : "no"),
    "cc:" + bucket(target.childCount, [[0, "0"], [1, "1"], [3, "2-3"]]),
    "depth:" + bucket(target.depth, [[3, "d0-3"], [5, "d4-5"], [8, "d6-8"]]),
  ]);
  if (selectorShape) {
    tokens.add("kind:" + selectorShape.kind);
    if (selectorShape.hasAt) tokens.add("op:at");
    if (selectorShape.hasUnion) tokens.add("op:union");
    for (const attr of selectorShape.attrs) tokens.add("attr:" + attr);
  }
  for (const anchor of context.anchors) {
    for (const word of anchor.anchorWords ?? []) tokens.add("anchor:" + word);
  }
  return [...tokens].sort();
}

/** 加权余弦相似度。权重只看 token 前缀，因此分母可以缓存。 */
export function featureSimilarity(a: string[], b: string[]): number {
  const left = new Map<string, number>();
  let normA = 0;
  for (const token of a) {
    const weight = tokenWeight(token);
    left.set(token, weight);
    normA += weight * weight;
  }
  let normB = 0;
  let dot = 0;
  for (const token of b) {
    const weight = tokenWeight(token);
    normB += weight * weight;
    const other = left.get(token);
    if (other !== undefined) dot += other * weight;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / Math.sqrt(normA * normB);
}

/** 在真值库里检索 Top-K 相似案例。 */
export function retrieveFewShot(
  library: FewShotRecord[],
  query: FewShotQuery,
  k = 3,
): FewShotHit[] {
  const hits: FewShotHit[] = [];
  for (const record of library) {
    const score = featureSimilarity(query.features, record.features);
    hits.push({ record, score });
  }
  hits.sort(compareFewShotHits);

  const seen = new Set<string>();
  const picked: FewShotHit[] = [];
  for (const hit of hits) {
    if (seen.has(hit.record.selector)) continue;
    seen.add(hit.record.selector);
    picked.push(hit);
    if (picked.length >= Math.max(0, k)) break;
  }
  return picked;
}
