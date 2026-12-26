import {
  Check,
  Copy,
  Plus,
  Trash2,
  } from "lucide-react";



import {
  useMemo,
  } from "react";
import {
  getRuleSettingsPresetsForMode,
} from "../../data/ruleSettings";
import {
  type CustomScenario,
} from "../../lib/customScenario";



























import {
  type TestSubscriptionDraft,
} from "../../lib/testSubscription";
import {
  findInlineTestItem,
  type InlineRuleTestItem,
  type InlineRuleTestingState,
  type InlineTestStatus,
} from "../../lib/inlineRuleTesting";




import {
  isInlineItemImported,
  } from "../../lib/androidLite/snapshot";

import type {
  ParsedGkdSnapshot,
} from "../../types/gkdSnapshot";
import type { FlowRuleStep } from "../../types/flowDraft";
import type {
  AppRuleDraft,
  } from "../../types/ruleDraft";

import {
  GKD_SWIPE_TRAJECTORY_HINT,
  } from "../SwipeTrajectoryBar";






















import { RuntimeSummary } from "../android/RuntimeSummary";





import { renderInlineCandidateActions } from "../AndroidInlineActions";
import { inlineStatusLabel } from "../../lib/inlineTestStatusLabels";





import { FlowProgress, FlowStepPreKeysEditor, flowStepDisplayTitle } from "./FlowWorkspace";
export function AndroidFlowEditor({
  steps,
  activeStep,
  activeStepId,
  customScenarios,
  flowDesc,
  flowDraft,
  flowName,
  flowPreview,
  copied,
  importingItemIds,
  inlineTesting,
  snapshot,
  testSubscription,
  onAddFlowToTestZone,
  onEndFlowTest,
  onMarkFlowTest,
  onImportFlowTest,
  onFlowNameChange,
  onFlowDescChange,
  onSelectStep,
  onUpdateStep,
  onRemoveStep,
  onCopyFlowDraft,
  onStepScenarioChange,
}: {
  steps: FlowRuleStep[];
  activeStep: FlowRuleStep | null;
  activeStepId: string | null;
  customScenarios: CustomScenario[];
  flowDesc: string;
  flowDraft: AppRuleDraft | null;
  flowName: string;
  flowPreview: string;
  copied: "scene" | "rule" | "draft" | "flowDraft" | "flowPrompt" | null;
  importingItemIds: Set<string>;
  inlineTesting: InlineRuleTestingState;
  snapshot: ParsedGkdSnapshot | null;
  testSubscription: TestSubscriptionDraft;
  onAddFlowToTestZone: () => void;
  onEndFlowTest: (itemId: string) => void;
  onMarkFlowTest: (
    itemId: string,
    status: Exclude<InlineTestStatus, "idle" | "testing">,
  ) => void;
  onImportFlowTest: (item: InlineRuleTestItem) => void;
  onFlowNameChange: (value: string) => void;
  onFlowDescChange: (value: string) => void;
  onSelectStep: (stepId: string) => void;
  onUpdateStep: (stepId: string, patch: Partial<FlowRuleStep>) => void;
  onRemoveStep: (stepId: string) => void;
  onCopyFlowDraft: () => void;
  onStepScenarioChange: (stepId: string, scenarioId: string) => void;
}) {
  const activeStepIndex = steps.findIndex((step) => step.id === activeStepId);
  const activeStepTitle =
    activeStep && activeStepIndex >= 0
      ? flowStepDisplayTitle(activeStep, activeStepIndex)
      : "未选择步骤";
  const activeStepIsSwipe = activeStep?.ruleSettings.action === "swipe";
  const stepModePresets = getRuleSettingsPresetsForMode(
    activeStepIsSwipe ? "swipe" : "click",
  );
  const stepCustomScenarios = customScenarios.filter(
    (scenario) =>
      (scenario.settings.action === "swipe") === Boolean(activeStepIsSwipe),
  );
  const flowTestItem = useMemo(() => {
    if (!flowDraft || steps.length === 0) return null;
    const snapshotId = activeStep?.snapshot.id ?? snapshot?.id;
    const controlKey = `flow:${steps.map((step) => step.snapshot.id).join(",")}`;
    const sourceKey = flowDraft.groups
      .flatMap((group) => group.rules.flatMap((rule) => rule.matches))
      .join("\n");
    return findInlineTestItem(
      inlineTesting,
      "offline-selector",
      "flow",
      snapshotId,
      controlKey,
      sourceKey,
    );
  }, [activeStep?.snapshot.id, flowDraft, inlineTesting, snapshot?.id, steps]);
  const flowImported = isInlineItemImported(testSubscription, flowTestItem);
  const flowHasSwipe = steps.some(
    (step) => step.ruleSettings.action === "swipe",
  );

  return (
    <div className="android-flow-card">
      <div className="android-section-title">
        <h2>流程步骤</h2>
        <span>先选步骤，再在对应快照画布里选控件；每步会保存自己的候选 selector。</span>
      </div>
      <div className="android-flow-form">
        <input
          className="android-input"
          placeholder="规则组名称"
          value={flowName}
          onChange={(event) => onFlowNameChange(event.target.value)}
        />
        <input
          className="android-input"
          placeholder="整体说明，例如：点进去再返回"
          value={flowDesc}
          onChange={(event) => onFlowDescChange(event.target.value)}
        />
      </div>
      <FlowProgress steps={steps} />
      <div className="android-flow-step-list">
        {steps.map((step, index) => (
          <button
            key={step.id}
            className={[
              "android-flow-step",
              step.id === activeStepId ? "android-flow-step-active" : "",
              !step.selectedCandidate
                ? "android-flow-step-missing"
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
            type="button"
            onClick={() => onSelectStep(step.id)}
          >
            <span>
              <strong>{index + 1}</strong>
              {flowStepDisplayTitle(step, index)}
              <em>
                {step.selectedCandidate
                  ? `score ${step.selectedCandidate.risk.finalScore}`
                  : "待选"}
              </em>
            </span>
            <small>{step.snapshot.activityId}</small>
            <code>
              {step.selectedCandidate?.rule.matches.join(" && ") ??
                "未选择 selector"}
            </code>
          </button>
        ))}
      </div>
      {activeStep && (
        <div className="android-flow-editor">
          <div className="android-flow-editor-title">
            <span className="status-badge neutral">
              正在编辑：{activeStepTitle}
            </span>
            <button
              className="android-button"
              type="button"
              onClick={() => onRemoveStep(activeStep.id)}
            >
              <Trash2 size={15} />
              删除
            </button>
          </div>
          <input
            className="android-input"
            placeholder="步骤名称，例如：点击红包"
            value={activeStep.title}
            onChange={(event) =>
              onUpdateStep(activeStep.id, { title: event.target.value })
            }
          />
          <textarea
            className="android-textarea"
            placeholder="步骤说明：这一步要做什么、是否需要等待"
            rows={3}
            value={activeStep.note}
            onChange={(event) =>
              onUpdateStep(activeStep.id, { note: event.target.value })
            }
          />
          <select
            aria-label="步骤运行场景"
            className="android-select"
            value={activeStep.scenarioId}
            onChange={(event) =>
              onStepScenarioChange(activeStep.id, event.target.value)
            }
          >
            {!stepModePresets.some((item) => item.id === activeStep.scenarioId) &&
              !stepCustomScenarios.some((item) => item.id === activeStep.scenarioId) && (
                <option value={activeStep.scenarioId} disabled>原场景已删除（保留当前参数）</option>
              )}
            {stepModePresets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
            {stepCustomScenarios.length > 0 && (
              <optgroup label="自定义场景">
                {stepCustomScenarios.map((scenario) => (
                  <option key={scenario.id} value={scenario.id}>
                    {scenario.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <RuntimeSummary settings={activeStep.ruleSettings} />
          {activeStepIndex > 0 && (
            <FlowStepPreKeysEditor
              steps={steps}
              activeStep={activeStep}
              activeStepIndex={activeStepIndex}
              onUpdateStep={onUpdateStep}
            />
          )}
        </div>
      )}
      {flowHasSwipe && (
        <p className="gkd-swipe-hint">{GKD_SWIPE_TRAJECTORY_HINT}</p>
      )}
      <div className="android-action-row">
        <span className={`inline-test-status status-${flowTestItem?.status ?? "idle"}`}>
          {inlineStatusLabel(flowTestItem?.status ?? "idle")}
        </span>
        {flowPreview ? (
          renderInlineCandidateActions({
            item: flowTestItem,
            imported: flowImported,
            importing: Boolean(flowTestItem && importingItemIds.has(flowTestItem.id)),
            feedbackActions: true,
            targetLabel: "测试整个流程",
            onStart: onAddFlowToTestZone,
            onEnd: onEndFlowTest,
            onMark: onMarkFlowTest,
            onImport: onImportFlowTest,
          })
        ) : (
          <button
            className="android-button android-button-primary"
            disabled
            type="button"
          >
            <Plus size={16} />
            测试整个流程
          </button>
        )}
        <button
          className="android-button"
          disabled={!flowPreview}
          type="button"
          onClick={onCopyFlowDraft}
        >
          {copied === "flowDraft" ? <Check size={16} /> : <Copy size={16} />}
          {copied === "flowDraft" ? "已复制规则" : "复制流程规则"}
        </button>
      </div>
      {flowPreview ? (
        <pre className="android-code-preview">
          <code>{flowPreview}</code>
        </pre>
      ) : (
        <p className="android-muted">尚未选择步骤规则</p>
      )}
    </div>
  );
}
