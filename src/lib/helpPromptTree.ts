/** Split from helpPrompt.ts — behavior preserved; public API is re-exported by ./helpPrompt. */
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import { isDynamicCountdownText } from "./countdownText";
import { buildVisualTargetIds } from "./visualTarget";
import { FULLSCREEN_MASK_AREA_THRESHOLD, HOT_AREA_OR_MASK_RE } from "./helpPromptContent";
import { PromptAudience } from "./helpPromptTypes";

export function detectSameScreenConflictsAndMasks(
  snapshot: ParsedGkdSnapshot,
  pickedNode: NormalizedSnapshotNode,
  safeClickableTarget: NormalizedSnapshotNode | null,
  visualStackNodes: NormalizedSnapshotNode[],
): {
  conflictLines: string[];
  maskLines: string[];
  conflictNodes: NormalizedSnapshotNode[];
  fullscreenMasks: NormalizedSnapshotNode[];
} {
  const excludedIds = new Set<number>([
    pickedNode.id,
    ...(safeClickableTarget ? [safeClickableTarget.id] : []),
    ...visualStackNodes.map((n) => n.id),
  ]);

  const probeTargets = [pickedNode];
  if (safeClickableTarget && safeClickableTarget.id !== pickedNode.id) {
    probeTargets.push(safeClickableTarget);
  }

  const attrsToCheck: Array<{
    key: "text" | "desc" | "vid" | "id";
    label: string;
    value: string;
  }> = [];
  const seenProbe = new Set<string>();
  for (const target of probeTargets) {
    for (const key of ["text", "desc", "vid", "id"] as const) {
      const value = target.attr[key]?.trim();
      if (!value) continue;
      const probeKey = `${key}:${value}`;
      if (seenProbe.has(probeKey)) continue;
      seenProbe.add(probeKey);
      attrsToCheck.push({ key, label: key, value });
    }
  }

  const conflictLines: string[] = [];
  const conflictNodeMap = new Map<number, NormalizedSnapshotNode>();

  for (const probe of attrsToCheck) {
    const matches = snapshot.nodes.filter(
      (n) =>
        n.attr.visibleToUser &&
        !excludedIds.has(n.id) &&
        n.attr[probe.key]?.trim() === probe.value,
    );
    if (matches.length === 0) continue;
    for (const m of matches.slice(0, 6)) {
      conflictNodeMap.set(m.id, m);
    }
    const briefList = matches
      .slice(0, 4)
      .map(
        (m) =>
          `#${m.id} ${shortName(m.attr.name)} bounds=${m.attr.left},${m.attr.top},${m.attr.right},${m.attr.bottom} (占比${(nodeAreaRatio(snapshot, m) * 100).toFixed(1)}%)`,
      )
      .join("；");
    conflictLines.push(
      `- ⚠️ 同屏属性冲突：[${probe.label}=${JSON.stringify(probe.value)}] 在同屏另命中 ${matches.length} 个非目标节点（${briefList}）；禁止裸写该属性，必须加祖先/兄弟或弹窗业务文案锚点收窄！`,
    );
  }

  const fullscreenMasks = snapshot.nodes.filter((n) => {
    if (!n.attr.visibleToUser || excludedIds.has(n.id)) return false;
    const ratio = nodeAreaRatio(snapshot, n);
    if (ratio <= FULLSCREEN_MASK_AREA_THRESHOLD) return false;
    if (n.attr.clickable) return true;
    const signals = `${n.attr.vid ?? ""} ${n.attr.id ?? ""} ${n.attr.desc ?? ""}`;
    return HOT_AREA_OR_MASK_RE.test(signals);
  });

  const maskLines = fullscreenMasks.slice(0, 4).map(
    (m) =>
      `- ⚠️ 全屏遮罩/热区层：#${m.id} ${shortName(m.attr.name)} clickable=${m.attr.clickable}${m.attr.vid ? ` vid=${m.attr.vid}` : ""}${m.attr.id ? ` id=${m.attr.id}` : ""} bounds=${m.attr.left},${m.attr.top},${m.attr.right},${m.attr.bottom} (占屏 ${(nodeAreaRatio(snapshot, m) * 100).toFixed(1)}%)；严禁将其作为 @ 抬升或点击目标！`,
  );

  return {
    conflictLines,
    maskLines,
    conflictNodes: Array.from(conflictNodeMap.values()),
    fullscreenMasks,
  };
}

export function formatTreeExcerpt(
  snapshot: ParsedGkdSnapshot,
  pickedNode: NormalizedSnapshotNode | null,
  includeFullTree: boolean,
  audience: PromptAudience,
  conflictNodes: NormalizedSnapshotNode[],
  fullscreenMasks: NormalizedSnapshotNode[],
): string[] {
  if (includeFullTree) {
    const nodes = snapshot.nodes.slice(0, 800);
    return [
      `节点数量 ${snapshot.nodes.length}，输出完整节点树：`,
      ...nodes.map((node) => formatIndentedNode(node)),
      ...(snapshot.nodes.length > nodes.length
        ? [`... 已省略 ${snapshot.nodes.length - nodes.length} 个节点`]
        : []),
    ];
  }

  const maxKeptNodes = audience === "builtin" ? 60 : 120;

  if (snapshot.nodes.length <= maxKeptNodes) {
    return snapshot.nodes.map((node) => formatIndentedNode(node));
  }

  if (!pickedNode) {
    return [
      `节点数量 ${snapshot.nodes.length}，未选择目标，仅展示前 ${maxKeptNodes} 个节点：`,
      ...snapshot.nodes.slice(0, maxKeptNodes).map((node) => formatIndentedNode(node)),
    ];
  }

  const keep = new Set<number>();
  const addChain = (
    node: NormalizedSnapshotNode | undefined | null,
    limit: number,
  ) => {
    let current = node ?? undefined;
    while (current && keep.size < limit) {
      keep.add(current.id);
      current = current.pid >= 0 ? snapshot.nodeById.get(current.pid) : undefined;
    }
  };

  // 1. 必保：目标自身与全祖先链
  addChain(pickedNode, maxKeptNodes);

  // 2. 必保：视觉摞重合节点及其祖先
  const visualIds = buildVisualTargetIds({ snapshot, pickedNode });
  for (const id of visualIds) {
    addChain(snapshot.nodeById.get(id), maxKeptNodes);
  }

  // 3. 必保：冲突属性节点及其父链
  for (const conflictNode of conflictNodes.slice(0, 6)) {
    addChain(conflictNode, maxKeptNodes);
  }

  // 4. 必保：全屏可点击遮罩及其父链
  for (const maskNode of fullscreenMasks.slice(0, 4)) {
    addChain(maskNode, maxKeptNodes);
  }

  // 5. 必保/高优：目标的直接子节点、同父兄弟、父容器的直接兄弟（叔节点）、祖父容器的直接兄弟
  const parentNode =
    pickedNode.pid >= 0 ? snapshot.nodeById.get(pickedNode.pid) : undefined;
  const grandParentNode =
    parentNode && parentNode.pid >= 0
      ? snapshot.nodeById.get(parentNode.pid)
      : undefined;

  const directChildren = snapshot.nodes.filter((node) => node.pid === pickedNode.id);
  const directSiblings = snapshot.nodes
    .filter((node) => node.pid === pickedNode.pid && node.id !== pickedNode.id)
    .sort(
      (a, b) =>
        Math.abs(a.attr.index - pickedNode.attr.index) -
        Math.abs(b.attr.index - pickedNode.attr.index),
    );
  const parentSiblings = parentNode
    ? snapshot.nodes
        .filter((node) => node.pid === parentNode.pid && node.id !== parentNode.id)
        .sort(
          (a, b) =>
            Math.abs(a.attr.index - parentNode.attr.index) -
            Math.abs(b.attr.index - parentNode.attr.index),
        )
    : [];
  const grandParentSiblings = grandParentNode
    ? snapshot.nodes
        .filter(
          (node) =>
            node.pid === grandParentNode.pid && node.id !== grandParentNode.id,
        )
        .sort(
          (a, b) =>
            Math.abs(a.attr.index - grandParentNode.attr.index) -
            Math.abs(b.attr.index - grandParentNode.attr.index),
        )
    : [];

  const structuralReserve = Math.max(8, Math.floor(maxKeptNodes * 0.25));
  const structuralLimit = Math.max(keep.size, maxKeptNodes - structuralReserve);
  for (const node of [
    ...directChildren,
    ...directSiblings,
    ...parentSiblings,
    ...grandParentSiblings,
  ]) {
    if (keep.size >= structuralLimit) break;
    keep.add(node.id);
  }

  // 6. 保锚裁剪（Anchor Preserving）：优先同弹窗子树与近距离的文本/描述/关键 ID 节点
  const targetX = (pickedNode.attr.left + pickedNode.attr.right) / 2;
  const targetY = (pickedNode.attr.top + pickedNode.attr.bottom) / 2;
  const anchorKeywords =
    /(?:title|close|cancel|skip|ad|btn|button|dialog|popup|banner|time|count)/i;
  const ancestorDepthMap = buildAncestorDepthMap(snapshot, pickedNode);

  const candidateAnchors: Array<{
    node: NormalizedSnapshotNode;
    lcaDepth: number;
    distance: number;
  }> = [];
  for (const node of snapshot.nodes) {
    if (keep.has(node.id)) continue;
    const hasText = Boolean(node.attr.text && node.attr.text.trim().length > 0);
    const hasDesc = Boolean(node.attr.desc && node.attr.desc.trim().length > 0);
    const hasKeyId = Boolean(
      (node.attr.vid && anchorKeywords.test(node.attr.vid)) ||
        (node.attr.id && anchorKeywords.test(node.attr.id)),
    );

    if (hasText || hasDesc || hasKeyId) {
      const nx = (node.attr.left + node.attr.right) / 2;
      const ny = (node.attr.top + node.attr.bottom) / 2;
      const distance = Math.hypot(nx - targetX, ny - targetY);
      const lcaDepth = findLcaDepth(snapshot, node, ancestorDepthMap);
      candidateAnchors.push({ node, lcaDepth, distance });
    }
  }

  candidateAnchors.sort((a, b) => {
    if (a.lcaDepth !== b.lcaDepth) return b.lcaDepth - a.lcaDepth;
    return a.distance - b.distance;
  });

  // 逐步加入保锚节点及其到根的祖先链，直到达到上限
  for (const { node } of candidateAnchors) {
    if (keep.size >= maxKeptNodes) break;
    let n: NormalizedSnapshotNode | undefined = node;
    const pathToRoot: NormalizedSnapshotNode[] = [];
    while (n && !keep.has(n.id)) {
      pathToRoot.push(n);
      n = n.pid >= 0 ? snapshot.nodeById.get(n.pid) : undefined;
    }
    if (keep.size + pathToRoot.length <= maxKeptNodes) {
      for (const p of pathToRoot) keep.add(p.id);
    }
  }

  return [
    `节点数量 ${snapshot.nodes.length}，展示目标节点相关子树（含关键文本/组件锚点）：`,
    ...snapshot.nodes
      .filter((node) => keep.has(node.id))
      .slice(0, maxKeptNodes)
      .map((node) => formatIndentedNode(node)),
  ];
}

export function formatNodeDetail(node: NormalizedSnapshotNode): string {
  const { width, height } = nodeDimensions(node);
  return JSON.stringify(
    {
      id: node.id,
      pid: node.pid,
      name: node.attr.name,
      text: node.attr.text,
      desc: node.attr.desc,
      idAttr: node.attr.id,
      vid: node.attr.vid,
      clickable: node.attr.clickable,
      visibleToUser: node.attr.visibleToUser,
      bounds: [node.attr.left, node.attr.top, node.attr.right, node.attr.bottom],
      width,
      height,
      childCount: node.attr.childCount,
      index: node.attr.index,
      depth: node.attr.depth,
    },
    null,
    2,
  );
}

export function formatIndentedNode(node: NormalizedSnapshotNode): string {
  // 保留真实层级缩进，并在行内显式标注 d=/p=#，避免超深节点把父子看成兄弟
  const depth = Math.min(64, Math.max(0, Number.isFinite(node.attr.depth) ? Math.floor(node.attr.depth) : 0));
  return `${"  ".repeat(depth)}${formatNodeLine(node)}`;
}

export function clipNodeText(value: string, max = 200): string {
  return value.length > max ? value.slice(0, max) + "…" : value;
}

export function formatNodeLine(node: NormalizedSnapshotNode): string {
  const { width, height } = nodeDimensions(node);
  const parts = [
    `#${node.id}`,
    shortName(node.attr.name),
    node.attr.clickable ? "clickable" : "",
    node.attr.visibleToUser ? "" : "hidden",
    `d=${node.attr.depth}`,
    `p=#${node.pid}`,
    `idx=${node.attr.index}`,
    `${width}x${height}`,
    node.attr.vid ? `vid=${clipNodeText(node.attr.vid)}` : "",
    node.attr.id ? `id=${clipNodeText(node.attr.id)}` : "",
    node.attr.text ? `text=${JSON.stringify(clipNodeText(node.attr.text))}` : "",
    node.attr.desc ? `desc=${JSON.stringify(clipNodeText(node.attr.desc))}` : "",
    `bounds=${node.attr.left},${node.attr.top},${node.attr.right},${node.attr.bottom}`,
  ].filter(Boolean);
  return parts.join(" ");
}

export function collectNonGenericAnchorNodes(
  snapshot: ParsedGkdSnapshot,
  pickedNode: NormalizedSnapshotNode,
): NormalizedSnapshotNode[] {
  const genericWords = new Set([
    "关闭",
    "取消",
    "跳过",
    "确定",
    "确认",
    "知道",
    "知道了",
    "不再提示",
    "close",
    "cancel",
    "skip",
    "ok",
  ]);
  const ancestorDepthMap = buildAncestorDepthMap(snapshot, pickedNode);
  const popupRootId = findPopupSubtreeRootId(snapshot, pickedNode);
  const targetX = (pickedNode.attr.left + pickedNode.attr.right) / 2;
  const targetY = (pickedNode.attr.top + pickedNode.attr.bottom) / 2;

  const candidates: Array<{
    node: NormalizedSnapshotNode;
    raw: string;
    inSamePopup: boolean;
    lcaDepth: number;
    isBottomNav: boolean;
    distance: number;
  }> = [];

  for (const node of snapshot.nodes) {
    if (node.id === pickedNode.id || !node.attr.visibleToUser) continue;
    const raw = (node.attr.text ?? node.attr.desc ?? "").trim();
    if (!raw || raw.length < 2 || raw.length > 40) continue;
    if (/^\d+$/.test(raw)) continue;
    if (genericWords.has(raw.toLowerCase()) || isDynamicCountdownText(raw)) continue;

    const inSamePopup =
      popupRootId !== null && isDescendantOf(snapshot, node, popupRootId);
    const lcaDepth = findLcaDepth(snapshot, node, ancestorDepthMap);
    const isBottomNav =
      !inSamePopup &&
      snapshot.screenHeight > 0 &&
      node.attr.top >= snapshot.screenHeight * 0.88;
    const nx = (node.attr.left + node.attr.right) / 2;
    const ny = (node.attr.top + node.attr.bottom) / 2;
    const distance = Math.hypot(nx - targetX, ny - targetY);
    candidates.push({
      node,
      raw,
      inSamePopup,
      lcaDepth,
      isBottomNav,
      distance,
    });
  }

  candidates.sort((a, b) => {
    if (a.inSamePopup !== b.inSamePopup) return a.inSamePopup ? -1 : 1;
    if (a.isBottomNav !== b.isBottomNav) return a.isBottomNav ? 1 : -1;
    if (a.lcaDepth !== b.lcaDepth) return b.lcaDepth - a.lcaDepth;
    return a.distance - b.distance;
  });

  const seenText = new Set<string>();
  const out: NormalizedSnapshotNode[] = [];
  for (const candidate of candidates) {
    if (seenText.has(candidate.raw)) continue;
    seenText.add(candidate.raw);
    out.push(candidate.node);
    if (out.length >= 6) break;
  }
  return out;
}

export function buildAncestorDepthMap(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): Map<number, number> {
  const map = new Map<number, number>();
  let current: NormalizedSnapshotNode | undefined = node;
  while (current) {
    map.set(current.id, current.attr.depth);
    current = current.pid >= 0 ? snapshot.nodeById.get(current.pid) : undefined;
  }
  return map;
}

export function findLcaDepth(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
  targetAncestors: Map<number, number>,
): number {
  let current: NormalizedSnapshotNode | undefined = node;
  while (current) {
    const depth = targetAncestors.get(current.id);
    if (depth !== undefined) return depth;
    current = current.pid >= 0 ? snapshot.nodeById.get(current.pid) : undefined;
  }
  return -1;
}

export function findPopupSubtreeRootId(
  snapshot: ParsedGkdSnapshot,
  pickedNode: NormalizedSnapshotNode,
): number | null {
  let highestNonFullscreen: NormalizedSnapshotNode | null = null;
  let current: NormalizedSnapshotNode | undefined =
    pickedNode.pid >= 0 ? snapshot.nodeById.get(pickedNode.pid) : undefined;
  while (current) {
    const ratio = nodeAreaRatio(snapshot, current);
    if (ratio < FULLSCREEN_MASK_AREA_THRESHOLD && current.attr.depth >= 1) {
      highestNonFullscreen = current;
    }
    current = current.pid >= 0 ? snapshot.nodeById.get(current.pid) : undefined;
  }
  return highestNonFullscreen?.id ?? null;
}

export function isDescendantOf(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
  ancestorId: number,
): boolean {
  let current: NormalizedSnapshotNode | undefined = node;
  while (current) {
    if (current.id === ancestorId) return true;
    current = current.pid >= 0 ? snapshot.nodeById.get(current.pid) : undefined;
  }
  return false;
}

export function nodeDimensions(node: NormalizedSnapshotNode): {
  width: number;
  height: number;
} {
  const width =
    Math.max(0, node.attr.right - node.attr.left) ||
    Math.max(0, node.attr.width ?? 0);
  const height =
    Math.max(0, node.attr.bottom - node.attr.top) ||
    Math.max(0, node.attr.height ?? 0);
  return { width, height };
}

export function nodeAreaRatio(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): number {
  const screenArea = Math.max(1, snapshot.screenWidth * snapshot.screenHeight);
  const { width, height } = nodeDimensions(node);
  return (width * height) / screenArea;
}

export function shortName(name: string): string {
  return name.slice(name.lastIndexOf(".") + 1);
}
