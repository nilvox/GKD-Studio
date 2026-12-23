/** Extracted view block from CopyRulePanel; behavior preserved. */
import { Plus, Search, X } from "lucide-react";
import { buildComposeMatches } from "../lib/selectorForm";
import { nodeLabelText } from "./copyRulePanelShared";
import type { CopyRulePanelController } from "./useCopyRulePanelController";
import type { CopyRulePanelProps } from "./copyRulePanelShared";

export function CopyRulePanelTriggerPicker({ controller, panel }: { controller: CopyRulePanelController; panel: CopyRulePanelProps }) {
  const { steps, triggerPickerOpen, setTriggerPickerOpen, triggerQuery, setTriggerQuery, triggerNodeId, setTriggerNodeId, triggerActivityText, setTriggerActivityText, triggerSelectorText, setTriggerSelectorText, triggerCandidates, addTriggerFromPicker } = controller;
  const { snapshot } = panel;
  return (
    <>
        {triggerPickerOpen ? (
          <div
            className="copy-rule-panel-trigger-backdrop"
            role="presentation"
            onClick={() => setTriggerPickerOpen(false)}
          >
            <div
              className="copy-rule-panel-trigger"
              role="dialog"
              aria-modal="true"
              aria-label="添加触发"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="copy-rule-panel-trigger-head">
                <div>
                  <h3>添加触发</h3>
                  <p>只列出当前快照里可点击的节点；点选后会在步骤列表最下面追加。</p>
                </div>
                <button
                  type="button"
                  className="copy-rule-panel-close"
                  aria-label="关闭添加触发"
                  onClick={() => setTriggerPickerOpen(false)}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <label className="copy-rule-panel-field">
                <span>活动界面 ID activityIds（可编辑）</span>
                <input
                  value={triggerActivityText}
                  placeholder={snapshot.activityId || "例如：.ui.LauncherUI"}
                  onChange={(event) => setTriggerActivityText(event.target.value)}
                />
                <small>默认填当前界面；可改成其它界面，多个用逗号/换行分隔。</small>
              </label>

              <label className="copy-rule-panel-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={triggerQuery}
                  placeholder="搜索 text / desc / vid / id / 类名"
                  aria-label="搜索可点击节点"
                  onChange={(event) => setTriggerQuery(event.target.value)}
                />
              </label>

              {triggerNodeId !== null ? (
                <label className="copy-rule-panel-field">
                  <span>当前选择器（可编辑）</span>
                  <textarea
                    rows={2}
                    value={triggerSelectorText}
                    placeholder="选定节点后自动填入，可直接修改"
                    onChange={(event) => setTriggerSelectorText(event.target.value)}
                  />
                  <small>这里改的选择器会作为该步骤的 matches；留空则按节点自动生成。</small>
                </label>
              ) : null}

              <div className="copy-rule-panel-trigger-list">
                {triggerCandidates.length === 0 ? (
                  <p className="copy-rule-panel-empty">没有匹配的可点击节点。</p>
                ) : (
                  triggerCandidates.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      className={
                        "copy-rule-panel-trigger-node" +
                        (triggerNodeId === node.id ? " selected" : "")
                      }
                      onClick={() => {
                        setTriggerNodeId(node.id);
                        const preview = buildComposeMatches({
                          snapshot,
                          node,
                          form: "full",
                          contextMode: "target",
                        });
                        setTriggerSelectorText(preview.matches.join("\n"));
                      }}
                    >
                      <span>{nodeLabelText(node)}</span>
                      <small>
                        {"#" + node.id}
                        {node.attr.vid ? " · vid: " + node.attr.vid : ""}
                        {node.attr.id ? " · id: " + node.attr.id : ""}
                      </small>
                    </button>
                  ))
                )}
              </div>



              <div className="copy-rule-panel-trigger-actions">
                <button
                  type="button"
                  className="copy-rule-panel-button"
                  onClick={() => setTriggerPickerOpen(false)}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="copy-rule-panel-button primary"
                  disabled={triggerNodeId === null}
                  onClick={addTriggerFromPicker}
                >
                  <Plus size={14} aria-hidden="true" />
                  添加到第 {steps.length + 1} 步
                </button>
              </div>
            </div>
          </div>
        ) : null}
    </>
  );
}
