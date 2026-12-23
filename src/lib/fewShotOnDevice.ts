/** Split from fewShotRetrieval.ts — behavior preserved; public API is re-exported by ./fewShotRetrieval. */
import distilledCompactRaw from "../data/distilledFewShot.json";
import { isDynamicCountdownText } from "./countdownText";
import type { NodePickResult, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import { ANCHOR_WORDS, FewShotHit, FewShotNodeBrief, FewShotRecord } from "./fewShotTypes";
import { bucket, compareFewShotHits, extractEffectiveResourceId, shortClassName } from "./fewShotRetrievalCore";

export interface CompactDistilledEntry {
  i: string;
  a: string;
  n: string;
  k: string;
  s: string;
  t: [string, string | null, string | null, string | null, number, number | null];
  b: Array<[string, string | null, string | null, string | null, number]>;
  f: string[];
}

export const OBFUSCATED_VID_SET = new Set([
  "obfuscated",
  "0_resource_name_obfuscated",
  "arg",
  "pdd",
  "unused_res_a",
]);

export const ON_DEVICE_TOKEN_WEIGHTS: Array<[RegExp, number]> = [
  [/^vid:/, 1.6],
  [/^click:/, 1.5],
  [/^txt:/, 1.4],
  [/^anchor:/, 1.4],
  [/^cls:/, 1.1],
  [/^ctx:/, 1.0],
  [/^desc:/, 0.5],
  [/^cc:/, 0.4],
  [/^depth:/, 0.3],
];

export function onDeviceTokenWeight(token: string): number {
  for (const [pattern, weight] of ON_DEVICE_TOKEN_WEIGHTS) {
    if (pattern.test(token)) return weight;
  }
  return 0.2;
}

export function onDeviceSimilarity(a: string[], b: string[]): number {
  const left = new Map<string, number>();
  let normA = 0;
  for (const token of a) {
    const weight = onDeviceTokenWeight(token);
    left.set(token, weight);
    normA += weight * weight;
  }
  let normB = 0;
  let dot = 0;
  for (const token of b) {
    const weight = onDeviceTokenWeight(token);
    normB += weight * weight;
    const other = left.get(token);
    if (other !== undefined) dot += other * weight;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / Math.sqrt(normA * normB);
}

export function isObfuscatedVidValue(vid: string | null | undefined): boolean {
  if (!vid) return false;
  if (OBFUSCATED_VID_SET.has(vid)) return true;
  if (/^unused_res_/i.test(vid)) return true;
  if (/^[a-z0-9]{1,3}$/.test(vid) && /\d/.test(vid)) return true;
  return false;
}

export function isDynamicCountdownValue(text: string | null | undefined): boolean {
  if (!text) return false;
  return isDynamicCountdownText(text);
}

export let hydratedDistilledLibrary: Array<{
  record: FewShotRecord;
  obsTokens: string[];
}> | null = null;

/** 读取内置于端侧包中的百 KB 级蒸馏官方案例库。 */
export function getDistilledFewShotLibrary(): FewShotRecord[] {
  return ensureDistilledEntries().map((entry) => entry.record);
}

export function ensureDistilledEntries(): Array<{
  record: FewShotRecord;
  obsTokens: string[];
}> {
  if (hydratedDistilledLibrary) return hydratedDistilledLibrary;
  const raw = distilledCompactRaw as unknown as CompactDistilledEntry[];
  hydratedDistilledLibrary = raw.map((entry) => {
    const [cls, vid, text, desc, clickableNum, childCount] = entry.t;
    const siblings: FewShotNodeBrief[] = entry.b.map((sib, idx) => ({
      id: idx + 2,
      name: sib[0],
      vid: sib[1],
      text: sib[2],
      desc: sib[3],
      clickable: sib[4] === 1,
      visible: true,
    }));
    const record: FewShotRecord = {
      id: entry.i,
      appId: entry.a,
      appName: entry.n,
      groupName: null,
      selector: entry.s,
      selectorShape: {
        kind: entry.k,
        hasAt: entry.s.includes("@"),
        hasUnion: entry.s.includes("||"),
        hasHierarchy: entry.k === "hierarchy",
        hasSibling: entry.k === "sibling",
        attrs: [],
      },
      target: {
        id: 1,
        name: cls,
        vid,
        text,
        desc,
        clickable: clickableNum === 1,
        childCount,
        depth: null,
        bounds: [],
      },
      context: {
        ancestors: [],
        siblings,
        anchors: [],
        targetPath: cls,
      },
      features: entry.f,
    };
    return { record, obsTokens: entry.f };
  });
  return hydratedDistilledLibrary;
}

/** 从实时快照与选点提取零真值泄漏的可观测特征，检索端侧蒸馏案例（兼顾跨应用与写法形态多样性）。 */
export function retrieveOnDeviceFewShot({
  snapshot,
  pickResult,
  k = 3,
}: {
  snapshot: ParsedGkdSnapshot;
  pickResult: NodePickResult | null;
  k?: number;
}): FewShotHit[] {
  if (!pickResult || k <= 0) return [];
  const targetNode = pickResult.pickedNode;
  const visibleNodes = snapshot.nodes.filter((n) => n.attr.visibleToUser);
  const tokens = new Set<string>([
    "cls:" + shortClassName(targetNode.attr.name || "View"),
    "desc:" + (targetNode.attr.desc ? "yes" : "no"),
    "cc:" + bucket(targetNode.attr.childCount, [[0, "0"], [1, "1"], [3, "2-3"]]),
    "depth:" + bucket(targetNode.attr.depth, [[3, "d0-3"], [5, "d4-5"], [8, "d6-8"]]),
  ]);

  const targetResId = extractEffectiveResourceId(targetNode);
  if (!targetResId) {
    tokens.add("vid:no");
  } else if (isObfuscatedVidValue(targetResId)) {
    tokens.add("vid:obfuscated");
  } else {
    const vidHits = visibleNodes.filter(
      (n) => extractEffectiveResourceId(n) === targetResId,
    ).length;
    tokens.add(vidHits > 1 ? "vid:multi" : "vid:unique");
  }

  if (!targetNode.attr.text) {
    tokens.add("txt:no");
  } else if (isDynamicCountdownValue(targetNode.attr.text)) {
    tokens.add("txt:countdown");
  } else {
    const txtHits = visibleNodes.filter((n) => n.attr.text === targetNode.attr.text).length;
    tokens.add(txtHits > 1 ? "txt:multi" : "txt:unique");
  }

  if (targetNode.attr.clickable) {
    tokens.add("click:self");
    const wrapsTextChild = visibleNodes.some(
      (n) =>
        n.pid === targetNode.id &&
        Boolean(n.attr.text || n.attr.desc) &&
        !n.attr.clickable,
    );
    if (!targetNode.attr.text && wrapsTextChild) {
      tokens.add("click:wraps_text_child");
    }
  } else {
    const firstClickIdx = pickResult.ancestors.findIndex((a) => a.attr.clickable);
    if (firstClickIdx === 0) tokens.add("click:parent_direct");
    else if (firstClickIdx > 0) tokens.add("click:parent_deep");
    else tokens.add("click:none");
  }

  const visibleSiblings = pickResult.siblings.filter((s) => s.attr.visibleToUser);
  if (visibleSiblings.some((s) => s.attr.text || s.attr.desc)) {
    tokens.add("ctx:sib_text");
  }
  if (
    visibleSiblings.some((s) => {
      const resId = extractEffectiveResourceId(s);
      return Boolean(resId && !isObfuscatedVidValue(resId));
    })
  ) {
    tokens.add("ctx:sib_vid");
  }
  if (
    pickResult.ancestors.slice(0, 4).some((a) => {
      const resId = extractEffectiveResourceId(a);
      return Boolean(resId && !isObfuscatedVidValue(resId));
    })
  ) {
    tokens.add("ctx:anc_vid");
  }

  const anchorSourceNodes = [
    targetNode,
    ...visibleSiblings.slice(0, 8),
    ...pickResult.nearbyTextNodes.slice(0, 8),
    ...pickResult.ancestors.slice(0, 3),
  ];
  for (const node of anchorSourceNodes) {
    const resId = extractEffectiveResourceId(node);
    const text = `${node.attr.text ?? ""} ${node.attr.desc ?? ""} ${resId ?? ""}`.toLowerCase();
    for (const word of ANCHOR_WORDS) {
      if (text.includes(word.toLowerCase())) tokens.add("anchor:" + word);
    }
  }

  const queryTokens = [...tokens].sort();
  const entries = ensureDistilledEntries();
  const scored: FewShotHit[] = [];
  for (const entry of entries) {
    if (entry.record.appId === snapshot.appId) continue;
    const score = onDeviceSimilarity(queryTokens, entry.obsTokens);
    scored.push({ record: entry.record, score });
  }

  scored.sort(compareFewShotHits);

  if (scored.length === 0) return [];

  const bestScore = scored[0].score;
  const picked: FewShotHit[] = [];
  const seenSelectors = new Set<string>();
  const usedKinds = new Set<string>();

  // 第一轮：优先覆盖不同写法形态（只要相似度不低于最佳分数的 72%），让模型同时学到主形态与邻近结构写法
  for (const hit of scored) {
    if (picked.length >= k) break;
    if (seenSelectors.has(hit.record.selector)) continue;
    const kind = hit.record.selectorShape.kind;
    if (usedKinds.has(kind)) continue;
    if (picked.length > 0 && hit.score < bestScore * 0.72) continue;
    seenSelectors.add(hit.record.selector);
    usedKinds.add(kind);
    picked.push(hit);
  }

  // 第二轮：按纯分数补足剩余槽位
  for (const hit of scored) {
    if (picked.length >= k) break;
    if (seenSelectors.has(hit.record.selector)) continue;
    seenSelectors.add(hit.record.selector);
    picked.push(hit);
  }

  return picked;
}
