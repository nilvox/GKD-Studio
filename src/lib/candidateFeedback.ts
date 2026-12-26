import type { AiCandidateFeedback } from "./aiModel";
import { toLegacyFeedbackResult, type AuthoringFeedbackCategory } from "./authoringFeedback";

export type FailureFeedbackChoice = AuthoringFeedbackCategory;

export interface FailureFeedbackDraft {
  result: FailureFeedbackChoice;
  note: string;
  snapshotId?: number | string;
  appId?: string;
  staticValidation?: "unsatisfied" | "partial" | "satisfied" | "unknown";
  diagnostics?: string[];
  knownLimitations?: string[];
}

/** 把面板里的反馈草稿转换为 AI 候选反馈记录，保持数据形状不变。 */
export function toCandidateFeedback(
  candidate: AiCandidateFeedback["candidate"],
  draft: FailureFeedbackDraft,
): AiCandidateFeedback {
  return {
    candidate,
    result: toLegacyFeedbackResult(draft.result),
    category: draft.result,
    note: draft.note,
    snapshotId: draft.snapshotId,
    appId: draft.appId,
    staticValidation: draft.staticValidation,
    diagnostics: draft.diagnostics,
    knownLimitations: draft.knownLimitations,
  };
}
