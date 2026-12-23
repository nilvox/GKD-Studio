/** Split from AndroidAiPanel.tsx — behavior preserved; public API is re-exported by ./AndroidAiPanel. */
import { useEffect, useRef, useState } from "react";
import { ClipboardCopy, RefreshCw } from "lucide-react";
import { type AiCandidateVerification } from "../lib/aiCandidateVerification";
import { candidateHasSwipeRule, type AiCandidateFeedback, type AiFeedbackResult, type AiRuleCandidate } from "../lib/aiModel";
import { SWIPE_FEEDBACK_OPTIONS } from "../lib/authoringFeedback";
import { type InlineTestStatus } from "../lib/inlineRuleTesting";
import { GKD_SWIPE_TRAJECTORY_HINT } from "./AndroidAiShared";

export function formatAiVerificationSummary(
  verification: AiCandidateVerification,
): string {
  const passedRule = verification.rules.find((rule) => rule.status === "pass");
  const hit = passedRule?.hitNodes[0];
  if (verification.status === "pass" && hit) {
    const label = hit.text || hit.desc;
    const className = hit.className.slice(hit.className.lastIndexOf(".") + 1) || hit.className;
    const failedRules = verification.rules.filter(
      (rule) => rule.status !== "pass",
    ).length;
    const suffix =
      !verification.allRulesPass && failedRules > 0
        ? `；另有 ${failedRules} 条规则未通过`
        : "";
    return `唯一命中 #${hit.id} ${className}${label ? ` ${JSON.stringify(label)}` : ""}${suffix}`;
  }
  if (verification.diagnostics.length > 0) {
    const extra =
      verification.diagnostics.length > 1
        ? `；另有 ${verification.diagnostics.length - 1} 条问题`
        : "";
    return `${verification.diagnostics[0]}${extra}`;
  }
  if (verification.status === "unknown") {
    return "缺少可对照的用户选点，只能确认命中数量。";
  }
  return "没有规则同时满足解析、唯一命中和目标一致。";
}

export type AiFeedbackDraft = Record<
  string,
  {
    enabled: boolean;
    result: FeedbackResultDraft;
    note: string;
  }
>;

export type FeedbackResultDraft = Exclude<AiFeedbackResult, "success">;

export const CLICK_FEEDBACK_OPTIONS: ReadonlyArray<{
  value: FeedbackResultDraft;
  label: string;
}> = [
  { value: "not-triggered", label: "未触发" },
  { value: "triggered-no-close", label: "触发但没关闭" },
  { value: "mistouch", label: "误触广告" },
  { value: "other", label: "其他" },
];

export const SWIPE_BATCH_FEEDBACK_OPTIONS: ReadonlyArray<{
  value: FeedbackResultDraft;
  label: string;
}> = SWIPE_FEEDBACK_OPTIONS.map((option) => ({
  value: option.value as FeedbackResultDraft,
  label: option.label,
}));

export function feedbackOptionsForCandidate(candidate: AiRuleCandidate) {
  return candidateHasSwipeRule(candidate)
    ? SWIPE_BATCH_FEEDBACK_OPTIONS
    : CLICK_FEEDBACK_OPTIONS;
}

export function normalizeFeedbackResultForCandidate(
  result: FeedbackResultDraft,
  isSwipe: boolean,
): FeedbackResultDraft {
  if (!isSwipe) return result;
  if (result === "mistouch") return "swipe-mistouch";
  if (result === "triggered-no-close") return "swipe-no-effect";
  return SWIPE_BATCH_FEEDBACK_OPTIONS.some((option) => option.value === result)
    ? result
    : "not-triggered";
}

export function AndroidAiBatchFeedbackPanel({
  actionLabel,
  candidates,
  candidateTestStatuses,
  flowMode,
  generation,
  loading,
  sessionKey,
  onSubmit,
}: {
  actionLabel: string;
  candidates: AiRuleCandidate[];
  candidateTestStatuses?: Record<string, InlineTestStatus>;
  flowMode: boolean;
  generation?: number;
  loading: boolean;
  sessionKey: string;
  onSubmit: (feedbacks: AiCandidateFeedback[]) => void;
}) {
  const [drafts, setDrafts] = useState<AiFeedbackDraft>({});
  const manualUncheckedRef = useRef<Set<string>>(new Set());
  const lastSessionKeyRef = useRef<string>(sessionKey);

  useEffect(() => {
    const sessionKeyChanged = lastSessionKeyRef.current !== sessionKey;
    if (sessionKeyChanged) {
      lastSessionKeyRef.current = sessionKey;
      manualUncheckedRef.current.clear();
    }
    setDrafts((current) => {
      const base = sessionKeyChanged ? {} : current;
      const next: AiFeedbackDraft = {};
      for (const candidate of candidates) {
        const existing = base[candidate.id];
        const isSwipe = candidateHasSwipeRule(candidate);
        const cardStatus = candidateTestStatuses?.[candidate.id];
        const cardMarkedFailed =
          cardStatus === "invalid" ||
          cardStatus === "mistouch" ||
          cardStatus === "other";
        const cardMarkedValid = cardStatus === "valid";
        const autoEnable =
          cardMarkedFailed && !manualUncheckedRef.current.has(candidate.id);
        next[candidate.id] = {
          enabled: cardMarkedValid
            ? false
            : existing
              ? existing.enabled || autoEnable
              : autoEnable,
          result: existing
            ? normalizeFeedbackResultForCandidate(existing.result, isSwipe)
            : isSwipe
              ? cardStatus === "mistouch"
                ? "swipe-mistouch"
                : "not-triggered"
              : cardStatus === "mistouch"
                ? "mistouch"
                : "not-triggered",
          note: existing?.note ?? "",
        };
      }
      return next;
    });
  }, [candidates, candidateTestStatuses, sessionKey]);

  const selectedFeedbacks = candidates
    .map((candidate) => {
      const draft = drafts[candidate.id];
      if (!draft?.enabled) return null;
      return {
        candidate,
        result: flowMode ? "flow-note" : draft.result,
        note: draft.note,
      } satisfies AiCandidateFeedback;
    })
    .filter((item): item is AiCandidateFeedback => item !== null);
  const hasSwipeCandidate = candidates.some((candidate) =>
    candidateHasSwipeRule(candidate),
  );

  return (
    <section className="android-ai-feedback-summary">
      {hasSwipeCandidate && (
        <p className="gkd-swipe-hint">{GKD_SWIPE_TRAJECTORY_HINT}</p>
      )}
      <div className="android-section-title">
        <h2>
          测试反馈汇总
          {generation && generation > 0 ? `（当前第 ${generation} 轮）` : ""}
        </h2>
        <span>
          在上方候选点「无效」会自动勾选此项；勾选未生效的候选并选好现象后发送，即可进入下一轮修正。
        </span>
      </div>
      <div className="android-ai-feedback-list">
        {candidates.map((candidate) => {
          const draft = drafts[candidate.id] ?? {
            enabled: false,
            result: "not-triggered",
            note: "",
          };
          const feedbackOptions = feedbackOptionsForCandidate(candidate);
          return (
            <div key={`${sessionKey}:${candidate.id}`} className="android-ai-feedback-row">
              <label className="android-ai-feedback-check">
                <input
                  checked={draft.enabled}
                  disabled={loading}
                  type="checkbox"
                  onChange={(event) => {
                    const checked = event.target.checked;
                    if (!checked) {
                      manualUncheckedRef.current.add(candidate.id);
                    } else {
                      manualUncheckedRef.current.delete(candidate.id);
                    }
                    setDrafts((current) => ({
                      ...current,
                      [candidate.id]: {
                        ...draft,
                        enabled: checked,
                      },
                    }));
                  }}
                />
                <strong>{candidate.title}</strong>
              </label>
              {!flowMode && (
                <select
                  aria-label="失效原因"
                  disabled={!draft.enabled || loading}
                  value={draft.result}
                  onChange={(event) =>
                    setDrafts((current) => ({
                      ...current,
                      [candidate.id]: {
                        ...draft,
                        result: event.target.value as FeedbackResultDraft,
                      },
                    }))
                  }
                >
                  {feedbackOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
              <textarea
                className="android-textarea android-ai-note"
                disabled={!draft.enabled || loading}
                placeholder={
                  flowMode
                    ? "写流程测试结果：停在哪一步、是否误触、需要什么延迟"
                    : "补充说明，可留空"
                }
                rows={1}
                value={draft.note}
                onChange={(event) =>
                  setDrafts((current) => ({
                    ...current,
                    [candidate.id]: {
                      ...draft,
                      note: event.target.value,
                    },
                  }))
                }
              />
            </div>
          );
        })}
      </div>
      <button
        className="android-button android-button-primary"
        disabled={loading || selectedFeedbacks.length === 0}
        type="button"
        onClick={() => {
          onSubmit(selectedFeedbacks);
        }}
      >
        {loading ? <RefreshCw className="spin" size={16} /> : <ClipboardCopy size={16} />}
        {loading
          ? "正在发送反馈并生成新一轮候选..."
          : selectedFeedbacks.length > 0
            ? `${actionLabel}（已选 ${selectedFeedbacks.length} 条）`
            : "请先勾选未生效的候选后再发送反馈"}
      </button>
    </section>
  );
}
