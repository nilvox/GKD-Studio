/** Split from aiModel.ts — preserve behavior; public exports are re-exported by ../aiModel. */
import type { AppRuleDraft, GkdSwipeArg } from "../types/ruleDraft";
import type { AiRuleCandidate } from "../types/aiRuleCandidate";
import type { AiMode } from "../types/aiMode";
import type { AiFeedbackResult } from "../types/aiFeedback";
import { type AuthoringFeedbackCategory } from "./authoringFeedback";

export type AiProtocol = "openai" | "anthropic";

export const AI_PROTOCOL_OPTIONS: ReadonlyArray<{
  value: AiProtocol;
  label: string;
}> = [
  { value: "openai", label: "OpenAI 兼容（/chat/completions）" },
  { value: "anthropic", label: "Anthropic 原生（/messages）" },
];

/** 思考档位：none 跟随服务端不主动发送，off 显式关闭，其余为强度。 */
export type AiThinkingLevel = "none" | "off" | "low" | "medium" | "high";

export const AI_THINKING_LEVEL_OPTIONS: ReadonlyArray<{
  value: AiThinkingLevel;
  label: string;
}> = [
  { value: "none", label: "跟随默认（不发送）" },
  { value: "off", label: "关闭思考" },
  { value: "low", label: "低" },
  { value: "medium", label: "中" },
  { value: "high", label: "高" },
];

export type AiMaxTokensField =
  | "auto"
  | "max_tokens"
  | "max_completion_tokens";

export interface AiModelConfig {
  /** 请求协议：默认 OpenAI 兼容；Anthropic 使用原生 /messages。 */
  protocol?: AiProtocol;
  baseURL: string;
  apiKey: string;
  model: string;
  temperature: number;
  /** 采样参数 top_p，范围 0-1；默认 1 时不发送，避免改变既有请求。 */
  topP?: number;
  /** 自定义请求参数 JSON（必须是对象），在标准字段之后合并进请求体。 */
  extraBodyJson?: string;
  timeoutMs: number;
  supportsMultimodal: boolean;
  thinkingLevel: AiThinkingLevel;
  /** 当前输出上限；遇 finish_reason=length 时尝试翻倍。 */
  maxTokens: number;
  /** 服务端拒收后学到的上限；0 表示尚未学到。 */
  maxTokensCeiling: number;
  /** 输出上限字段名；auto 按模型家族选择。 */
  maxTokensField: AiMaxTokensField;
  /** 服务端拒收思考参数后置为 true，后续请求不再发送思考字段。 */
  thinkingUnsupported: boolean;
}

export interface AiModelProfile {
  id: string;
  name: string;
  config: AiModelConfig;
}

export interface AiModelProfileStore {
  activeId: string;
  profiles: AiModelProfile[];
}

export interface AiChatMessage {
  role: "system" | "user" | "assistant";
  content: AiChatMessageContent;
}

export type AiChatMessageContent =
  | string
  | Array<
      | {
          type: "text";
          text: string;
        }
      | {
          type: "image_url";
          image_url: {
            url: string;
          };
        }
    >;

export type AppRuleGroup = AppRuleDraft["groups"][number];

export interface CandidateSwipeSummary {
  action: string;
  swipeArg: GkdSwipeArg;
  actionCd: number | null;
  actionDelay: number | null;
}

/** AI 供应商连接状态 */
export type AiConnectionStatus =
  | { status: "unknown" }
  | { status: "testing" }
  | { status: "connected"; lastTested: number }
  | { status: "failed"; error: string; category: AiErrorCategory; lastTested: number };

export type AiErrorCategory =
  | "network"
  | "http"
  | "auth"
  | "parse"
  | "server"
  | "unknown";

export interface AiConnectionDiagnosis {
  category: AiErrorCategory;
  message: string;
  hint: string;
}

export interface BuildAiGenerateMessagesInput {
  mode: AiMode;
  prompt: string;
  imageUrl?: string;
  /** false 时跳过 compactPromptForAi 的行数/字符限制；仅用于全树实验。 */
  compactPrompt?: boolean;
}

export interface BuildAiFeedbackMessagesInput {
  mode: AiMode;
  originalPrompt: string;
  candidate: AiRuleCandidate;
  result: AiFeedbackResult | "flow-note";
  category?: AuthoringFeedbackCategory;
  note: string;
  imageUrl?: string;
  snapshotId?: number | string;
  appId?: string;
  staticValidation?: "unsatisfied" | "partial" | "satisfied" | "unknown";
  diagnostics?: string[];
  limitations?: string[];
  knownLimitations?: string[];
}

export interface AiCandidateFeedback {
  candidate: AiRuleCandidate;
  result: Exclude<AiFeedbackResult, "success"> | "flow-note";
  /** 精确分类；提供时优先于 legacy result，result 仅保留兼容。 */
  category?: AuthoringFeedbackCategory;
  note: string;
  snapshotId?: number | string;
  appId?: string;
  staticValidation?: "unsatisfied" | "partial" | "satisfied" | "unknown";
  diagnostics?: string[];
  knownLimitations?: string[];
}

export interface AiFeedbackHistoryItem {
  candidateId: string;
  title: string;
  result: string;
  note: string;
  selectors?: string[];
  /** 滑动候选回传：动作、完整 swipeArg（紧凑 JSON）、防连滑参数，便于下一轮精准调参。 */
  action?: string;
  swipeArg?: GkdSwipeArg;
  actionCd?: number;
  actionDelay?: number;
}

export interface AiFeedbackHistoryRound {
  at: number;
  note: string;
  generation?: number;
  items?: AiFeedbackHistoryItem[];
}

export interface BuildAiBatchFeedbackMessagesInput {
  mode: AiMode;
  originalPrompt: string;
  feedbacks: AiCandidateFeedback[];
  imageUrl?: string;
  feedbackHistory?: AiFeedbackHistoryRound[];
}

export interface RequestAiCandidatesInput {
  config: AiModelConfig;
  messages: AiChatMessage[];
  onDebugLog?: (line: string) => void;
  /** 仅在请求成功后才回调，用于把自愈后的参数写回对应模型配置。 */
  onConfigAdjusted?: (patch: Partial<AiModelConfig>) => void;
}

export interface AiRequestPayload {
  url: string;
  body: string;
  headers: Record<string, string>;
  timeoutMs: number;
  promptChars: number;
  bodyChars: number;
}

export interface AiTokenUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface AiRequestResult {
  candidates: AiRuleCandidate[];
  content: string;
  usage: AiTokenUsage | null;
  elapsedMs: number;
  promptChars: number;
  responseChars: number;
}

export class AiCandidateParseError extends Error {
  readonly content: string;
  readonly usage: AiTokenUsage | null;
  readonly elapsedMs: number;
  readonly promptChars: number;

  constructor(
    message: string,
    details: {
      content: string;
      usage: AiTokenUsage | null;
      elapsedMs: number;
      promptChars: number;
    },
  ) {
    super(message);
    this.name = "AiCandidateParseError";
    this.content = details.content;
    this.usage = details.usage;
    this.elapsedMs = details.elapsedMs;
    this.promptChars = details.promptChars;
  }
}

export interface ChatCompletionResponse {
  choices?: Array<{
    finish_reason?: string;
    message?: {
      content?: string;
      reasoning_content?: string;
    };
    text?: string;
  }>;
  output_text?: string;
  content?: string;
  error?:
    | string
    | {
        message?: string;
        code?: string | number;
        type?: string;
        param?: string;
        detail?: string;
        error?: string;
      };
  message?: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    input_tokens?: number;
    output_tokens?: number;
  };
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
