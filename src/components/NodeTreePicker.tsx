import { useMemo, useState } from "react";
import type {
  NormalizedSnapshotNode,
  ParsedGkdSnapshot,
} from "../types/gkdSnapshot";

import { X } from "lucide-react";
import { ModalLayer } from "./ModalLayer";
import { useSheetResize } from "../lib/useSheetResize";
import { getSnapshotNodeStats } from "../lib/nodeStats";
import "./NodeTreePicker.css";

export interface NodeTreePickerProps {
  snapshot: ParsedGkdSnapshot;
  currentNodeId?: number | null;
  onSelect: (node: NormalizedSnapshotNode) => void;
  onClose: () => void;
}

const NODE_TREE_LIMIT = 200;

function isWholeScreen(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): boolean {
  const width = node.attr.right - node.attr.left;
  const height = node.attr.bottom - node.attr.top;
  return width >= snapshot.screenWidth * 0.98 && height >= snapshot.screenHeight * 0.98;
}

function labelOf(node: NormalizedSnapshotNode): string {
  if (node.missingAttr) return "缺失属性（NullNode）";
  const text = node.attr.text || node.attr.desc;
  if (text) return text.length > 40 ? text.slice(0, 40) + "…" : text;
  return node.attr.vid || node.attr.id?.split("/").pop() || "(无文字)";
}

function typeLabel(node: NormalizedSnapshotNode): string {
  if (node.missingAttr) return "缺失属性";
  return node.attr.name.split(".").pop() || node.attr.name || "Unknown";
}

function displayAttr(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "是" : "否";
  return String(value);
}

function NodeDetail({ node }: { node: NormalizedSnapshotNode }) {
  const attr = node.attr;
  const rows: Array<[string, unknown]> = [
    ["name 类名", attr.name],
    ["id", attr.id],
    ["vid", attr.vid],
    ["text", attr.text],
    ["desc", attr.desc],
    ["clickable", attr.clickable],
    ["focusable", attr.focusable],
    ["checkable", attr.checkable],
    ["checked", attr.checked],
    ["editable", attr.editable],
    ["longClickable", attr.longClickable],
    ["visibleToUser", attr.visibleToUser],
    ["left / top", `${attr.left} / ${attr.top}`],
    ["right / bottom", `${attr.right} / ${attr.bottom}`],
    ["width × height", `${attr.width} × ${attr.height}`],
    ["childCount", attr.childCount],
    ["index", attr.index],
    ["depth", attr.depth],
    ["idQf", node.idQf],
    ["textQf", node.textQf],
    ["missingAttr", Boolean(node.missingAttr)],
  ];
  return (
    <section className="node-tree-detail" aria-label={`节点 #${node.id} 属性`}>
      <div className="node-tree-detail-head">
        <strong>节点 #{node.id} · {typeLabel(node)}</strong>
        <span>pid={node.pid}</span>
      </div>
      {node.missingAttr ? (
        <p className="node-tree-detail-warning">
          官方快照中该节点为 NullNode/nullAttr，属性不可用；仅保留树位置用于审查。
        </p>
      ) : null}
      <dl className="node-tree-attr-grid">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{displayAttr(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function NodeTreePicker({
  snapshot,
  currentNodeId,
  onSelect,
  onClose,
}: NodeTreePickerProps) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [detailNodeId, setDetailNodeId] = useState<number | null>(null);
  const { panelRef, panelStyle, handleProps } = useSheetResize(true);
  const stats = useMemo(() => getSnapshotNodeStats(snapshot), [snapshot]);
  const nodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.nodes
      .filter((node) => {
        if (showAll) return true;
        if (node.missingAttr) return false;
        const width = node.attr.right - node.attr.left;
        const height = node.attr.bottom - node.attr.top;
        return width > 0 && height > 0 && !isWholeScreen(snapshot, node);
      })
      .filter((node) => {
        if (!q) return true;
        return [node.attr.text, node.attr.desc, node.attr.id, node.attr.vid, node.attr.name]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [snapshot, query, showAll]);
  const shownNodes = nodes.slice(0, NODE_TREE_LIMIT);
  const detailNode = detailNodeId === null
    ? null
    : snapshot.nodeById.get(detailNodeId) ?? null;

  return (
    <ModalLayer>
    <div className="gkd-sheet-backdrop" role="presentation" onClick={onClose}>
      <section
        ref={panelRef}
        style={panelStyle}
        aria-label="节点树"
        aria-modal="true"
        className="gkd-sheet-panel node-tree-picker"
        role="dialog"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className="gkd-sheet-handle sheet-resize-handle"
          aria-hidden="true"
          {...handleProps}
        />
        <div className="gkd-sheet-head">
          <div>
            <h2>节点树</h2>
            <p>
              共 {stats.total} 节点 · 可见 {stats.visible} · 可点 {stats.clickable}
              {stats.missingAttr > 0 ? ` · 缺失属性 ${stats.missingAttr}` : ""}
            </p>
          </div>
          <button
            aria-label="关闭节点树"
            className="android-icon-button"
            type="button"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        <input
          aria-label="搜索节点"
          className="node-tree-search"
          placeholder="搜索 text / desc / id / vid / 类名"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <label className="node-tree-show-all">
          <input
            checked={showAll}
            type="checkbox"
            onChange={(event) => setShowAll(event.target.checked)}
          />
          显示全屏 / 零尺寸 / 缺失属性节点
        </label>
        <div className="node-tree-list">
          {shownNodes.map((node) => {
            const selected = node.id === currentNodeId;
            return (
              <div
                key={node.id}
                className={"node-tree-row" + (selected ? " is-current" : "")}
                style={{ paddingLeft: 10 + Math.min(12, node.attr.depth) * 12 }}
              >
                <button
                  className="node-tree-row-main"
                  type="button"
                  onClick={() => onSelect(node)}
                >
                  <span className="node-tree-type">{typeLabel(node)}</span>
                  <span className="node-tree-label">{labelOf(node)}</span>
                  <span className="node-tree-meta">
                    #{node.id}
                    {node.attr.clickable ? " · 可点" : ""}
                    {node.missingAttr
                      ? " · 缺失属性"
                      : node.attr.visibleToUser ? "" : " · 不可见"}
                  </span>
                </button>
                <button
                  aria-label={`查看节点 #${node.id} 属性`}
                  className="node-tree-detail-trigger"
                  type="button"
                  onClick={() => setDetailNodeId(node.id)}
                >
                  属性
                </button>
              </div>
            );
          })}
          {nodes.length === 0 && <p className="node-tree-empty">没有匹配的节点</p>}
        </div>
        {detailNode ? (
          <div className="node-tree-detail-wrap">
            <NodeDetail node={detailNode} />
            <button
              className="node-tree-detail-close"
              type="button"
              onClick={() => setDetailNodeId(null)}
            >
              关闭属性
            </button>
          </div>
        ) : null}
        <p className="node-tree-foot">
          {nodes.length > NODE_TREE_LIMIT
            ? `匹配 ${nodes.length} 个节点，仅显示前 ${NODE_TREE_LIMIT} 个；输入关键词缩小范围。`
            : `当前显示 ${shownNodes.length} / ${nodes.length} 个匹配节点；点“属性”查看完整节点字段。`}
        </p>
      </section>
    </div>
    </ModalLayer>
  );
}
