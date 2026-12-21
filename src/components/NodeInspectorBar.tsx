import type {
  NodePickResult,
  NormalizedSnapshotNode,
  ParsedGkdSnapshot,
} from "../types/gkdSnapshot";
import { getNodeSelectionOptions } from "../lib/nodePicker";
import "./NodeInspectorBar.css";

export interface NodeInspectorBarProps {
  snapshot: ParsedGkdSnapshot;
  pickResult: NodePickResult;
  onSelectNode: (node: NormalizedSnapshotNode) => void;
  onOpenTree: () => void;
}

export function NodeInspectorBar({
  snapshot,
  pickResult,
  onSelectNode,
  onOpenTree,
}: NodeInspectorBarProps) {
  const options = getNodeSelectionOptions(snapshot, pickResult).slice(0, 12);
  return (
    <div className="node-inspector-bar" aria-label="节点审查">
      <span className="node-inspector-title">节点</span>
      <div className="node-inspector-chips">
        {options.map((option) => {
          const active = option.node.id === pickResult.pickedNode.id;
          return (
            <button
              key={option.node.id}
              aria-pressed={active}
              className={"node-inspector-chip" + (active ? " is-active" : "")}
              type="button"
              onClick={() => onSelectNode(option.node)}
            >
              <span>#{option.node.id}</span>
              <span>{option.typeLabel}</span>
              {option.clickable ? <em>可点</em> : null}
            </button>
          );
        })}
      </div>
      <button className="node-inspector-all" type="button" onClick={onOpenTree}>
        全部节点
      </button>
    </div>
  );
}
