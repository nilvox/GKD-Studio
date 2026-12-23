import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";

export interface SnapshotNodeStats {
  total: number;
  visible: number;
  clickable: number;
  interactive: number;
  missingAttr: number;
  zeroSize: number;
}

/** 只读统计，不修改快照；供工作区顶部和节点树共享。 */
export function getSnapshotNodeStats(snapshot: ParsedGkdSnapshot): SnapshotNodeStats {
  const stats: SnapshotNodeStats = {
    total: snapshot.nodes.length,
    visible: 0,
    clickable: 0,
    interactive: 0,
    missingAttr: 0,
    zeroSize: 0,
  };
  for (const node of snapshot.nodes) {
    if (node.missingAttr) {
      stats.missingAttr += 1;
      continue;
    }
    const attr = node.attr;
    const width = attr.right - attr.left;
    const height = attr.bottom - attr.top;
    if (width <= 0 || height <= 0) stats.zeroSize += 1;
    if (attr.visibleToUser && width > 0 && height > 0) stats.visible += 1;
    if (attr.clickable) stats.clickable += 1;
    if (attr.clickable || attr.longClickable) stats.interactive += 1;
  }
  return stats;
}
