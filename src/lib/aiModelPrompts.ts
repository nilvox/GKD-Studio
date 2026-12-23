/** Split from aiModel.ts — preserve behavior; public exports are re-exported by ../aiModel. */

export { buildAiGenerateMessages, buildAiAutoRepairMessages } from "./aiModelMessages";
export { buildAiFeedbackMessages, buildAiBatchFeedbackMessages, formatFeedbackHistoryForPrompt, formatHistorySwipeDetail, isTriggerOrMistouchFeedback, fitAiFeedbackUserText, buildExternalFeedbackPrompt } from "./aiModelFeedbackPrompts";
export { extractPickedNodeToken, selectTreeWindowLines, compressRedundantHeaderSections, trimHeaderPreservingCriticalFacts, fitTreeLinesWithinBudget, stripRedundantExternalSections, limitCompactPromptChars, splitPromptTreeExcerpt, compactPromptLines } from "./aiModelPromptTree";
export { compactPromptForAi, isFlowHelpPrompt, compactFlowPromptForAi, compactFlowPreamble, compactFlowStepHeader, capFlowStepHeaderPreservingTarget, allocateProportionalBudgets } from "./aiModelPromptCompact";
export { aiMessageTextContent, stripAiMessageImages, aiMessagesHaveImage, shouldRetryTextOnlyAfterMultimodalError, buildUserContent, hasImageContent } from "./aiModelMessageUtils";
export { buildSystemPrompt } from "./aiModelSystemPrompt";
