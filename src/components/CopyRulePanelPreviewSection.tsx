/** Extracted view block from CopyRulePanel; behavior preserved. */
import { composeStepHitCount, type RuleOutputDepth } from "../lib/ruleComposer";
import { VALIDATION_LABELS } from "./copyRulePanelShared";
import type { CopyRulePanelController } from "./useCopyRulePanelController";

export function CopyRulePanelPreviewSection({ controller }: { controller: CopyRulePanelController }) {
  const { steps, ruleScope, outputDepth, setOutputDepth, showJson, setShowJson, outputText, stepResultById, previewIssues } = controller;
  return (
    <>
          <section className="copy-rule-panel-section" aria-label="预览">
            <div className="copy-rule-panel-section-head">
              <h3>预览</h3>
              <div className="copy-rule-panel-preview-actions">
                <label className="copy-rule-panel-output-depth">
                  <span>输出层级</span>
                  <select
                    aria-label="复制输出的规则层级"
                    value={outputDepth}
                    onChange={(event) => setOutputDepth(event.target.value as RuleOutputDepth)}
                  >
                    <option value="app">
                      {ruleScope === "global" ? "完整全局规则组" : "应用规则（含包名）"}
                    </option>
                    {ruleScope === "app" ? <option value="group">规则组</option> : null}
                    <option value="rule">单条规则（首条）</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="copy-rule-panel-button"
                  onClick={() => setShowJson((value) => !value)}
                >
                  {showJson ? "收起 JSON5" : "展开 JSON5"}
                </button>
              </div>
            </div>
            <ul className="copy-rule-panel-preview-steps">
              {steps.map((step, index) => {
                const stepResult = stepResultById.get(step.id);
                const hit = stepResult ? composeStepHitCount(stepResult) : null;
                const status = stepResult?.validation?.status;
                return (
                  <li key={step.id} className="copy-rule-panel-preview-step">
                    <span className="copy-rule-panel-preview-index">{index + 1}</span>
                    <span className="copy-rule-panel-preview-label">
                      {step.nodeLabel ?? (step.nodeId === null ? "返回步骤" : "#" + step.nodeId)}
                    </span>
                    <span>命中 {hit === null ? "—" : hit}</span>
                    <span
                      className={"copy-rule-panel-status status-" + (status ?? "unknown")}
                    >
                      {status ? VALIDATION_LABELS[status] ?? status : "未验证"}
                    </span>
                    {stepResult && !stepResult.rule ? (
                      <span className="copy-rule-panel-status status-invalid">无规则</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <div className="copy-rule-panel-issues" role="status">
              <div className="copy-rule-panel-issues-head">
                <span>问题与提示</span>
                <span>{previewIssues.length}</span>
              </div>
              {previewIssues.length === 0 ? (
                <p>未发现字段或选择器问题。</p>
              ) : (
                <ul>
                  {previewIssues.map((issue, index) => (
                    <li key={index}>{issue}</li>
                  ))}
                </ul>
              )}
            </div>
            {showJson ? (
              outputText ? (
                <pre className="copy-rule-panel-json">{outputText}</pre>
              ) : (
                <p className="copy-rule-panel-empty">规则尚未通过校验，没有可复制的 JSON5。</p>
              )
            ) : null}
          </section>
    </>
  );
}
