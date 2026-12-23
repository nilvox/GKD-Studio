/** Split from aiModel.ts — preserve behavior; public exports are re-exported by ../aiModel. */
import { AiChatMessage, AiChatMessageContent, AiMaxTokensField, AiModelConfig, AiProtocol, AiThinkingLevel } from "./aiModelTypes";
import { isRecord } from "./aiModelUtils";
import { aiMessageTextContent } from "./aiModelPrompts";

export const ZERO_WIDTH_PATTERN = /[\u200B-\u200D\u2060\uFEFF]/g;

export function normalizeUrlCharacters(value: string): string {
  return value
    .replace(ZERO_WIDTH_PATTERN, "")
    .replace(/[\uFF01-\uFF5E]/g, (char) =>
      String.fromCharCode(char.charCodeAt(0) - 0xfee0),
    )
    .replace(/\u3000/g, " ")
    .trim();
}

export function collapseDuplicateVersionSegments(path: string): string {
  return path.replace(/\/+(v\d+(?:beta)?)(?:\/+\1)+(?=\/|$)/gi, "/$1");
}

export const VENDOR_BASE_PATHS: ReadonlyArray<{
  matches: (host: string) => boolean;
  path: string;
}> = [
  {
    matches: (host) => host === "open.bigmodel.cn",
    path: "/api/paas/v4",
  },
  {
    matches: (host) => host.endsWith(".volces.com") || host === "volces.com",
    path: "/api/v3",
  },
  {
    matches: (host) => host === "dashscope.aliyuncs.com",
    path: "/compatible-mode/v1",
  },
  {
    matches: (host) => host === "generativelanguage.googleapis.com",
    path: "/v1beta/openai",
  },
  {
    matches: (host) => host === "openrouter.ai" || host.endsWith(".openrouter.ai"),
    path: "/api/v1",
  },
  {
    matches: (host) => host === "api.groq.com",
    path: "/openai/v1",
  },
  {
    matches: (host) => host === "api.fireworks.ai",
    path: "/inference/v1",
  },
  {
    matches: (host) => host === "api.perplexity.ai",
    path: "",
  },
  {
    matches: (host) =>
      host === "api.openai.com" ||
      host === "api.deepseek.com" ||
      host === "api.moonshot.cn" ||
      host === "api.siliconflow.cn" ||
      host === "api.mistral.ai" ||
      host === "api.x.ai" ||
      host === "api.together.xyz",
    path: "/v1",
  },
];

/**
 * 清洗用户粘贴的 Base URL：全角/零宽字符、重复版本段、常见厂商默认路径。
 * 返回不带尾部斜杠、也不带 /chat/completions 的 Base URL。
 */
export function normalizeAiBaseUrl(baseURL: string): string {
  return normalizeAiBaseUrlForProtocol(baseURL, "openai");
}

export function normalizeAiBaseUrlForProtocol(
  baseURL: string,
  protocol: AiProtocol,
): string {
  let value = normalizeUrlCharacters(baseURL);
  if (!value) return "";
  if (
    /^[a-z][a-z0-9+.-]*:\/\//i.test(value) &&
    !/^https?:\/\//i.test(value)
  ) {
    throw new Error("Base URL 仅支持 http(s) 协议");
  }
  if (!/^https?:\/\//i.test(value)) {
    const hostPart = value.startsWith("[")
      ? value.slice(1, value.indexOf("]"))
      : (value.split(/[/:?#]/)[0] ?? "");
    const isLocalHost =
      /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|::1)$/i.test(hostPart);
    value = `${isLocalHost ? "http" : "https"}://${value}`;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Base URL 格式不正确，请填写完整的 http(s) 地址");
  }

  const host = url.hostname.toLowerCase();
  let path = collapseDuplicateVersionSegments(
    url.pathname.replace(/\/{2,}/g, "/").replace(/\/+$/g, ""),
  );

  if (
    protocol === "openai" &&
    (host === "api.anthropic.com" ||
      /(^|\/)anthropic(\/|$)/i.test(path) ||
      /\/messages$/i.test(path))
  ) {
    throw new Error(
      "检测到 Anthropic 原生接口路径（/messages 或 /anthropic）。本工具仅支持 OpenAI 兼容的 /chat/completions，请改填 .../v1 或服务商的 compatible-mode 地址。",
    );
  }
  if (/\/responses$/i.test(path)) {
    throw new Error(
      "检测到 OpenAI Responses 端点（/responses）。请把 Base URL 改为 .../v1，本工具使用 /chat/completions。",
    );
  }

  if (!path) {
    path = "/";
  }

  if (protocol === "anthropic") {
    if (path === "/") path = "/v1";
  } else if (!/\/chat\/completions$/i.test(path)) {
    const vendor = VENDOR_BASE_PATHS.find((item) => item.matches(host));
    if (vendor) {
      if (path === "/") {
        path = vendor.path || "/";
      } else if (
        vendor.path &&
        /^\/(?:v\d+(?:beta)?|api|openai|compatible-mode)$/i.test(path)
      ) {
        path = vendor.path;
      }
    } else if (path === "/") {
      path = "/v1";
    }
  }

  path = collapseDuplicateVersionSegments(path);
  url.pathname = path;
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/+$/g, "");
}

export function buildChatCompletionsUrl(baseURL: string): string {
  const normalized = normalizeAiBaseUrl(baseURL);
  if (!normalized) return "";
  if (/\/chat\/completions$/i.test(normalized)) return normalized;
  return `${normalized}/chat/completions`;
}

export function buildAnthropicMessagesUrl(baseURL: string): string {
  const normalized = normalizeAiBaseUrlForProtocol(baseURL, "anthropic");
  if (!normalized) return "";
  if (/\/messages$/i.test(normalized)) return normalized;
  return `${normalized}/messages`;
}

export function buildAiRequestUrl(
  config: Pick<AiModelConfig, "baseURL" | "protocol">,
): string {
  if (config.protocol === "anthropic") {
    return buildAnthropicMessagesUrl(config.baseURL);
  }
  return buildChatCompletionsUrl(config.baseURL);
}

export function buildAiModelsUrlForConfig(
  config: Pick<AiModelConfig, "baseURL" | "protocol">,
): string {
  if (config.protocol === "anthropic") {
    const messagesUrl = buildAnthropicMessagesUrl(config.baseURL);
    return messagesUrl.replace(/\/messages$/i, "/models");
  }
  return buildAiModelsUrl(config.baseURL);
}

export function buildAiModelsUrl(baseURL: string): string {
  const chatUrl = buildChatCompletionsUrl(baseURL);
  if (!chatUrl) return "";
  return chatUrl.replace(/\/chat\/completions$/i, "/models");
}

/** 自定义请求参数必须是 JSON 对象，避免把字符串/数组悄悄合并进请求体。 */
export function parseAiExtraBodyParams(raw: string | undefined): Record<string, unknown> {
  const text = raw?.trim() ?? "";
  if (!text) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new Error("自定义请求参数不是有效 JSON，请填写完整 JSON 对象");
  }
  if (!isRecord(parsed) || Array.isArray(parsed)) {
    throw new Error("自定义请求参数必须是 JSON 对象，例如 {\"top_k\": 40}");
  }
  return parsed;
}

export function buildAiRequestHeaders(config: AiModelConfig): Record<string, string> {
  if (config.protocol === "anthropic") {
    return {
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
      "Content-Type": "application/json",
      Accept: "application/json",
    };
  }
  return {
    Authorization: `Bearer ${config.apiKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

export function anthropicImageBlock(url: string): Record<string, unknown> {
  const dataUrl = /^data:([^;,]+);base64,([\s\S]+)$/i.exec(url.trim());
  if (dataUrl) {
    return {
      type: "image",
      source: {
        type: "base64",
        media_type: dataUrl[1],
        data: dataUrl[2],
      },
    };
  }
  return { type: "image", source: { type: "url", url } };
}

export function toAnthropicContent(
  content: AiChatMessageContent,
): string | Array<Record<string, unknown>> {
  if (typeof content === "string") return content;
  const blocks = content.flatMap((part) => {
    if (part.type === "text") return [{ type: "text", text: part.text }];
    return [anthropicImageBlock(part.image_url.url)];
  });
  if (blocks.every((block) => block.type === "text")) {
    return blocks.map((block) => String(block.text)).join("\n");
  }
  return blocks;
}

export function mergeAnthropicContent(
  previous: string | Array<Record<string, unknown>>,
  next: string | Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  const asBlocks = (value: string | Array<Record<string, unknown>>) =>
    typeof value === "string" ? [{ type: "text", text: value }] : value;
  return [...asBlocks(previous), ...asBlocks(next)];
}

export function buildAnthropicMessages(messages: AiChatMessage[]): {
  system: string;
  messages: Array<{
    role: "user" | "assistant";
    content: string | Array<Record<string, unknown>>;
  }>;
} {
  const systemParts: string[] = [];
  const converted: Array<{
    role: "user" | "assistant";
    content: string | Array<Record<string, unknown>>;
  }> = [];
  for (const message of messages) {
    if (message.role === "system") {
      const text = aiMessageTextContent(message.content).trim();
      if (text) systemParts.push(text);
      continue;
    }
    const role = message.role === "assistant" ? "assistant" : "user";
    const content = toAnthropicContent(message.content);
    const last = converted[converted.length - 1];
    if (last && last.role === role) {
      last.content = mergeAnthropicContent(last.content, content);
    } else {
      converted.push({ role, content });
    }
  }
  return { system: systemParts.join("\n\n"), messages: converted };
}

export function buildAiThinkingParamsForConfig(
  config: AiModelConfig,
): Record<string, unknown> {
  if ((config.protocol ?? "openai") === "anthropic") {
    if (
      config.thinkingLevel === "none" ||
      config.thinkingLevel === "off" ||
      !config.thinkingLevel
    ) {
      return {};
    }
    const budget =
      config.thinkingLevel === "low"
        ? 2048
        : config.thinkingLevel === "medium"
          ? 4096
          : 8192;
    return { thinking: { type: "enabled", budget_tokens: budget } };
  }
  return buildAiThinkingParams(config.model, config.thinkingLevel);
}

export function buildAiRequestBody(
  normalized: AiModelConfig,
  messages: AiChatMessage[],
  options: {
    maxTokens: number;
    maxTokensField: Exclude<AiMaxTokensField, "auto">;
    thinkingParams: Record<string, unknown>;
    includeExtraBody?: boolean;
  },
): Record<string, unknown> {
  const extraParams =
    options.includeExtraBody === false
      ? {}
      : parseAiExtraBodyParams(normalized.extraBodyJson);
  if ((normalized.protocol ?? "openai") === "anthropic") {
    const converted = buildAnthropicMessages(messages);
    const body: Record<string, unknown> = {
      model: normalized.model,
      max_tokens: options.maxTokens,
      messages: converted.messages,
    };
    if (converted.system) body.system = converted.system;
    const thinkingEnabled =
      (isRecord(options.thinkingParams.thinking) &&
        options.thinkingParams.thinking.type === "enabled") ||
      (isRecord(extraParams.thinking) && extraParams.thinking.type === "enabled");
    if (!thinkingEnabled) {
      body.temperature = Math.min(1, Math.max(0, normalized.temperature));
      if (normalized.topP !== undefined && normalized.topP !== 1) {
        body.top_p = normalized.topP;
      }
    }
    if (Object.keys(options.thinkingParams).length > 0) {
      Object.assign(body, options.thinkingParams);
    }
    Object.assign(body, extraParams);
    if (isRecord(body.thinking) && body.thinking.type === "enabled") {
      const rawBudget = body.thinking.budget_tokens;
      const requested =
        typeof rawBudget === "number" && Number.isFinite(rawBudget)
          ? rawBudget
          : 4096;
      if (options.maxTokens > 1024) {
        body.thinking = {
          ...body.thinking,
          budget_tokens: Math.max(
            1024,
            Math.min(Math.round(requested), options.maxTokens - 1024),
          ),
        };
      } else {
        delete body.thinking;
      }
    }
    return body;
  }

  const body: Record<string, unknown> = {
    model: normalized.model,
    temperature: normalized.temperature,
    [options.maxTokensField]: options.maxTokens,
    messages,
  };
  if (normalized.topP !== undefined && normalized.topP !== 1) {
    body.top_p = normalized.topP;
  }
  if (Object.keys(options.thinkingParams).length > 0) {
    Object.assign(body, options.thinkingParams);
  }
  if (typeof body.thinking_budget === "number") {
    body.thinking_budget = Math.min(
      body.thinking_budget,
      Math.max(256, Math.floor(options.maxTokens / 2)),
    );
  }
  Object.assign(body, extraParams);
  return body;
}

export type AiThinkingFamily =
  | "openai-reasoning"
  | "gemini"
  | "qwen"
  | "glm"
  | "unknown";

export const AI_THINKING_PARAM_KEYS = [
  "reasoning_effort",
  "thinking",
  "enable_thinking",
  "thinking_budget",
] as const;

export function detectAiThinkingFamily(model: string): AiThinkingFamily {
  const value = model.trim().toLowerCase();
  if (!value) return "unknown";
  if (/(^|[/:_-])(o1|o3|o4)(?:$|[-.])|gpt-5|gpt-6/.test(value)) {
    return "openai-reasoning";
  }
  if (/gemini-(?:2\.5|3|4)|gemini-(?:pro|flash)/.test(value)) {
    return "gemini";
  }
  if (/qwen(?:3|-3)|qwq|qvq/.test(value)) {
    return "qwen";
  }
  if (/glm-(?:4\.[5-9]|[5-9])|chatglm/.test(value)) {
    return "glm";
  }
  return "unknown";
}

/**
 * 只对高置信度模型家族翻译思考档位；未知模型不发送额外字段，避免 400。
 */
export function buildAiThinkingParams(
  model: string,
  level: AiThinkingLevel,
): Record<string, unknown> {
  if (level === "none") return {};
  const family = detectAiThinkingFamily(model);
  switch (family) {
    case "openai-reasoning":
      return { reasoning_effort: level === "off" ? "minimal" : level };
    case "gemini":
      return { reasoning_effort: level === "off" ? "none" : level };
    case "qwen":
      if (level === "off") return { enable_thinking: false };
      return {
        enable_thinking: true,
        thinking_budget:
          level === "low" ? 1024 : level === "medium" ? 4096 : 8192,
      };
    case "glm":
      return { thinking: { type: level === "off" ? "disabled" : "enabled" } };
    default:
      return {};
  }
}

export function resolveAiMaxTokensField(
  config: AiModelConfig,
): Exclude<AiMaxTokensField, "auto"> {
  if ((config.protocol ?? "openai") === "anthropic") {
    return "max_tokens";
  }
  if (
    config.maxTokensField === "max_tokens" ||
    config.maxTokensField === "max_completion_tokens"
  ) {
    return config.maxTokensField;
  }
  return detectAiThinkingFamily(config.model) === "openai-reasoning"
    ? "max_completion_tokens"
    : "max_tokens";
}

export function maskApiKey(apiKey: string): string {
  const value = apiKey.trim();
  if (!value) return "";
  if (value.length <= 8) return "****";
  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}
