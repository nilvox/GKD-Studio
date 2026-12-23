/** Split from aiModel.ts — preserve behavior; public exports are re-exported by ../aiModel. */
import { firstFiniteNumber, firstNonEmptyString, isRecord, summarizeTextForLog } from "./aiModelUtils";
import { AiTokenUsage, ChatCompletionResponse } from "./aiModelTypes";

export function extractAiFinishReason(response: unknown): string {
  if (!isRecord(response)) return "";
  const choices = Array.isArray(response.choices) ? response.choices : [];
  const choice = choices[0];
  if (isRecord(choice)) {
    const reason = firstNonEmptyString(choice.finish_reason).toLowerCase();
    if (reason) return reason;
  }
  const stopReason = firstNonEmptyString(response.stop_reason).toLowerCase();
  if (stopReason === "max_tokens") return "length";
  return stopReason;
}

export function extractAiTokenUsage(response: unknown): AiTokenUsage | null {
  if (!isRecord(response) || !isRecord(response.usage)) return null;
  const promptTokens = firstFiniteNumber(
    response.usage.prompt_tokens,
    response.usage.input_tokens,
  );
  const completionTokens = firstFiniteNumber(
    response.usage.completion_tokens,
    response.usage.output_tokens,
  );
  const totalTokens = firstFiniteNumber(response.usage.total_tokens);
  if (
    promptTokens === undefined &&
    completionTokens === undefined &&
    totalTokens === undefined
  ) {
    return null;
  }
  return {
    ...(promptTokens !== undefined ? { promptTokens } : {}),
    ...(completionTokens !== undefined ? { completionTokens } : {}),
    ...(totalTokens !== undefined ? { totalTokens } : {}),
  };
}

export function extractTextFromContentValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value
    .map((block) => {
      if (typeof block === "string") return block;
      if (!isRecord(block)) return "";
      if (
        typeof block.text === "string" &&
        (block.type === undefined ||
          block.type === "text" ||
          block.type === "output_text")
      ) {
        return block.text;
      }
      return typeof block.output_text === "string" ? block.output_text : "";
    })
    .filter(Boolean)
    .join("");
}

export function extractAiResponseContent(
  response: unknown,
  includeReasoning = true,
): string {
  if (!isRecord(response)) return "";
  const direct = firstNonEmptyString(
    response.output_text,
    extractTextFromContentValue(response.content),
  );
  if (direct) return direct;

  const choices = Array.isArray(response.choices) ? response.choices : [];
  for (const choice of choices) {
    if (!isRecord(choice)) continue;
    const message = isRecord(choice.message) ? choice.message : null;
    const delta = isRecord(choice.delta) ? choice.delta : null;
    const content = firstNonEmptyString(
      message ? extractTextFromContentValue(message.content) : "",
      delta ? extractTextFromContentValue(delta.content) : "",
    );
    if (content) return content;
    if (includeReasoning) {
      const reasoning = firstNonEmptyString(
        message ? extractTextFromContentValue(message.reasoning_content) : "",
        delta ? extractTextFromContentValue(delta.reasoning_content) : "",
      );
      if (reasoning) return reasoning;
    }
    const fallback = firstNonEmptyString(choice.text);
    if (fallback) return fallback;
  }

  return "";
}

export function parseAiModelsResponse(text: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new Error(
      `模型列表响应不是有效 JSON：${summarizeTextForLog(text)}`,
    );
  }
  const items = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed)
      ? Array.isArray(parsed.data)
        ? parsed.data
        : Array.isArray(parsed.models)
          ? parsed.models
          : []
      : [];
  const ids = items
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (!isRecord(item)) return "";
      return firstNonEmptyString(item.id, item.name, item.model);
    })
    .filter(Boolean);
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
}

export function parseAiResponseBody(
  text: string,
  onDebugLog?: (line: string) => void,
): ChatCompletionResponse {
  try {
    return JSON.parse(text) as ChatCompletionResponse;
  } catch {
    const sse = parseSseResponseBody(text);
    if (sse) return sse;
    const summary = summarizeTextForLog(text);
    onDebugLog?.(`response:non-json ${summary}`);
    throw new Error(`模型响应不是有效 JSON：${summary}`);
  }
}

export function parseSseResponseBody(text: string): ChatCompletionResponse | null {
  const dataLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter((line) => line && line !== "[DONE]");
  if (dataLines.length === 0) return null;

  const chunks: string[] = [];
  let finishReason = "";
  let promptTokens: number | undefined;
  let completionTokens: number | undefined;
  let totalTokens: number | undefined;
  for (const line of dataLines) {
    try {
      const parsed = JSON.parse(line) as unknown;
      const piece = extractAiResponseContent(parsed, false);
      if (piece) chunks.push(piece);
      const finish = extractAiFinishReason(parsed);
      if (finish) finishReason = finish;
      const usage = extractAiTokenUsage(parsed);
      if (usage) {
        promptTokens = usage.promptTokens ?? promptTokens;
        completionTokens = usage.completionTokens ?? completionTokens;
        totalTokens = usage.totalTokens ?? totalTokens;
      }
    } catch {
      return null;
    }
  }

  return {
    choices: [
      {
        ...(finishReason ? { finish_reason: finishReason } : {}),
        message: { content: chunks.join("") },
      },
    ],
    ...(promptTokens !== undefined ||
    completionTokens !== undefined ||
    totalTokens !== undefined
      ? {
          usage: {
            ...(promptTokens !== undefined ? { prompt_tokens: promptTokens } : {}),
            ...(completionTokens !== undefined
              ? { completion_tokens: completionTokens }
              : {}),
            ...(totalTokens !== undefined ? { total_tokens: totalTokens } : {}),
          },
        }
      : {}),
  };
}
