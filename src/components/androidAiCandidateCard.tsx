/** Split from AndroidAiPanel.tsx — behavior preserved; public API is re-exported by ./AndroidAiPanel. */
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { verifyAiCandidates } from "../lib/aiCandidateVerification";
import { candidateHasSwipeRule, collectCandidateSwipeSummaries, type AiRuleCandidate } from "../lib/aiModel";
import { copyTextToClipboard } from "../lib/clipboard";
import { aiCandidateSourceKey, findInlineTestItem, type InlineAiSession, type InlineRuleTestItem, type InlineRuleTestingState, type InlineTestStatus } from "../lib/inlineRuleTesting";
import { stringifyRuleDraft } from "../lib/ruleDraft";
import { validateAiCandidateAgainstSnapshot } from "../lib/selectorMatcher";
import { collectAppDraftSwipeHardErrors, formatSwipeSummary } from "../lib/swipeGuardrails";
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";
import { collectAiCandidateSelectors, isAiCandidateSwipeTweaked } from "./AndroidAiShared";
import { renderInlineCandidateActions } from "./AndroidInlineActions";
import { inlineStatusLabel } from "../lib/inlineTestStatusLabels";
import { formatAiVerificationSummary } from "./androidAiFeedback";

export function AndroidAiCandidateCard({
  candidate,
  imported,
  importingItemIds,
  inlineTesting,
  isSelected,
  session,
  snapshot,
  onAddCandidate,
  onEndTest,
  onMarkTest,
  onImport,
  onSelect,
  onRestoreSwipeCandidate,
}: {
  candidate: AiRuleCandidate;
  imported: boolean;
  importingItemIds?: Set<string>;
  inlineTesting: InlineRuleTestingState;
  isSelected: boolean;
  session: InlineAiSession | null;
  snapshot: ParsedGkdSnapshot | null;
  onAddCandidate: (candidate: AiRuleCandidate) => void;
  onEndTest: (itemId: string) => void;
  onMarkTest: (
    itemId: string,
    status: Exclude<InlineTestStatus, "idle" | "testing">,
  ) => void;
  onImport: (item: InlineRuleTestItem) => void;
  onSelect: (candidateId: string) => void;
  onRestoreSwipeCandidate?: (candidateId: string) => void;
}) {
  const selectors = collectAiCandidateSelectors(candidate);
  const [copiedJson5, setCopiedJson5] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const swipeSummaries = useMemo(
    () => collectCandidateSwipeSummaries(candidate),
    [candidate],
  );
  const swipeArg = swipeSummaries[0]?.swipeArg ?? null;
  const isSwipeCandidate =
    candidateHasSwipeRule(candidate) || swipeSummaries.length > 0;
  const swipeTweaked = isAiCandidateSwipeTweaked(candidate);
  const testItem = session
    ? findInlineTestItem(
        inlineTesting,
        "ai-candidate",
        session.mode,
        session.snapshotId,
        session.controlKey,
        aiCandidateSourceKey(session.id, candidate.id, session.generation),
      )
    : null;
  const isImported = imported || Boolean(testItem?.importedAt);

  const candidateValidation = useMemo(() => {
    if (!snapshot) return null;
    return validateAiCandidateAgainstSnapshot(candidate, snapshot);
  }, [candidate, snapshot]);
  const pickedNode = useMemo(() => {
    if (!snapshot || session?.nodeId === undefined || session.nodeId === null) {
      return null;
    }
    const nodeId =
      typeof session.nodeId === "number"
        ? session.nodeId
        : Number(session.nodeId);
    return Number.isFinite(nodeId) ? snapshot.nodeById.get(nodeId) ?? null : null;
  }, [session?.nodeId, snapshot]);
  const candidateVerification = useMemo(() => {
    if (!snapshot) return null;
    return verifyAiCandidates(snapshot, [candidate], pickedNode)[0] ?? null;
  }, [candidate, pickedNode, snapshot]);
  const verificationPassed =
    candidateVerification?.status === "pass" &&
    candidateVerification.allRulesPass;

  const [copyBlockedError, setCopyBlockedError] = useState<string | null>(null);
  const swipeHardErrors = useMemo(
    () => collectAppDraftSwipeHardErrors(candidate.app, snapshot, pickedNode),
    [candidate.app, pickedNode, snapshot],
  );

  useEffect(() => {
    if (swipeHardErrors.length === 0 && copyBlockedError) {
      setCopyBlockedError(null);
    }
  }, [copyBlockedError, swipeHardErrors.length]);

  useEffect(() => () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  async function copyCandidateJson5(
    event: MouseEvent<HTMLButtonElement>,
  ): Promise<void> {
    event.stopPropagation();
    if (swipeHardErrors.length > 0) {
      setCopyBlockedError(`无法复制 JSON5：${swipeHardErrors[0]}`);
      return;
    }
    setCopyBlockedError(null);
    await copyTextToClipboard(stringifyRuleDraft(candidate.app));
    setCopiedJson5(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedJson5(false);
    }, 1300);
  }

  const unparsed = candidateValidation?.unparsedMatches ?? [];

  return (
    <article
      className={`android-ai-candidate-card${isSelected ? " selected" : ""}`}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(candidate.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onSelect(candidate.id);
      }}
    >
      <div className="android-ai-candidate-head">
        <div>
          <strong>
            {candidate.title}
            {session && session.generation > 1
              ? `（第 ${session.generation} 轮）`
              : ""}
          </strong>
          <span>{candidate.summary || "AI 未提供验证说明"}</span>
        </div>
        {isImported && <em>已导入</em>}
      </div>
      {candidate.risk && <p className="android-ai-risk">{candidate.risk}</p>}
      {isSwipeCandidate && (
        <p className="android-ai-swipe-summary">
          滑动（
          {swipeArg
            ? formatSwipeSummary(swipeArg, snapshot, pickedNode)
            : "缺少轨迹"}
          ）
        </p>
      )}
      {swipeTweaked && (
        <div className="android-ai-tweak-row">
          <span className="swipe-chip swipe-chip-accent">已微调轨迹</span>
          {onRestoreSwipeCandidate && (
            <button
              className="swipe-chip-btn swipe-restore-btn"
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onRestoreSwipeCandidate(candidate.id);
              }}
              onKeyDown={(event) => event.stopPropagation()}
            >
              恢复原轨迹
            </button>
          )}
        </div>
      )}
      {unparsed.length > 0 ? (
        <p className="android-ai-warning">
          ⚠️ {unparsed.length} 条 selector 本工具无法预览，需人工验证：
          {unparsed.slice(0, 2).map((match) => (
            <code key={match}>{match}</code>
          ))}
          {unparsed.length > 2 ? " …" : null}
        </p>
      ) : null}
      {candidateVerification && unparsed.length === 0 ? (
        <p
          className={
            verificationPassed ? "android-ai-message" : "android-ai-warning"
          }
        >
          {verificationPassed
            ? `本地验证：${formatAiVerificationSummary(candidateVerification)}`
            : candidateVerification.status === "pass"
              ? `本地验证部分通过：${formatAiVerificationSummary(candidateVerification)}`
              : `本地验证未通过：${formatAiVerificationSummary(candidateVerification)}`}
        </p>
      ) : null}
      <div className="android-ai-selector-list">
        {selectors.slice(0, 4).map((selector, index) => (
          <code key={`${candidate.id}-${index}`}>{selector}</code>
        ))}
      </div>
      {copyBlockedError && (
        <p className="android-ai-warning" role="alert">
          {copyBlockedError}
        </p>
      )}
      <div className="android-action-row">
        <span className={`inline-test-status status-${testItem?.status ?? "idle"}`}>
          {inlineStatusLabel(testItem?.status ?? "idle")}
        </span>
        <button
          className="android-candidate-detail"
          type="button"
          onClick={(event) => void copyCandidateJson5(event)}
        >
          {copiedJson5 ? "已复制 JSON5" : "复制 JSON5"}
        </button>
        {renderInlineCandidateActions({
          item: testItem,
          imported: isImported,
          importing: Boolean(testItem && importingItemIds?.has(testItem.id)),
          feedbackActions: true,
          targetLabel: "测试",
          onStart: () => onAddCandidate(candidate),
          onEnd: onEndTest,
          onMark: onMarkTest,
          onImport,
        })}
      </div>
    </article>
  );
}
