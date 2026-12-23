/** Extracted view block from CopyRulePanel; behavior preserved. */
import { Plus, Search } from "lucide-react";
import { NODE_LIST_LIMIT, nodeLabelText } from "./copyRulePanelShared";
import type { CopyRulePanelController } from "./useCopyRulePanelController";
import type { CopyRulePanelProps } from "./copyRulePanelShared";

export function CopyRulePanelAddNodeSection({ controller, panel }: { controller: CopyRulePanelController; panel: CopyRulePanelProps }) {
  const { steps, pickerMode, setPickerMode, query, setQuery, addStatus, pickStatus, filteredNodes, shownNodes, selectedNodeIds, openTriggerPicker, addNodeStep, addBackStep, handleCanvasClick, widthBase, heightBase } = controller;
  const { snapshot } = panel;
  return (
    <>
          <section className="copy-rule-panel-section" aria-label="添加节点">
            <div className="copy-rule-panel-section-head">
              <h3>多触发（按顺序添加）</h3>
              <button
                type="button"
                className="copy-rule-panel-button primary"
                onClick={openTriggerPicker}
              >
                <Plus size={14} aria-hidden="true" />
                添加触发
              </button>
            </div>
            <p className="copy-rule-panel-hint">
              点「添加触发」搜索并选择可点击节点，新触发会按顺序追加到列表**最下面**；
              每条规则的 activityId 默认当前界面，可单独改。
            </p>
            <button
              type="button"
              className="copy-rule-panel-link"
              onClick={addBackStep}
            >
              高级：添加返回步骤（自动使用根节点 [parent=null]）
            </button>
            <div className="copy-rule-panel-tabs" role="tablist" aria-label="选择节点的方式">
              <button
                type="button"
                role="tab"
                aria-selected={pickerMode === "list"}
                className={"copy-rule-panel-tab" + (pickerMode === "list" ? " active" : "")}
                onClick={() => setPickerMode("list")}
              >
                节点列表
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pickerMode === "canvas"}
                className={"copy-rule-panel-tab" + (pickerMode === "canvas" ? " active" : "")}
                onClick={() => setPickerMode("canvas")}
              >
                点选截图
              </button>
            </div>

            {pickerMode === "list" ? (
              <>
                <label className="copy-rule-panel-search">
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    placeholder="搜索 text / desc / vid / id / 类名"
                    aria-label="搜索可见节点"
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </label>
                <div className="copy-rule-panel-node-list">
                  {shownNodes.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      className="copy-rule-panel-node"
                      onClick={() => addNodeStep(node)}
                    >
                      <span className="copy-rule-panel-node-main">
                        <span className="copy-rule-panel-node-title">{nodeLabelText(node)}</span>
                        <span className="copy-rule-panel-node-attrs">
                          {node.attr.text && node.attr.desc ? (
                            <span>desc: {node.attr.desc}</span>
                          ) : null}
                          {node.attr.vid ? <span>vid: {node.attr.vid}</span> : null}
                          {node.attr.id ? <span>id: {node.attr.id}</span> : null}
                          <span>{"#" + node.id}</span>
                        </span>
                      </span>
                      <span className="copy-rule-panel-node-badges">
                        <span className="copy-rule-panel-node-add">
                          <Plus size={12} aria-hidden="true" />
                          加触发
                        </span>
                        {node.attr.clickable ? (
                          <span className="copy-rule-panel-badge clickable">可点击</span>
                        ) : null}
                        {node.attr.longClickable ? (
                          <span className="copy-rule-panel-badge">可长按</span>
                        ) : null}
                        {selectedNodeIds.has(node.id) ? (
                          <span className="copy-rule-panel-badge selected">已选</span>
                        ) : null}
                      </span>
                    </button>
                  ))}
                  {shownNodes.length === 0 ? (
                    <p className="copy-rule-panel-empty">没有匹配的可见节点。</p>
                  ) : null}
                </div>
                <p className="copy-rule-panel-hint">
                  可见节点 {filteredNodes.length} 个
                  {filteredNodes.length > NODE_LIST_LIMIT
                    ? "，仅列出前 " + NODE_LIST_LIMIT + " 个，输入关键词可缩小范围"
                    : ""}
                </p>
              </>
            ) : (
              <>
                {snapshot.screenshotUrl ? (
                  <div className="copy-rule-panel-canvas-scroll">
                    <div
                      className="copy-rule-panel-canvas"
                      role="presentation"
                      onClick={handleCanvasClick}
                    >
                      <img
                        className="copy-rule-panel-canvas-img"
                        src={snapshot.screenshotUrl}
                        alt={(snapshot.appInfo?.name ?? snapshot.appId) + " 快照截图"}
                        draggable={false}
                      />
                      {steps.map((step, index) => {
                        if (step.nodeId === null) return null;
                        const node = snapshot.nodeById.get(step.nodeId);
                        if (!node) return null;
                        const left = Math.min(node.attr.left, node.attr.right);
                        const right = Math.max(node.attr.left, node.attr.right);
                        const top = Math.min(node.attr.top, node.attr.bottom);
                        const bottom = Math.max(node.attr.top, node.attr.bottom);
                        return (
                          <div
                            key={"box-" + step.id}
                            className="copy-rule-panel-canvas-box"
                            style={{
                              left: (left / widthBase) * 100 + "%",
                              top: (top / heightBase) * 100 + "%",
                              width: (Math.max(0, right - left) / widthBase) * 100 + "%",
                              height: (Math.max(0, bottom - top) / heightBase) * 100 + "%",
                            }}
                          >
                            <span>{index + 1}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="copy-rule-panel-empty">当前快照没有截图，请改用节点列表添加。</p>
                )}
                <p className="copy-rule-panel-hint">
                  点击截图任意位置 → 按快照坐标 {snapshot.screenWidth}×{snapshot.screenHeight}{" "}
                  命中节点后加入步骤。
                </p>
                {pickStatus ? (
                  <p className="copy-rule-panel-hint" role="status">
                    {pickStatus}
                  </p>
                ) : null}
              </>
            )}
            <p className="copy-rule-panel-status-line" role="status">
              {addStatus}
            </p>
          </section>
    </>
  );
}
