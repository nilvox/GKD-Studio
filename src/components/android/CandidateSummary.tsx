import { ARCHIVED_RELEASE_UI } from "../../lib/androidLite/uiConstants";




import {
  useState,
  type MouseEvent,
} from "react";



import { getCandidateGuidance } from "../../lib/candidateGuidance";
import { describeRulePreview } from "../../lib/authoringPreview";

import { ruleContentKey } from "../../lib/candidateIdentity";
import { copyTextToClipboard } from "../../lib/clipboard";




















import {
  createAppRuleDraft,
  selectFallbackCandidates,
  stringifyRuleDraft,
} from "../../lib/ruleDraft";
import {
  wasSelectorImported,
  type TestSubscriptionDraft,
} from "../../lib/testSubscription";
import {
  findInlineTestItem,
  type InlineRuleTestItem,
  type InlineRuleTestingState,
  type InlineTestStatus,
} from "../../lib/inlineRuleTesting";




import {
  selectorDisplayIndex,
  } from "../../lib/androidLite/snapshot";

import type {
  ParsedGkdSnapshot,
} from "../../types/gkdSnapshot";

import type {
  AppRuleDraft,
  SelectorCandidate,
  } from "../../types/ruleDraft";

import {
  GKD_SWIPE_TRAJECTORY_HINT,
  } from "../SwipeTrajectoryBar";




























import { renderInlineCandidateActions } from "../AndroidInlineActions";
import { inlineStatusLabel } from "../../lib/inlineTestStatusLabels";





import { formatCandidateAction, formatScoreNote, humanStrategyDesc, humanStrategyTitle, riskLabel, sameRegionLabel } from "../../lib/androidLite/candidateText";
export function CandidateSummary({
  candidates,
  selectedId,
  testSubscription,
  importingItemIds,
  inlineTesting,
  mode,
  snapshot,
  snapshotId,
  controlKey,
  onSelect,
  onStartTest,
  onBeforeCopyDraft,
  onEndTest,
  onMarkTest,
  onImport,
  onEdit,
}: {
  candidates: SelectorCandidate[];
  selectedId: string | null;
  testSubscription: TestSubscriptionDraft;
  importingItemIds: Set<string>;
  inlineTesting: InlineRuleTestingState;
  mode: "single" | "flow";
  snapshot: ParsedGkdSnapshot | null;
  snapshotId?: number | string;
  controlKey: string;
  onSelect: (candidate: SelectorCandidate) => void;
  onStartTest: (candidate: SelectorCandidate) => void;
  onBeforeCopyDraft?: (app: AppRuleDraft) => boolean;
  onEndTest: (itemId: string) => void;
  onMarkTest: (
    itemId: string,
    status: Exclude<InlineTestStatus, "idle" | "testing">,
  ) => void;
  onImport: (item: InlineRuleTestItem) => void;
  onEdit: (candidate: SelectorCandidate) => void;
}) {
  const [detailCandidateId, setDetailCandidateId] = useState<string | null>(null);
  const [copiedCandidateId, setCopiedCandidateId] = useState<string | null>(null);

  if (candidates.length === 0) {
    return null;
  }

  const hasSwipeCandidate = candidates.some(
    (candidate) =>
      candidate.rule.action === "swipe" ||
      candidate.actionPlan.action === "swipe" ||
      Boolean(candidate.rule.swipeArg ?? candidate.actionPlan.swipeArg),
  );

  return (
    <div className="android-candidate-list">
      {hasSwipeCandidate && (
        <p className="gkd-swipe-hint">{GKD_SWIPE_TRAJECTORY_HINT}</p>
      )}
      {candidates.slice(0, 6).map((candidate, index) => {
        const guidance = getCandidateGuidance(candidate, index);
        const displayIndex = selectorDisplayIndex(candidates, candidate);
        const imported = wasSelectorImported(
          testSubscription,
          candidate.rule.matches,
          {
            action: candidate.rule.action,
            swipeArg: candidate.rule.swipeArg,
            position: candidate.rule.position,
          },
        );
        const candidateApp = snapshot ? createAppRuleDraft(snapshot, candidate,
          selectFallbackCandidates(candidate, candidates)) : null;
        const testItem = findInlineTestItem(
          inlineTesting,
          "offline-selector",
          mode,
          snapshotId,
          controlKey,
          candidateApp ? ruleContentKey(candidateApp) : candidate.rule.matches.join("\n"),
        );

        const showDetails = detailCandidateId === candidate.id;
        const candidateJson5 = snapshot
          ? stringifyRuleDraft(
              createAppRuleDraft(
                snapshot,
                candidate,
                selectFallbackCandidates(candidate, candidates),
              ),
            )
          : "";

        async function copyCandidateJson5(event: MouseEvent<HTMLButtonElement>): Promise<void> {
          event.stopPropagation();
          if (!candidateJson5 || !candidateApp) return;
          if (onBeforeCopyDraft && !onBeforeCopyDraft(candidateApp)) return;
          await copyTextToClipboard(candidateJson5);
          setCopiedCandidateId(candidate.id);
          window.setTimeout(() => {
            setCopiedCandidateId((current) =>
              current === candidate.id ? null : current,
            );
          }, 1300);
        }

        return (
          <div
            key={candidate.id}
            className={`android-candidate-item ${
              candidate.id === selectedId ? "android-candidate-active" : ""
            }`}
            role="button"
            tabIndex={0}
            onClick={() => onSelect(candidate)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              onSelect(candidate);
            }}
          >
            <div className="android-candidate-compact">
              <span className="android-candidate-strategy">
                {humanStrategyTitle(candidate.strategyName)}
              </span>
              <span>{snapshot
                ? describeRulePreview(createAppRuleDraft(snapshot, candidate,
                    selectFallbackCandidates(candidate, candidates)), snapshot,
                    candidate.validation).summaries.join(" / ")
                : candidate.title}</span>
              <div className="android-candidate-actions">
                {ARCHIVED_RELEASE_UI.locatorEditor && (
                  <button className="android-candidate-detail" type="button"
                    onClick={(event) => { event.stopPropagation(); onEdit(candidate); }}>
                    修改定位
                  </button>
                )}
                <button
                  className="android-candidate-detail"
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setDetailCandidateId((current) =>
                      current === candidate.id ? null : candidate.id,
                    );
                  }}
                >
                  {showDetails ? "收起详情" : "查看详情"}
                </button>
                {renderInlineCandidateActions({
                  item: testItem,
                  imported: imported || Boolean(testItem?.importedAt),
                  importing: Boolean(testItem && importingItemIds.has(testItem.id)),
                  feedbackActions: true,
                  targetLabel: "测试",
                  onStart: () => onStartTest(candidate),
                  onEnd: onEndTest,
                  onImport,
                  onMark: onMarkTest,
                })}
              </div>
            </div>
            {showDetails && (
              <div className="android-candidate-details">
                <span className={`candidate-guidance ${guidance.tone}`}>
                  <strong>{guidance.label}</strong>
                  <span>{guidance.reason}</span>
                </span>
                {imported && <span className="candidate-imported-badge">相同选择器导入过</span>}
                <span className="android-candidate-heading">
                  <span className="candidate-index-badge">#{displayIndex}</span>
                  <span className={`status-badge ${candidate.risk.level}`}>
                    {riskLabel(candidate.risk.level)}
                  </span>
                  <span>{humanStrategyTitle(candidate.strategyName)}</span>
                  <strong>{candidate.risk.finalScore}</strong>
                </span>
                <div className="android-candidate-actions">
                  <span className={`inline-test-status status-${testItem?.status ?? "idle"}`}>
                    {inlineStatusLabel(testItem?.status ?? "idle")}
                  </span>
                  <button
                    className="android-candidate-detail"
                    disabled={!candidateJson5}
                    type="button"
                    onClick={(event) => void copyCandidateJson5(event)}
                  >
                    {copiedCandidateId === candidate.id ? "已复制 JSON5" : "复制 JSON5"}
                  </button>
                </div>
                {sameRegionLabel(candidate) && <span>{sameRegionLabel(candidate)}</span>}
                <span>{humanStrategyDesc(candidate)}</span>
                <small>{formatScoreNote(candidate)}</small>
                <small>{formatCandidateAction(candidate)}</small>
                <CandidateRiskNotes candidate={candidate} />
                {candidateJson5 && (
                  <pre className="android-candidate-json-preview">
                    <code>{candidateJson5}</code>
                  </pre>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}


export function CandidateRiskNotes({ candidate }: { candidate: SelectorCandidate }) {
  const notes = [
    ...candidate.risk.items
      .filter((item) => item.label !== "基础策略")
      .slice(0, 3)
      .map((item) => item.reason),
    ...candidate.riskNotes.slice(0, 2),
  ];

  if (notes.length === 0) return null;

  return (
    <span className="android-candidate-risk-list">
      {notes.map((note) => (
        <em key={note}>{note}</em>
      ))}
    </span>
  );
}
