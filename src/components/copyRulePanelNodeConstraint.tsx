/** Split from CopyRulePanel.tsx — behavior preserved; public API is re-exported by ./CopyRulePanel. */
import { GUARD_OPTION_LIMIT, NodeConstraintFieldProps, filterNodeEntries, nodeLabelText, nodeSearchText } from "./copyRulePanelShared";

export function NodeConstraintField({
  title,
  snapshot,
  entries,
  selectedIds,
  query,
  onQueryChange,
  searchLabel,
  addLabel,
  removeLabelPrefix,
  hint,
  leadingControl,
  onAdd,
  onRemove,
}: NodeConstraintFieldProps) {
  const matches = filterNodeEntries(entries, query, selectedIds);
  return (
    <div className="copy-rule-panel-field copy-rule-panel-guard">
      <span>{title}</span>
      {leadingControl}
      <input
        aria-label={searchLabel}
        className="copy-rule-panel-guard-search"
        placeholder="搜索 ID / vid / text / 类名"
        type="search"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
      />
      <select
        value=""
        onChange={(event) => {
          const id = Number(event.target.value);
          if (!Number.isInteger(id) || selectedIds.includes(id)) return;
          onAdd(id);
        }}
      >
        <option value="">{addLabel}</option>
        {matches.nodes.map((node) => (
          <option key={node.id} value={node.id} data-search={nodeSearchText(node)}>
            {"#" + node.id + " " + nodeLabelText(node)}
          </option>
        ))}
      </select>
      {matches.total > GUARD_OPTION_LIMIT ? (
        <small>
          匹配 {matches.total} 个节点，仅显示前 {GUARD_OPTION_LIMIT} 个；继续输入关键词缩小范围。
        </small>
      ) : null}
      {selectedIds.length > 0 ? (
        <div className="copy-rule-panel-guard-list">
          {selectedIds.map((nodeId) => {
            const node = snapshot.nodeById.get(nodeId);
            return (
              <span className="copy-rule-panel-guard-chip" key={nodeId}>
                {"#" + nodeId + " " + (node ? nodeLabelText(node) : "节点不存在")}
                <button
                  type="button"
                  aria-label={removeLabelPrefix + " #" + nodeId}
                  onClick={() => onRemove(nodeId)}
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      ) : null}
      <small>{hint}</small>
    </div>
  );
}
