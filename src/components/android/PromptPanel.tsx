import {
  Check,
  ClipboardCopy,
  Copy,
  Plus,
  X,
} from "lucide-react";




import {
  RULE_SETTINGS_PRESETS,
  } from "../../data/ruleSettings";
import {
  type CustomScenario,
} from "../../lib/customScenario";














import {
  type AiCandidateFeedback,
  type AiRuleCandidate,
  } from "../../lib/aiModel";












import {
  type TestSubscriptionDraft,
} from "../../lib/testSubscription";
import {
  aiCandidateSourceKey,
  findInlineTestItem,
  type InlineAiSession,
  type InlineRuleTestItem,
  type InlineRuleTestingState,
  type InlineTestStatus,
} from "../../lib/inlineRuleTesting";






import type {
  NodePickResult,
  ParsedGkdSnapshot,
} from "../../types/gkdSnapshot";

import type {
  PromptScenarioInfo,
  } from "../../types/ruleDraft";




























import {
  AndroidAiBatchFeedbackPanel,
  AndroidAiCandidateCard,
  } from "../AndroidAiPanel";
import {
  isAiCandidateImported,
  } from "../AndroidAiShared";






export function AndroidPromptPanel({
  workspaceMode,
  aiPasteText,
  externalAiCandidates,
  externalAiMode,
  externalAiSession,
  importingItemIds,
  inlineTesting,
  snapshot,
  pickResult,
  copied,
  loading,
  message,
  staticFailurePrompt,
  selectedAiCandidateId,
  testSubscription,
  onAddExternalCandidate,
  onCopyRulePrompt,
  onPasteAiTextChange,
  onImportPastedAiResult,
  onCopyFlowPrompt,
  onCopyExternalFeedback,
  onEndCandidateTest,
  onMarkCandidate,
  onImportCandidate,
  onSelectAiCandidate,
  onRestoreSwipeCandidate,
  onDismissStaticFailurePrompt,
  onCopyStaticFailurePrompt,
}: {
  workspaceMode: "single" | "flow";
  aiPasteText: string;
  externalAiCandidates: AiRuleCandidate[];
  externalAiMode: "single" | "flow" | null;
  externalAiSession: InlineAiSession | null;
  importingItemIds: Set<string>;
  inlineTesting: InlineRuleTestingState;
  snapshot: ParsedGkdSnapshot | null;
  pickResult: NodePickResult | null;
  copied: "scene" | "rule" | "draft" | "flowDraft" | "flowPrompt" | null;
  loading: boolean;
  message: string | null;
  staticFailurePrompt?: string | null;
  selectedAiCandidateId: string | null;
  testSubscription: TestSubscriptionDraft;
  onAddExternalCandidate: (candidate: AiRuleCandidate) => void;
  onCopyRulePrompt: () => void;
  onPasteAiTextChange: (value: string) => void;
  onImportPastedAiResult: () => void;
  onCopyFlowPrompt: () => void;
  onCopyExternalFeedback: (feedbacks: AiCandidateFeedback[]) => void;
  onEndCandidateTest: (itemId: string) => void;
  onMarkCandidate: (
    itemId: string,
    status: Exclude<InlineTestStatus, "idle" | "testing">,
  ) => void;
  onImportCandidate: (item: InlineRuleTestItem) => void;
  onSelectAiCandidate: (candidateId: string) => void;
  onRestoreSwipeCandidate?: (candidateId: string) => void;
  onDismissStaticFailurePrompt?: () => void;
  onCopyStaticFailurePrompt?: () => void;
}) {
  const canImportPaste =
    workspaceMode === "flow" ? true : Boolean(snapshot && pickResult);
  return (
    <div className="android-tab-content">
      <div className="android-section-title">
        <h2>外部 AI Prompt</h2>
      </div>
      <div className="android-action-row">
        <button
          className="android-button android-button-primary"
          disabled={workspaceMode === "single" ? !snapshot || !pickResult : false}
          type="button"
          onClick={workspaceMode === "flow" ? onCopyFlowPrompt : onCopyRulePrompt}
        >
          {(workspaceMode === "flow" ? copied === "flowPrompt" : copied === "rule") ? (
            <Check size={16} />
          ) : (
            <ClipboardCopy size={16} />
          )}
          {(workspaceMode === "flow" ? copied === "flowPrompt" : copied === "rule")
            ? "已复制 prompt"
            : "复制求助 prompt"}
        </button>
      </div>
      {message && <p className="android-ai-message">{message}</p>}
      {staticFailurePrompt && onDismissStaticFailurePrompt && onCopyStaticFailurePrompt && (
        <div
          aria-live="assertive"
          className="android-message android-main-toast"
          role="alert"
          style={{ bottom: "80px", maxWidth: "90%" }}
        >
          <span className="android-main-toast-body">
            ⚠️ 候选规则未通过静态验证（0命中或点偏）
          </span>
          <button
            className="android-button android-button-secondary"
            style={{ padding: "4px 8px", fontSize: "12px", marginLeft: "8px" }}
            type="button"
            onClick={onCopyStaticFailurePrompt}
          >
            <Copy size={12} /> 一键复制失败诊断贴回 AI
          </button>
          <button
            aria-label="关闭诊断提示"
            className="android-main-toast-close"
            type="button"
            onClick={onDismissStaticFailurePrompt}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {externalAiCandidates.length > 0 ? (
        <div className="android-ai-candidate-list">
          {externalAiCandidates.map((candidate) => (
            <AndroidAiCandidateCard
              key={`${externalAiSession?.id ?? "ext"}:${externalAiSession?.generation ?? 0}:${candidate.id}`}
              candidate={candidate}
              imported={isAiCandidateImported(testSubscription, candidate)}
              importingItemIds={importingItemIds}
              inlineTesting={inlineTesting}
              isSelected={candidate.id === selectedAiCandidateId}
              session={externalAiSession}
              snapshot={snapshot}
              onAddCandidate={onAddExternalCandidate}
              onEndTest={onEndCandidateTest}
              onImport={onImportCandidate}
              onMarkTest={onMarkCandidate}
              onSelect={onSelectAiCandidate}
              onRestoreSwipeCandidate={onRestoreSwipeCandidate}
            />
          ))}
          <AndroidAiBatchFeedbackPanel
            key={`${externalAiSession?.id ?? "ext"}:${externalAiSession?.generation ?? 0}`}
            actionLabel="复制测试反馈 prompt"
            candidateTestStatuses={Object.fromEntries(
              externalAiCandidates.flatMap((candidate) => {
                if (!externalAiSession) return [];
                const item = findInlineTestItem(
                  inlineTesting,
                  "ai-candidate",
                  externalAiSession.mode,
                  externalAiSession.snapshotId,
                  externalAiSession.controlKey,
                  aiCandidateSourceKey(
                    externalAiSession.id,
                    candidate.id,
                    externalAiSession.generation,
                  ),
                );
                return item ? [[candidate.id, item.status] as const] : [];
              }),
            )}
            candidates={externalAiCandidates}
            flowMode={(externalAiMode ?? workspaceMode) === "flow"}
            generation={externalAiSession?.generation ?? 1}
            loading={loading}
            sessionKey={`${externalAiSession?.id ?? "ext"}:${externalAiSession?.generation ?? 0}`}
            onSubmit={onCopyExternalFeedback}
          />
        </div>
      ) : null}
      <div className="android-ai-paste-box">
        <textarea
          className="android-textarea"
          placeholder="粘贴 AI 返回的规则内容，会自动过滤出真正的 GKD 规则"
          rows={4}
          value={aiPasteText}
          onChange={(event) => onPasteAiTextChange(event.target.value)}
        />
        <button
          className="android-button"
          disabled={!aiPasteText.trim() || !canImportPaste}
          type="button"
          onClick={onImportPastedAiResult}
        >
          <Plus size={16} />
          提取 AI 规则
        </button>
      </div>
    </div>
  );
}

/** 把场景 id 解析为 prompt 用的场景信息：先查内置预设，再查自定义场景。 */
export function resolvePromptScenarioInfo(
  scenarioId: string,
  customScenarios: CustomScenario[],
): PromptScenarioInfo | undefined {
  const preset = RULE_SETTINGS_PRESETS.find((item) => item.id === scenarioId);
  if (preset) {
    return { label: preset.label, description: preset.description };
  }
  const custom = customScenarios.find((item) => item.id === scenarioId);
  if (custom) {
    return { label: custom.name, description: custom.description };
  }
  return undefined;
}
