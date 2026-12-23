/** Extracted view block from CopyRulePanel; behavior preserved. */
import type { CopyRulePanelController } from "./useCopyRulePanelController";
import type { CopyRulePanelProps } from "./copyRulePanelShared";
import { CopyRulePanelStepItem } from "./CopyRulePanelStepItem";

export function CopyRulePanelStepsSection({ controller, panel }: { controller: CopyRulePanelController; panel: CopyRulePanelProps }) {
  const { steps } = controller;
  const { snapshot } = panel;
  return (
    <>
          <section className="copy-rule-panel-section" aria-label="步骤列表">
            <div className="copy-rule-panel-section-head">
              <h3>
                {steps.length > 1
                  ? `动作（规则 key 1–${steps.length}）`
                  : "动作（单条规则，自动省略 rule key）"}
                <span className="copy-rule-panel-count">{steps.length}</span>
              </h3>
              <span className="copy-rule-panel-hint">
                同一规则组里的多条 rule，按顺序执行；点击展开编辑
              </span>
            </div>
            {steps.length === 0 ? (
              <p className="copy-rule-panel-empty" role="status">
                当前 0 步：至少需要 1 步才能组装规则。请从下方添加节点或返回步骤。
              </p>
            ) : (
              <ol className="copy-rule-panel-steps">
                {steps.map((step, index) => <CopyRulePanelStepItem key={step.id} controller={controller} snapshot={snapshot} step={step} index={index} />)}
              </ol>
            )}
          </section>
    </>
  );
}
