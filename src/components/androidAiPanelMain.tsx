/** Split from AndroidAiPanel.tsx — behavior preserved; public API is re-exported by ./AndroidAiPanel. */
import { useMemo } from "react";
import { Bot, Copy, ListChecks, Plus, RefreshCw } from "lucide-react";
import { type AiCandidateFeedback, type AiModelConfig, type AiRuleCandidate } from "../lib/aiModel";
import { copyTextToClipboard } from "../lib/clipboard";
import { aiCandidateSourceKey, findInlineTestItem, type InlineAiSession, type InlineRuleTestItem, type InlineRuleTestingState, type InlineTestStatus } from "../lib/inlineRuleTesting";
import { redactSecrets } from "../lib/secretRedaction";
import type { TestSubscriptionDraft } from "../lib/testSubscription";
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";
import { formatAiOperationStatus, isAiCandidateImported, type AiOperation, type AiUiMessage } from "./AndroidAiShared";
import { AndroidAiCandidateCard } from "./androidAiCandidateCard";
import { AndroidAiBatchFeedbackPanel } from "./androidAiFeedback";

/** 工作区内置 AI 规则生成与多轮测试反馈面板。 */
export function AndroidAiPanel({
  config,
  canGenerate,
  candidates,
  workspaceMode,
  generatedMode,
  importingItemIds,
  inlineTesting,
  selectedAiCandidateId,
  session,
  sessionCount,
  snapshot,
  elapsedSeconds,
  loading,
  message,
  operation,
  testSubscription,
  onGenerate,
  onNewSession,
  onOpenSessions,
  onAddCandidate,
  onEndCandidateTest,
  onMarkCandidate,
  onImportCandidate,
  onSelectAiCandidate,
  onSendFeedback,
  onRestoreSwipeCandidate,
}: {
  config: AiModelConfig;
  canGenerate: boolean;
  candidates: AiRuleCandidate[];
  workspaceMode: "single" | "flow";
  generatedMode: "single" | "flow" | null;
  importingItemIds: Set<string>;
  inlineTesting: InlineRuleTestingState;
  selectedAiCandidateId: string | null;
  session: InlineAiSession | null;
  sessionCount: number;
  snapshot: ParsedGkdSnapshot | null;
  elapsedSeconds: number;
  loading: boolean;
  message: AiUiMessage | null;
  operation: AiOperation;
  testSubscription: TestSubscriptionDraft;
  onGenerate: () => void;
  onNewSession: () => void;
  onOpenSessions: () => void;
  onAddCandidate: (candidate: AiRuleCandidate) => void;
  onEndCandidateTest: (itemId: string) => void;
  onMarkCandidate: (
    itemId: string,
    status: Exclude<InlineTestStatus, "idle" | "testing">,
  ) => void;
  onImportCandidate: (item: InlineRuleTestItem) => void;
  onSelectAiCandidate: (candidateId: string) => void;
  onSendFeedback: (feedbacks: AiCandidateFeedback[]) => void;
  onRestoreSwipeCandidate?: (candidateId: string) => void;
}) {
  const hasConfig = Boolean(
    config.baseURL.trim() && config.apiKey.trim() && config.model.trim(),
  );
  const feedbackMode = (generatedMode ?? workspaceMode) === "flow" ? "flow" : "single";
  const currentGeneration = session?.generation ?? (candidates.length > 0 ? 1 : 0);
  const sessionKey = `${session?.id ?? "no-session"}:${currentGeneration}`;
  const candidateTestStatuses = useMemo(() => {
    const map: Record<string, InlineTestStatus> = {};
    if (!session) return map;
    for (const candidate of candidates) {
      const item = findInlineTestItem(
        inlineTesting,
        "ai-candidate",
        session.mode,
        session.snapshotId,
        session.controlKey,
        aiCandidateSourceKey(session.id, candidate.id, session.generation),
      );
      if (item) {
        map[candidate.id] = item.status;
      }
    }
    return map;
  }, [candidates, inlineTesting, session]);

  const primaryButtonLabel = loading
    ? operation === "feedback"
      ? "反馈修正中"
      : "生成中"
    : !canGenerate
      ? "新 session 后生成"
      : workspaceMode === "flow"
        ? "生成流程规则"
        : "生成 AI 规则";

  return (
    <div className="android-tab-content android-ai-panel">
      <div className="android-ai-heading">
        <div className="android-section-title">
          <h2>AI 规则候选</h2>
          <span>
            当前模型：{config.model || "未配置"}
            {session
              ? ` · 当前会话：${
                  currentGeneration > 0 ? `第 ${currentGeneration} 轮` : "新会话（待生成）"
                }`
              : ""}
          </span>
        </div>
        <button
          aria-label="管理 AI sessions"
          className="android-button android-ai-session-trigger"
          disabled={loading}
          type="button"
          onClick={onOpenSessions}
        >
          <ListChecks size={15} />
          <span>会话 ({sessionCount})</span>
        </button>
      </div>

      {session && (
        <div className="android-target-summary android-ai-session-banner">
          <strong>
            {session.appName ? `${session.appName} · ` : ""}
            {session.nodeId !== undefined ? `节点 #${session.nodeId} · ` : ""}
            {currentGeneration > 0
              ? `第 ${currentGeneration} 轮候选（共 ${candidates.length} 条）`
              : "空白新会话（点击下方按钮开始生成）"}
          </strong>
          <span>
            {session.contextSummary || session.title}
            {session.feedbackHistory.length > 0
              ? ` · 已完成 ${session.feedbackHistory.length} 轮反馈迭代（本轮已自动屏蔽旧轮次候选）`
              : ""}
          </span>
          {session.feedbackHistory.length > 0 && (
            <details className="android-ai-history-details">
              <summary>
                查看前 {session.feedbackHistory.length} 轮反馈记录（已与当前第 {currentGeneration} 轮隔离）
              </summary>
              <div className="inline-test-feedback-list">
                {session.feedbackHistory.map((entry, idx) => (
                  <div
                    key={`${entry.at}-${idx}`}
                    className="inline-test-feedback-entry"
                  >
                    <small>
                      第 {entry.generation ?? idx + 1} 轮反馈 ·{" "}
                      {new Date(entry.at).toLocaleTimeString("zh-CN", {
                        hour12: false,
                      })}
                    </small>
                    <span>{entry.note}</span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      <div className="android-ai-actions">
        <button
          className="android-button"
          disabled={loading}
          type="button"
          onClick={onNewSession}
        >
          <Plus size={16} />
          新 session
        </button>
        <button
          className="android-button android-button-primary"
          disabled={!hasConfig || loading || !canGenerate}
          type="button"
          onClick={onGenerate}
        >
          {loading ? <RefreshCw className="spin" size={16} /> : <Bot size={16} />}
          {primaryButtonLabel}
        </button>
      </div>

      {loading && (
        <div className="android-ai-busy" role="status">
          <RefreshCw className="spin" size={18} />
          <span>{formatAiOperationStatus(operation, elapsedSeconds)}</span>
        </div>
      )}
      {message && (
        <div className="android-ai-message-row">
          <p className="android-ai-message">{message.text}</p>
          {message.isError && (
            <button
              aria-label="复制详细报错"
              className="android-icon-button"
              title="复制脱敏后的详细报错"
              type="button"
              onClick={() =>
                void copyTextToClipboard(
                  redactSecrets(message.text, { secrets: [config.apiKey] }),
                )
              }
            >
              <Copy size={14} />
            </button>
          )}
        </div>
      )}
      {generatedMode && generatedMode !== workspaceMode && (
        <p className="android-ai-warning">
          当前显示的是{generatedMode === "flow" ? "流程" : "单步"}模式候选，重新生成后会更新。
        </p>
      )}

      {candidates.length > 0 ? (
        <div className="android-ai-candidate-list">
          {candidates.map((candidate) => (
            <AndroidAiCandidateCard
              key={`${sessionKey}:${candidate.id}`}
              candidate={candidate}
              importingItemIds={importingItemIds}
              inlineTesting={inlineTesting}
              imported={isAiCandidateImported(testSubscription, candidate)}
              isSelected={candidate.id === selectedAiCandidateId}
              session={session}
              snapshot={snapshot}
              onAddCandidate={onAddCandidate}
              onEndTest={onEndCandidateTest}
              onImport={onImportCandidate}
              onMarkTest={onMarkCandidate}
              onSelect={onSelectAiCandidate}
              onRestoreSwipeCandidate={onRestoreSwipeCandidate}
            />
          ))}
          <AndroidAiBatchFeedbackPanel
            key={sessionKey}
            actionLabel={`发送第 ${currentGeneration || 1} 轮反馈并生成第 ${(currentGeneration || 1) + 1} 轮候选`}
            candidateTestStatuses={candidateTestStatuses}
            candidates={candidates}
            flowMode={feedbackMode === "flow"}
            generation={currentGeneration || 1}
            loading={loading}
            sessionKey={sessionKey}
            onSubmit={onSendFeedback}
          />
        </div>
      ) : (
        <p className="android-muted">
          AI 会结合整张截图与控件树自动写规则（适合多特征防误触、滑动轨迹建议）；实测无效时选一下原因还能自动帮你改下一版。
        </p>
      )}
    </div>
  );
}
