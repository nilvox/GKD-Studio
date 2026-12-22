/** normalizeSnapshot 归一化原始 GKD 快照，展开节点树、生成 nodeById Map。
 * 被 deviceApi.loadSnapshot 和测试文件复用。 */
import type {
  NormalizedSnapshotNode,
  ParsedGkdSnapshot,
  RawGkdSnapshot,
  RawSnapshotNode,
  SnapshotNodeAttr,
} from "../types/gkdSnapshot";

export function normalizeSnapshot(
  raw: RawGkdSnapshot,
  screenshotUrl: string,
  sourceName: string,
): ParsedGkdSnapshot {
  const nodes = raw.nodes.map(normalizeNode);
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  for (const node of nodes) {
    if (node.pid >= 0) {
      nodeById.get(node.pid)?.children.push(node.id);
    }
  }

  return {
    id: raw.id,
    appId: raw.appId,
    activityId: raw.activityId,
    screenWidth: raw.screenWidth,
    screenHeight: raw.screenHeight,
    isLandscape: raw.isLandscape,
    appInfo: raw.appInfo,
    gkdAppInfo: raw.gkdAppInfo,
    device: raw.device,
    nodes,
    nodeById,
    screenshotUrl,
    sourceName,
  };
}

function normalizeNode(node: RawSnapshotNode): NormalizedSnapshotNode {
  const sourceAttr = node.attr ?? null;
  const missingAttr = sourceAttr === null;
  const attr: SnapshotNodeAttr = sourceAttr ?? {
    id: null,
    vid: null,
    name: "",
    text: null,
    desc: null,
    clickable: false,
    focusable: false,
    checkable: false,
    checked: false,
    editable: false,
    longClickable: false,
    visibleToUser: false,
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    childCount: 0,
    index: 0,
    depth: 0,
  };
  return {
    ...node,
    ...(missingAttr ? { missingAttr: true } : {}),
    attr: {
      ...attr,
      id: attr.id ?? null,
      vid: attr.vid ?? null,
      text: attr.text ?? null,
      desc: attr.desc ?? null,
      clickable: Boolean(attr.clickable),
      focusable: Boolean(attr.focusable),
      checkable: Boolean(attr.checkable),
      checked: Boolean(attr.checked),
      editable: Boolean(attr.editable),
      longClickable: Boolean(attr.longClickable),
      visibleToUser: Boolean(attr.visibleToUser),
    },
    children: [],
  };
}
