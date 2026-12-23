/**
 * AI 模型集成（公共入口）。
 * 实现按数据类型、配置、协议、提示词、候选解析、响应解析、传输和请求流程拆分；
 * 本文件保持原有公共导出与类型再导出兼容。
 */
export type { AiRuleCandidate } from "../types/aiRuleCandidate";
export type { AiMode } from "../types/aiMode";
export type { AiFeedbackResult } from "../types/aiFeedback";

export { AI_PROTOCOL_OPTIONS, AI_THINKING_LEVEL_OPTIONS, AiCandidateParseError } from "./aiModelTypes";
export { candidateHasSwipeRule, promptLooksLikeSwipe, collectCandidateSwipeSummaries, overrideAiCandidateSwipeArg, restoreAiCandidateSwipeArg } from "./aiModelSwipe";
export { loadAiConfig, saveAiConfig, clearAiConfig, loadAiProfileStore, saveAiProfileStore, createAiProfile, upsertAiProfile, deleteAiProfile, setActiveAiProfile, getActiveAiProfile, normalizeAiConfig, pickAiAutoTunePatch, isSameAiModelTarget, applyAiProfileAutoTune, mergeSavedAiProfileConfig, withAiProfileModelChange, withAiGenerationTimeout } from "./aiModelConfig";
export { normalizeAiBaseUrl, buildChatCompletionsUrl, buildAiRequestUrl, buildAiModelsUrl, parseAiExtraBodyParams, AI_THINKING_PARAM_KEYS, detectAiThinkingFamily, buildAiThinkingParams, resolveAiMaxTokensField, maskApiKey } from "./aiModelProtocol";
export { categorizeAiError, saveConnectionStatus, loadConnectionStatus } from "./aiModelConnection";
export { buildAiGenerateMessages, buildAiAutoRepairMessages, buildAiFeedbackMessages, buildAiBatchFeedbackMessages, compactPromptForAi, aiMessageTextContent, stripAiMessageImages, aiMessagesHaveImage, shouldRetryTextOnlyAfterMultimodalError, buildExternalFeedbackPrompt } from "./aiModelPrompts";
export { parseAiCandidates, tryRepairJson5 } from "./aiModelCandidates";
export { extractAiFinishReason, extractAiTokenUsage, extractAiResponseContent, parseAiModelsResponse, parseSseResponseBody } from "./aiModelResponse";
export { extractAiErrorMessageFromBody } from "./aiModelTransport";
export { requestAiCandidates, requestAiCandidatesDetailed, buildAiRequestPayload, testAiConnection, fetchAiModels } from "./aiModelRequests";
export type { AiProtocol, AiThinkingLevel, AiMaxTokensField, AiModelConfig, AiModelProfile, AiModelProfileStore, AiChatMessage, AiChatMessageContent, CandidateSwipeSummary, AiConnectionStatus, AiErrorCategory, AiConnectionDiagnosis, BuildAiGenerateMessagesInput, BuildAiFeedbackMessagesInput, AiCandidateFeedback, AiFeedbackHistoryItem, AiFeedbackHistoryRound, BuildAiBatchFeedbackMessagesInput, RequestAiCandidatesInput, AiRequestPayload, AiTokenUsage, AiRequestResult } from "./aiModelTypes";
export type { AiThinkingFamily } from "./aiModelProtocol";
