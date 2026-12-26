/** Split from aiModel.ts — preserve behavior; public exports are re-exported by ../aiModel. */
import { enhancedFetch } from "./networkExtension";
import { redactSecrets } from "./secretRedaction";
import { AiRequestPayload, ChatCompletionResponse } from "./aiModelTypes";
import { parseAiResponseBody } from "./aiModelResponse";

export const AI_MAX_RETRIES = 2;

export const AI_RETRY_BASE_DELAY_MS = 1500;

export function isTransientNetworkError(cause: unknown): boolean {
  const message = cause instanceof Error ? cause.message : String(cause);
  const lower = message.toLowerCase();
  // 网络层临时错误
  if (
    lower.includes("software caused connection abort") ||
    lower.includes("connection reset") ||
    lower.includes("broken pipe") ||
    lower.includes("network request failed") ||
    lower.includes("请求超时") ||
    lower.includes("timeout") ||
    lower.includes("abort") ||
    lower.includes("econnreset") ||
    lower.includes("econnaborted") ||
    lower.includes("etimedout") ||
    lower.includes("network io error") ||
    lower.includes("socket closed")
  ) {
    return true;
  }
  // 仅匹配明确的 HTTP 5xx 语义，避免“返回 500 字”这类普通文本触发重试。
  return /^(?:HTTP\s+|模型请求失败\s+)5\d\d\b/i.test(message)
    || /\bHTTP(?:\/\d(?:\.\d)?)?\s+5\d\d\b/i.test(message)
    || /\b(?:status|statusCode|httpStatus)\s*[:=]?\s*5\d\d\b/i.test(message);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

export async function postAiJson(
  payload: AiRequestPayload,
  onDebugLog?: (line: string) => void,
): Promise<ChatCompletionResponse> {
  const raw = await sendAiRequest(
    {
      method: "POST",
      url: payload.url,
      headers: payload.headers,
      body: payload.body,
      timeoutMs: payload.timeoutMs,
    },
    onDebugLog,
  );
  return parseAiResponseBody(raw.text, onDebugLog);
}

export interface AiRawResponse {
  status: number;
  text: string;
}

export interface AiHttpRequest {
  method: "GET" | "POST";
  url: string;
  headers: Record<string, string>;
  body?: string;
  timeoutMs: number;
}

export async function sendAiRequest(
  request: AiHttpRequest,
  onDebugLog?: (line: string) => void,
): Promise<AiRawResponse> {
  let lastError: unknown;
  const secret = bearerSecret(request.headers);
  // 模型生成是 POST 非幂等请求：超时/5xx 时自动重试可能重复计费或产生多份结果。
  // 只有 GET 等只读请求使用自动重试，POST 由用户手动重试。
  const canAutoRetry = request.method !== "POST";

  for (let attempt = 0; attempt <= AI_MAX_RETRIES; attempt++) {
    try {
      return await attemptSendAiRequest(request, onDebugLog);
    } catch (cause) {
      lastError = cause;
      if (canAutoRetry && attempt < AI_MAX_RETRIES && isTransientNetworkError(cause)) {
        const delay = Math.min(
          AI_RETRY_BASE_DELAY_MS * Math.pow(2, attempt),
          12000,
        );
        onDebugLog?.(
          `retry:attempt=${attempt + 1}/${AI_MAX_RETRIES + 1} delay=${delay}ms reason=${formatTransientError(cause, secret)}`,
        );
        await sleep(delay);
        continue;
      }
      throw cause;
    }
  }
  throw lastError;
}

export async function attemptSendAiRequest(
  request: AiHttpRequest,
  onDebugLog?: (line: string) => void,
): Promise<AiRawResponse> {
  const bridge = getAndroidBridge();
  if (bridge) {
    if (request.method === "POST" && typeof bridge.postJson === "function") {
      return postJsonWithAndroidBridge(request, onDebugLog);
    }
    if (request.method === "GET" && typeof bridge.getJson === "function") {
      return getJsonWithAndroidBridge(request, onDebugLog);
    }
    throw new Error(
      "当前 Android 版本不支持该网络请求，请升级 App 后重试",
    );
  }

  const startedAt = Date.now();
  onDebugLog?.(`fetch:start method=${request.method}`);
  const response = await enhancedFetch(
    request.url,
    {
      method: request.method,
      headers: request.headers,
      ...(request.body !== undefined ? { body: request.body } : {}),
    },
    {
      timeout: request.timeoutMs,
    },
  );
  const text = await response.text();
  onDebugLog?.(
    `fetch:result status=${response.status} ms=${Date.now() - startedAt} responseChars=${text.length}`,
  );
  if (!response.ok) {
    throw new Error(
      formatHttpError(response.status, text, bearerSecret(request.headers)),
    );
  }
  return { status: response.status, text };
}

export function formatTransientError(cause: unknown, secret?: string): string {
  const secretOptions = secret ? { secrets: [secret] } : {};
  if (cause instanceof Error) {
    const message = redactSecrets(cause.message, secretOptions);
    return message.length > 100 ? message.slice(0, 100) + "..." : message;
  }
  return redactSecrets(String(cause), secretOptions).slice(0, 100);
}

export function getAndroidBridge(): Window["GkdAndroidBridge"] | undefined {
  return typeof window !== "undefined" ? window.GkdAndroidBridge : undefined;
}

export function callAndroidBridge(
  request: AiHttpRequest,
  invoke: (requestId: string) => void,
  onDebugLog?: (line: string) => void,
): Promise<AiRawResponse> {
  return new Promise((resolve, reject) => {
    const requestId = `ai-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const startedAt = Date.now();
    const secret = bearerSecret(request.headers);
    const secretOptions = secret ? { secrets: [secret] } : {};
    onDebugLog?.(`bridge:start requestId=${requestId}`);

    const previous = window.__GkdAndroidBridgeResult;
    let settled = false;

    const handler = (id: string, result: { ok: boolean; status?: number; body?: string; error?: string; [key: string]: unknown }) => {
      if (id !== requestId) {
        previous?.(id, result);
        return;
      }
      if (settled) return;
      settled = true;
      cleanup();
      const safeResultError = result.error
        ? redactSecrets(String(result.error), secretOptions)
        : "-";
      onDebugLog?.(
        `bridge:result requestId=${requestId} ok=${result.ok} status=${result.status ?? "-"} ms=${Date.now() - startedAt} responseChars=${result.body?.length ?? 0} error=${safeResultError}`,
      );
      if (!result.ok) {
        const status = result.status ?? 0;
        const body = result.body ?? "";
        // 4xx/5xx 都透传响应体，思考参数与 max_tokens 拒收检测才能读到原因。
        if (status >= 400 && body.trim()) {
          reject(
            new Error(
              formatHttpError(status, body, secret),
            ),
          );
        } else {
          reject(
            new Error(
              redactSecrets(
                result.error || `Android 网络请求失败（HTTP ${status || "?"}）`,
                secretOptions,
              ),
            ),
          );
        }
        return;
      }
      resolve({ status: result.status ?? 0, text: result.body ?? "" });
    };

    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      const message = `模型请求超时：已等待 ${Math.round(request.timeoutMs / 1000)} 秒`;
      onDebugLog?.(`bridge:timeout requestId=${requestId} ms=${Date.now() - startedAt}`);
      reject(new Error(message));
    }, request.timeoutMs + 1500);

    window.__GkdAndroidBridgeResult = handler;

    function cleanup(): void {
      window.clearTimeout(timeout);
      if (window.__GkdAndroidBridgeResult === handler) {
        window.__GkdAndroidBridgeResult = previous;
      }
    }

    invoke(requestId);
  });
}

export function postJsonWithAndroidBridge(
  request: AiHttpRequest,
  onDebugLog?: (line: string) => void,
): Promise<AiRawResponse> {
  const bridge = getAndroidBridge();
  if (!bridge || typeof bridge.postJson !== "function") {
    throw new Error("Android 网络桥不可用");
  }
  return callAndroidBridge(
    request,
    (requestId) =>
      bridge.postJson!(
        requestId,
        request.url,
        JSON.stringify(request.headers),
        request.body ?? "",
        request.timeoutMs,
      ),
    onDebugLog,
  );
}

export function getJsonWithAndroidBridge(
  request: AiHttpRequest,
  onDebugLog?: (line: string) => void,
): Promise<AiRawResponse> {
  const bridge = getAndroidBridge();
  if (!bridge || typeof bridge.getJson !== "function") {
    throw new Error("当前 Android 版本不支持拉取模型列表，请升级 App");
  }
  return callAndroidBridge(
    request,
    (requestId) =>
      bridge.getJson!(
        requestId,
        request.url,
        JSON.stringify(request.headers),
        request.timeoutMs,
      ),
    onDebugLog,
  );
}

export function bearerSecret(headers: Record<string, string>): string | undefined {
  const authorization = headers.Authorization ?? headers.authorization;
  if (authorization) {
    const secret = authorization.replace(/^Bearer\s+/i, "").trim();
    if (secret) return secret;
  }
  const apiKey = headers["x-api-key"] ?? headers["X-Api-Key"];
  return apiKey?.trim() || undefined;
}

export function firstNonEmptyErrorField(
  ...values: Array<unknown>
): string {
  for (const value of values) {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }
  return "";
}

export function extractJsonErrorDetail(parsed: ChatCompletionResponse): string {
  if (!parsed || typeof parsed !== "object") return "";
  if (typeof parsed.error === "string") {
    return parsed.error.trim();
  }
  if (parsed.error && typeof parsed.error === "object") {
    const message = firstNonEmptyErrorField(
      parsed.error.message,
      parsed.error.detail,
      parsed.error.error,
      parsed.message,
    );
    const code = firstNonEmptyErrorField(
      parsed.error.code,
      parsed.error.type,
      parsed.error.param,
    );
    if (message) {
      return code ? `${message}（${code}）` : message;
    }
    if (code) {
      return code;
    }
    if (Object.keys(parsed.error).length > 0) {
      return JSON.stringify(parsed.error);
    }
  }
  return firstNonEmptyErrorField(parsed.message);
}

export function formatHttpError(
  status: number,
  body: string,
  secret?: string,
): string {
  const sanitized = redactSecrets(
    body,
    secret ? { secrets: [secret] } : {},
  ).trim();
  let detail = sanitized;
  try {
    const parsed = JSON.parse(sanitized) as ChatCompletionResponse;
    const extracted = extractJsonErrorDetail(parsed);
    if (extracted) {
      detail = extracted;
    }
  } catch {
    // 非 JSON 错误体保留原文片段。
  }
  const snippet =
    detail.length > 800 ? `${detail.slice(0, 800)}…` : detail || "未知错误";
  return `模型请求失败 ${status}: ${snippet}`;
}

export function extractAiErrorMessageFromBody(
  text: string,
  secret?: string,
): string {
  try {
    const parsed = JSON.parse(text) as ChatCompletionResponse;
    const detail = extractJsonErrorDetail(parsed);
    return detail
      ? redactSecrets(detail, secret ? { secrets: [secret] } : {})
      : "";
  } catch {
    return "";
  }
}
