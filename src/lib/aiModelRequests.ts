/** Split from aiModel.ts — preserve behavior; public exports are re-exported by ../aiModel. */
import type { AiRuleCandidate } from "../types/aiRuleCandidate";
import { redactSecrets } from "./secretRedaction";
import { AiCandidateParseError, AiChatMessage, AiMaxTokensField, AiModelConfig, AiRequestPayload, AiRequestResult, ChatCompletionResponse, RequestAiCandidatesInput } from "./aiModelTypes";
import { AI_FALLBACK_MAX_TOKENS, AI_MAX_MAX_TOKENS, AI_MAX_SELF_HEAL_ATTEMPTS, clampMaxTokens, effectiveMaxTokens, normalizeAiConfig } from "./aiModelConfig";
import { AiRawResponse, extractAiErrorMessageFromBody, extractJsonErrorDetail, formatTransientError, postAiJson, sendAiRequest } from "./aiModelTransport";
import { extractAiFinishReason, extractAiResponseContent, extractAiTokenUsage, parseAiModelsResponse } from "./aiModelResponse";
import { summarizeAiResponseShape, summarizeTextForLog } from "./aiModelUtils";
import { parseAiCandidates } from "./aiModelCandidates";
import { buildAiModelsUrlForConfig, buildAiRequestBody, buildAiRequestHeaders, buildAiRequestUrl, buildAiThinkingParamsForConfig, maskApiKey, resolveAiMaxTokensField } from "./aiModelProtocol";
import { aiMessageTextContent, hasImageContent } from "./aiModelPrompts";

export async function requestAiCandidates({
  config,
  messages,
  onDebugLog,
  onConfigAdjusted,
}: RequestAiCandidatesInput): Promise<AiRuleCandidate[]> {
  const result = await requestAiCandidatesDetailed({
    config,
    messages,
    onDebugLog,
    onConfigAdjusted,
  });
  return result.candidates;
}

export async function requestAiCandidatesDetailed({
  config,
  messages,
  onDebugLog,
  onConfigAdjusted,
}: RequestAiCandidatesInput): Promise<AiRequestResult> {
  const normalized = normalizeAiConfig(config);
  if (!normalized.baseURL) {
    throw new Error("请先填写大模型 Base URL");
  }
  if (!normalized.apiKey) {
    throw new Error("请先填写大模型 API Key");
  }
  if (!normalized.model) {
    throw new Error("请先填写模型名称");
  }

  const startedAt = Date.now();
  const tuning = createInitialAiTuningState(normalized);

  let lastResponse: ChatCompletionResponse | null = null;
  let lastContent = "";

  for (let attempt = 0; attempt < AI_MAX_SELF_HEAL_ATTEMPTS; attempt++) {
    const payload = buildAiRequestPayloadForAttempt(
      normalized,
      messages,
      tuning,
      onDebugLog,
    );
    let response: ChatCompletionResponse;
    try {
      response = await postAiJson(payload, onDebugLog);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      if (
        Object.keys(tuning.thinkingParams).length > 0 &&
        isThinkingParamRejection(message)
      ) {
        tuning.thinkingParams = {};
        tuning.adjustments.thinkingUnsupported = true;
        onDebugLog?.(
          `self-heal:thinking-unsupported attempt=${attempt + 1} reason=${formatTransientError(cause, normalized.apiKey)}`,
        );
        continue;
      }
      if (isMaxTokensRejection(message)) {
        if (
          (normalized.protocol ?? "openai") !== "anthropic" &&
          switchMaxTokensField(message, tuning)
        ) {
          onDebugLog?.(
            `self-heal:max-tokens-field=${tuning.maxTokensField} attempt=${attempt + 1}`,
          );
          continue;
        }
        const fallback = resolveRejectedMaxTokens(message, tuning);
        if (fallback.maxTokens !== tuning.maxTokens) {
          onDebugLog?.(
            `self-heal:max-tokens-fallback ${tuning.maxTokens}->${fallback.maxTokens} attempt=${attempt + 1}`,
          );
          tuning.maxTokens = fallback.maxTokens;
          tuning.adjustments.maxTokens = fallback.maxTokens;
          if (fallback.ceiling !== undefined) {
            tuning.maxTokensCeiling = fallback.ceiling;
            tuning.adjustments.maxTokensCeiling = fallback.ceiling;
          }
          continue;
        }
      }
      throw cause;
    }

    lastResponse = response;
    const finishReason = extractAiFinishReason(response);
    if (finishReason === "length") {
      const nextMaxTokens = nextMaxTokensAfterTruncation(tuning);
      if (nextMaxTokens > tuning.maxTokens) {
        onDebugLog?.(
          `self-heal:length ${tuning.maxTokens}->${nextMaxTokens} attempt=${attempt + 1}`,
        );
        tuning.maxTokens = nextMaxTokens;
        tuning.adjustments.maxTokens = nextMaxTokens;
        continue;
      }
      onDebugLog?.(
        `self-heal:length-capped maxTokens=${tuning.maxTokens} ceiling=${tuning.maxTokensCeiling || "-"}`,
      );
    }

    const content = extractAiResponseContent(response);
    lastContent = content;
    if (!content) {
      onDebugLog?.(`response:empty ${summarizeAiResponseShape(response)}`);
      if (finishReason === "length") {
        throw new Error(
          `模型输出在思考阶段被截断（finish_reason=length），当前输出上限 ${tuning.maxTokens} tokens 已无法再提高。请换用输出上限更高的模型或缩短 Prompt。`,
        );
      }
      const responseError = extractJsonErrorDetail(response);
      throw new Error(
        (responseError
          ? redactSecrets(responseError, { secrets: [normalized.apiKey] })
          : "") ||
          `模型返回了空 content：${summarizeAiResponseShape(response)}`,
      );
    }

    let candidates: AiRuleCandidate[];
    try {
      candidates = parseAiCandidates(content);
    } catch (cause) {
      onDebugLog?.(
        `response:content-parse-error ${summarizeTextForLog(content)}`,
      );
      const detail = cause instanceof Error ? cause.message : "JSON5 解析失败";
      if (finishReason === "length") {
        throw new Error(
          `模型输出被截断（finish_reason=length），当前输出上限 ${tuning.maxTokens} tokens 已无法再提高。请换用输出上限更高的模型或缩短 Prompt。响应片段：${summarizeTextForLog(content)}`,
        );
      }
      throw new AiCandidateParseError(
        `AI 返回规则不是有效 JSON5：${detail}；响应片段：${summarizeTextForLog(content)}`,
        {
          content,
          usage: extractAiTokenUsage(response),
          elapsedMs: Date.now() - startedAt,
          promptChars: payload.promptChars,
        },
      );
    }

    persistSelfHealingAdjustments(tuning, onConfigAdjusted, onDebugLog);

    return {
      candidates,
      content,
      usage: extractAiTokenUsage(response),
      elapsedMs: Date.now() - startedAt,
      promptChars: payload.promptChars,
      responseChars: content.length,
    };
  }

  const lastDetail = lastResponse
    ? summarizeAiResponseShape(lastResponse)
    : lastContent
      ? summarizeTextForLog(lastContent)
      : "无响应";
  throw new Error(
    `模型参数自愈重试次数过多（${AI_MAX_SELF_HEAL_ATTEMPTS} 次），最后一次响应：${lastDetail}`,
  );
}

export interface AiSelfHealingState {
  maxTokens: number;
  maxTokensCeiling: number;
  maxTokensField: Exclude<AiMaxTokensField, "auto">;
  thinkingParams: Record<string, unknown>;
  adjustments: Partial<AiModelConfig>;
}

export function createInitialAiTuningState(
  config: AiModelConfig,
): AiSelfHealingState {
  return {
    maxTokens: effectiveMaxTokens(config),
    maxTokensCeiling: config.maxTokensCeiling,
    maxTokensField: resolveAiMaxTokensField(config),
    thinkingParams: config.thinkingUnsupported
      ? {}
      : buildAiThinkingParamsForConfig(config),
    adjustments: {},
  };
}

export function persistSelfHealingAdjustments(
  tuning: AiSelfHealingState,
  onConfigAdjusted: ((patch: Partial<AiModelConfig>) => void) | undefined,
  onDebugLog?: (line: string) => void,
): void {
  if (Object.keys(tuning.adjustments).length === 0) return;
  const summary = redactSecrets(JSON.stringify(tuning.adjustments));
  onDebugLog?.(`self-heal:adjusted ${summary}`);
  if (!onConfigAdjusted) return;
  try {
    onConfigAdjusted(tuning.adjustments);
    onDebugLog?.(`self-heal:persisted ${summary}`);
  } catch (cause) {
    onDebugLog?.(
      `self-heal:persist-error ${cause instanceof Error ? cause.message : String(cause)}`,
    );
  }
}

export function isThinkingParamRejection(message: string): boolean {
  if (!/(reasoning_effort|enable_thinking|thinking_budget|thinking)/i.test(message)) {
    return false;
  }
  return /(unknown|unsupported|not\s+support|invalid|unrecognized|unexpected|extra|illegal|too\s+(?:small|large)|at\s+least|minimum|greater|400|不允许|不支持|未知|无效|disabled|至少|最小|超出)/i.test(
    message,
  );
}

export function isMaxTokensRejection(message: string): boolean {
  if (
    !/(max_tokens|max_completion_tokens|max\s+output|output\s+tokens|maximum\s+context|context\s+length)/i.test(
      message,
    )
  ) {
    return false;
  }
  return /(400|invalid|unsupported|not\s+support|too\s+large|too\s+small|exceed|maximum|minimum|limit|out\s+of\s+range|must\s+be\s+(?:less|greater)|at\s+least|greater|不能超过|超出|无效|至少|最小)/i.test(
    message,
  );
}

export function nextMaxTokensFieldForMessage(
  current: Exclude<AiMaxTokensField, "auto">,
  message: string,
): Exclude<AiMaxTokensField, "auto"> | null {
  const prefersCompletion =
    /(?:use|instead|请使用)[^.\n]{0,40}max_completion_tokens/i.test(message);
  const prefersLegacy =
    /(?:use|instead|请使用)[^.\n]{0,40}max_tokens/i.test(message) &&
    !prefersCompletion;
  if (current === "max_tokens" && prefersCompletion) {
    return "max_completion_tokens";
  }
  if (current === "max_completion_tokens" && prefersLegacy) {
    return "max_tokens";
  }
  return null;
}

export function switchMaxTokensField(
  message: string,
  tuning: AiSelfHealingState,
): boolean {
  const next = nextMaxTokensFieldForMessage(tuning.maxTokensField, message);
  if (!next) return false;
  tuning.maxTokensField = next;
  tuning.adjustments.maxTokensField = next;
  return true;
}

export function resolveRejectedMaxTokens(
  message: string,
  tuning: AiSelfHealingState,
): { maxTokens: number; ceiling?: number } {
  const parsed = parseMaxTokensLimit(message);
  if (parsed !== undefined) {
    const limit = clampMaxTokens(parsed);
    return { maxTokens: limit, ceiling: limit };
  }
  const fallbackCeiling =
    tuning.maxTokensCeiling > 0
      ? tuning.maxTokensCeiling
      : AI_FALLBACK_MAX_TOKENS;
  const maxTokens = Math.min(
    AI_FALLBACK_MAX_TOKENS,
    fallbackCeiling,
    tuning.maxTokens,
  );
  const ceiling = Math.min(maxTokens, AI_FALLBACK_MAX_TOKENS);
  return {
    maxTokens,
    ceiling,
  };
}

export function parseMaxTokensLimit(message: string): number | undefined {
  const patterns = [
    /maximum(?:\s+(?:context\s+length|output|tokens?))?\s*(?:is|of|=|:)?\s*(\d{3,7})/i,
    /max(?:imum)?\s+(?:context\s+length|output\s+tokens?|tokens?)\s*(?:is|of|=|:)?\s*(\d{3,7})/i,
    /(?:limited|limit)\s+(?:to|is|of)\s*(\d{3,7})/i,
    /最大(?:值|长度|输出)?\s*(?:为|是|:)?\s*(\d{3,7})/,
  ];
  for (const pattern of patterns) {
    const match = message.match(pattern);
    if (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value > 0) return value;
    }
  }
  return undefined;
}

export function nextMaxTokensAfterTruncation(tuning: AiSelfHealingState): number {
  const doubled = Math.min(tuning.maxTokens * 2, AI_MAX_MAX_TOKENS);
  if (tuning.maxTokensCeiling <= 0) return doubled;
  return Math.min(doubled, tuning.maxTokensCeiling);
}

export async function buildAiRequestPayload({
  config,
  messages,
  onDebugLog,
}: RequestAiCandidatesInput): Promise<AiRequestPayload> {
  const normalized = normalizeAiConfig(config);
  return buildAiRequestPayloadForAttempt(
    normalized,
    messages,
    createInitialAiTuningState(normalized),
    onDebugLog,
  );
}

export function buildAiRequestPayloadForAttempt(
  normalized: AiModelConfig,
  messages: AiChatMessage[],
  tuning: Pick<
    AiSelfHealingState,
    "maxTokens" | "maxTokensField" | "thinkingParams"
  >,
  onDebugLog?: (line: string) => void,
): AiRequestPayload {
  const requestBody = buildAiRequestBody(normalized, messages, {
    maxTokens: tuning.maxTokens,
    maxTokensField: tuning.maxTokensField,
    thinkingParams: tuning.thinkingParams,
  });
  const body = JSON.stringify(requestBody);
  const promptChars = messages.reduce(
    (sum, message) => sum + aiMessageTextContent(message.content).length,
    0,
  );
  const payload: AiRequestPayload = {
    url: buildAiRequestUrl(normalized),
    body,
    headers: buildAiRequestHeaders(normalized),
    timeoutMs: normalized.timeoutMs,
    promptChars,
    bodyChars: body.length,
  };
  onDebugLog?.(
    [
      "request",
      `url=${payload.url}`,
      `model=${normalized.model}`,
      `timeoutMs=${payload.timeoutMs}`,
      `promptChars=${payload.promptChars}`,
      `bodyChars=${payload.bodyChars}`,
      `maxTokens=${tuning.maxTokens}`,
      `maxTokensField=${tuning.maxTokensField}`,
      `thinking=${Object.keys(tuning.thinkingParams).join(",") || "-"}`,
      `protocol=${normalized.protocol ?? "openai"}`,
      `multimodal=${messages.some((message) => hasImageContent(message.content))}`,
      `apiKey=${maskApiKey(normalized.apiKey)}`,
    ].join(" "),
  );
  return payload;
}

export function buildAiTestPayload(
  normalized: AiModelConfig,
  messages: AiChatMessage[],
  maxTokens: number,
): AiRequestPayload {
  const body = buildAiRequestBody(normalized, messages, {
    maxTokens,
    maxTokensField: resolveAiMaxTokensField(normalized),
    thinkingParams: {},
    includeExtraBody: false,
  });
  return {
    url: buildAiRequestUrl(normalized),
    body: JSON.stringify(body),
    headers: buildAiRequestHeaders(normalized),
    timeoutMs: Math.min(normalized.timeoutMs, 60000),
    promptChars: messages.reduce(
      (sum, message) => sum + aiMessageTextContent(message.content).length,
      0,
    ),
    bodyChars: JSON.stringify(body).length,
  };
}

export async function testAiConnection(
  config: AiModelConfig,
  onDebugLog?: (line: string) => void,
): Promise<string> {
  const normalized = normalizeAiConfig(config);
  if (!normalized.baseURL) {
    throw new Error("请先填写大模型 Base URL");
  }
  if (!normalized.apiKey) {
    throw new Error("请先填写大模型 API Key");
  }
  if (!normalized.model) {
    throw new Error("请先填写模型名称");
  }

  const messages: AiChatMessage[] = [
    { role: "user", content: "ping" },
  ];
  const startedAt = Date.now();
  let raw: AiRawResponse;
  try {
    raw = await sendAiRequest(
      {
        method: "POST",
        ...buildAiTestPayload(normalized, messages, 1),
      },
      onDebugLog,
    );
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    if (
      isMaxTokensRejection(message) &&
      (/max_completion_tokens/i.test(message) ||
        /(at\s+least|minimum|too\s+small|greater|>=|至少|最小)/i.test(message))
    ) {
      onDebugLog?.("test:retry value=16");
      raw = await sendAiRequest(
        {
          method: "POST",
          ...buildAiTestPayload(normalized, messages, 16),
        },
        onDebugLog,
      );
    } else {
      throw cause;
    }
  }

  const bodyError = extractAiErrorMessageFromBody(raw.text, normalized.apiKey);
  if (bodyError) {
    throw new Error(`模型返回错误：${bodyError}`);
  }
  onDebugLog?.(
    `test:done status=${raw.status} ms=${Date.now() - startedAt} responseChars=${raw.text.length}`,
  );
  return `连接成功（HTTP ${raw.status}，模型 ${normalized.model}）`;
}

export async function fetchAiModels(
  config: AiModelConfig,
  onDebugLog?: (line: string) => void,
): Promise<string[]> {
  const normalized = normalizeAiConfig(config);
  if (!normalized.baseURL) {
    throw new Error("请先填写大模型 Base URL");
  }
  if (!normalized.apiKey) {
    throw new Error("请先填写大模型 API Key");
  }

  const url = buildAiModelsUrlForConfig(normalized);
  onDebugLog?.(`models:start url=${url}`);
  const raw = await sendAiRequest(
    {
      method: "GET",
      url,
      headers: buildAiRequestHeaders(normalized),
      timeoutMs: Math.min(normalized.timeoutMs, 30000),
    },
    onDebugLog,
  );
  const models = parseAiModelsResponse(raw.text);
  onDebugLog?.(`models:done count=${models.length}`);
  return models;
}
