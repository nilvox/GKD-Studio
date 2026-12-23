import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import type { ComposeStep } from "../types/ruleComposer";
import { getGkdAction } from "../data/composeCapabilities";
import { composeStepHitCount } from "../lib/ruleComposer";
import { VALIDATION_LABELS } from "./copyRulePanelShared";
import { StepEditor } from "./copyRulePanelStepEditor";
import type { CopyRulePanelController } from "./useCopyRulePanelController";
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";

export function CopyRulePanelStepItem({
  controller,
  snapshot,
  step,
  index,
}: {
  controller: CopyRulePanelController;
  snapshot: ParsedGkdSnapshot;
  step: ComposeStep;
  index: number;
}) {
  const { expandedId, setExpandedId, stepResultById, steps, moveStep, removeStep, patchStep, ruleScope, setScopeValidity } = controller;
  const expanded = expandedId === step.id;
  const stepResult = stepResultById.get(step.id);
  const hit = stepResult ? composeStepHitCount(stepResult) : null;
  const status = stepResult?.validation?.status;
  const action = getGkdAction(step.action);
  const label = step.nodeLabel ?? (step.nodeId === null ? "返回步骤" : "#" + step.nodeId);
  return (
    <li data-step-id={step.id} className={"copy-rule-panel-step" + (expanded ? " expanded" : "")}>
      <div className="copy-rule-panel-step-head">
        <button type="button" className="copy-rule-panel-step-toggle" aria-expanded={expanded} onClick={() => setExpandedId(expanded ? null : step.id)}>
          <span className="copy-rule-panel-step-index">{index + 1}</span>
          <span className="copy-rule-panel-step-main">
            <span className="copy-rule-panel-step-label">{label}</span>
            <span className="copy-rule-panel-step-meta">
              <span>{steps.length > 1 ? `key ${index + 1}` : "单条动作 · 无 rule key"}</span>
              <span>{action ? action.label + "（" + action.value + "）" : step.action}</span>
              <span>{hit === null ? "命中数未知" : "命中 " + hit}</span>
              {status ? <span className={"copy-rule-panel-status status-" + status}>{VALIDATION_LABELS[status] ?? status}</span> : null}
            </span>
          </span>
        </button>
        <div className="copy-rule-panel-step-tools">
          <button type="button" className="copy-rule-panel-icon-button" aria-label={"上移第 " + (index + 1) + " 步"} disabled={index === 0} onClick={() => moveStep(index, -1)}>
            <ArrowUp size={14} aria-hidden="true" />
          </button>
          <button type="button" className="copy-rule-panel-icon-button" aria-label={"下移第 " + (index + 1) + " 步"} disabled={index === steps.length - 1} onClick={() => moveStep(index, 1)}>
            <ArrowDown size={14} aria-hidden="true" />
          </button>
          <button type="button" className="copy-rule-panel-icon-button danger" aria-label={"删除第 " + (index + 1) + " 步"} onClick={() => removeStep(step.id)}>
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      {expanded ? (
        <StepEditor
          step={step}
          index={index}
          snapshot={snapshot}
          issues={stepResult?.issues ?? []}
          onChange={(patch) => patchStep(step.id, patch)}
          scope={ruleScope}
          onScopeValidityChange={(valid) =>
            setScopeValidity((current) => current[step.id] === valid ? current : { ...current, [step.id]: valid })
          }
        />
      ) : null}
    </li>
  );
}
