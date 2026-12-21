import { useMemo, useState } from "react";
import type {
  NormalizedSnapshotNode,
  ParsedGkdSnapshot,
} from "../types/gkdSnapshot";

import { X } from "lucide-react";
import { ModalLayer } from "./ModalLayer";
import { useSheetResize } from "../lib/useSheetResize";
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
  const text = node.attr.text || node.attr.desc;
  if (text) return text.length > 40 ? text.slice(0, 40) + "…" : text;
  return node.attr.vid || node.attr.id?.split("/").pop() || "(无文字)";
}

export function NodeTreePicker({
  snapshot,
  currentNodeId,
  onSelect,
  onClose,
}: NodeTreePickerProps) {
  const [query, setQuery] = useState("");
  const { panelRef, panelStyle, handleProps } = useSheetResize(true);
  const nodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.nodes
      .filter((node) => {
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
  }, [snapshot, query]);
  const shownNodes = nodes.slice(0, NODE_TREE_LIMIT);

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
            <p>浏览器调试里能选的 View/Image，这里也能选</p>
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
        <div className="node-tree-list">
          {shownNodes.map((node) => {
            const selected = node.id === currentNodeId;
            return (
              <button
                key={node.id}
                className={"node-tree-row" + (selected ? " is-current" : "")}
                style={{ paddingLeft: 10 + Math.min(12, node.attr.depth) * 12 }}
                type="button"
                onClick={() => onSelect(node)}
              >
                <span className="node-tree-type">
                  {node.attr.name.split(".").pop() || node.attr.name}
                </span>
                <span className="node-tree-label">{labelOf(node)}</span>
                <span className="node-tree-meta">
                  #{node.id}
                  {node.attr.clickable ? " · 可点" : ""}
                  {node.attr.visibleToUser ? "" : " · 不可见"}
                </span>
              </button>
            );
          })}
          {nodes.length === 0 && <p className="node-tree-empty">没有匹配的节点</p>}
        </div>
        <p className="node-tree-foot">
          {nodes.length > NODE_TREE_LIMIT
            ? `匹配 ${nodes.length} 个节点，仅显示前 ${NODE_TREE_LIMIT} 个；输入关键词缩小范围。`
            : "选中后会按这个节点重新生成候选"}
        </p>
      </section>
    </div>
    </ModalLayer>
  );
}
