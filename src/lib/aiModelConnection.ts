/** Split from aiModel.ts — preserve behavior; public exports are re-exported by ../aiModel. */
import { AiConnectionDiagnosis, AiConnectionStatus } from "./aiModelTypes";

export const CONNECTION_STATUS_KEY = "gkd-rule-studio-ai-connection-status";

export function categorizeAiError(cause: unknown): AiConnectionDiagnosis {
  const message = cause instanceof Error ? cause.message : String(cause);
  const lower = message.toLowerCase();

  if (/finish_reason=length|输出被截断|输出上限/.test(message)) {
    return {
      category: "server",
      message,
      hint: "模型输出被截断，已尝试自动提高输出上限。若仍失败，请换用输出上限更高的模型或缩短 Prompt。",
    };
  }

  if (
    /(max_tokens|max_completion_tokens)/i.test(message) &&
    /(too large|unsupported|not support|invalid|maximum|exceed|limit)/i.test(message)
  ) {
    return {
      category: "http",
      message,
      hint: "服务端拒绝了当前输出上限，已自动回退并记住该模型的上限。若仍失败，请检查模型名是否支持 Chat Completions。",
    };
  }

  if (
    /(reasoning_effort|enable_thinking|thinking_budget|thinking)/i.test(message) &&
    /(unknown|unsupported|not support|invalid|unrecognized|不允许|不支持)/i.test(message)
  ) {
    return {
      category: "http",
      message,
      hint: "服务端不接受该思考参数，已自动改为不发送思考字段并记住。可尝试把思考档位设为「跟随默认」。",
    };
  }

  // API Key 问题
  if (
    lower.includes("api key") ||
    lower.includes("apikey") ||
    lower.includes("invalid key") ||
    lower.includes("unauthorized") ||
    lower.includes("403") ||
    lower.includes("401")
  ) {
    return { category: "auth", message, hint: "API Key 无效或被拒绝，请检查是否填写正确。某些服务商需要添加 sk- 前缀。" };
  }

  // HTTP 错误（除 auth 外的 4xx/5xx）
  if (
    lower.includes("404") ||
    lower.includes("not found") ||
    lower.includes("500") ||
    lower.includes("502") ||
    lower.includes("503") ||
    lower.includes("service unavailable")
  ) {
    if (lower.includes("404") || lower.includes("not found")) {
      return { category: "http", message, hint: "接口地址不存在（HTTP 404），检查 Base URL 路径。常见问题：缺少 /v1/ 路径段。" };
    }
    return { category: "server", message, hint: "服务端返回了错误响应，请稍后重试或检查模型是否可用。" };
  }

  if (
    lower.includes("400") ||
    lower.includes("bad request") ||
    lower.includes("invalid_request_error")
  ) {
    return {
      category: "http",
      message,
      hint: "服务端拒绝了请求（HTTP 400）。上方已附响应体原文；请检查 Base URL、模型名、思考档位与账号权限。",
    };
  }

  if (lower.includes("429") || lower.includes("rate limit") || lower.includes("too many requests")) {
    return {
      category: "server",
      message,
      hint: "请求过于频繁或额度不足（HTTP 429），请稍后重试或检查账号额度。",
    };
  }

  // 超时
  if (
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    lower.includes("请求超时")
  ) {
    return { category: "network", message, hint: "请求超时，模型响应过慢或网络不稳定。可增大超时时间，或换用响应更快的模型。" };
  }

  // 网络错误
  if (
    lower.includes("network") ||
    lower.includes("econnrefused") ||
    lower.includes("econnreset") ||
    lower.includes("enotfound") ||
    lower.includes("fetch failed") ||
    lower.includes("abort") ||
    lower.includes("socket")
  ) {
    return { category: "network", message, hint: "网络连接失败，请检查设备网络和 Base URL 是否正确。若在手机上使用，确认手机能访问该地址。" };
  }

  // 解析错误
  if (
    lower.includes("parse") ||
    lower.includes("json") ||
    lower.includes("json5")
  ) {
    return { category: "parse", message, hint: "AI 返回内容格式异常，不是有效的 JSON5 规则。可在调试日志中查看原始响应，或重试生成。" };
  }

  // 多模态/图片不支持
  if (
    lower.includes("image_url") ||
    lower.includes("multimodal") ||
    lower.includes("vision") ||
    lower.includes("not support") ||
    lower.includes("unsupported")
  ) {
    return { category: "server", message, hint: "当前模型不支持图片识别（多模态），已自动降级为纯文本重试。可换用支持多模态的模型。" };
  }

  return { category: "unknown", message, hint: "未知错误，请查看调试日志获取详细信息。" };
}

export function saveConnectionStatus(status: AiConnectionStatus): void {
  try {
    localStorage.setItem(CONNECTION_STATUS_KEY, JSON.stringify(status));
  } catch {
    // 静默失败
  }
}

export function loadConnectionStatus(): AiConnectionStatus {
  try {
    const raw = localStorage.getItem(CONNECTION_STATUS_KEY);
    if (!raw) return { status: "unknown" };
    return JSON.parse(raw) as AiConnectionStatus;
  } catch {
    return { status: "unknown" };
  }
}
