import { describe, expect, it } from "vitest";
import {
  buildAiGenerateMessages,
  buildAiRequestPayload,
  createAiProfile,
  extractAiFinishReason,
  extractAiResponseContent,
  normalizeAiConfig,
  parseAiExtraBodyParams,
  type AiChatMessage,
} from "./aiModel";

describe("AI protocol and request controls", () => {
  it("normalizes protocol, topP and custom request params without breaking defaults", () => {
    expect(normalizeAiConfig({}).protocol).toBe("openai");
    expect(normalizeAiConfig({}).topP).toBe(1);
    const config = normalizeAiConfig({
      protocol: "anthropic",
      topP: 2,
      extraBodyJson: '{"top_k": 40}',
    });
    expect(config.protocol).toBe("anthropic");
    expect(config.topP).toBe(1);
    expect(config.extraBodyJson).toBe('{"top_k": 40}');
  });

  it("builds Anthropic native messages, auth headers, multimodal images and max_tokens", async () => {
    const messages: AiChatMessage[] = [
      { role: "system", content: "你是规则助手" },
      {
        role: "user",
        content: [
          { type: "text", text: "分析这个节点" },
          {
            type: "image_url",
            image_url: { url: "data:image/png;base64,AAAA" },
          },
        ],
      },
    ];
    const payload = await buildAiRequestPayload({
      config: normalizeAiConfig({
        protocol: "anthropic",
        baseURL: "https://api.anthropic.com/v1",
        apiKey: "sk-ant-test",
        model: "claude-sonnet-4-5",
        temperature: 0.3,
        topP: 0.8,
        maxTokens: 4096,
        maxTokensField: "max_completion_tokens",
        extraBodyJson: '{"top_k": 40}',
      }),
      messages,
    });
    expect(payload.url).toBe("https://api.anthropic.com/v1/messages");
    expect(payload.headers["x-api-key"]).toBe("sk-ant-test");
    expect(payload.headers["anthropic-version"]).toBe("2023-06-01");
    expect(payload.headers.Authorization).toBeUndefined();
    const body = JSON.parse(payload.body) as Record<string, unknown>;
    expect(body.model).toBe("claude-sonnet-4-5");
    expect(body.max_tokens).toBe(4096);
    expect(body.max_completion_tokens).toBeUndefined();
    expect(body.system).toBe("你是规则助手");
    expect(body.top_p).toBe(0.8);
    expect(body.top_k).toBe(40);
    const anthropicMessages = body.messages as Array<{ content: unknown }>;
    expect(anthropicMessages[0]!.content).toEqual([
      { type: "text", text: "分析这个节点" },
      {
        type: "image",
        source: { type: "base64", media_type: "image/png", data: "AAAA" },
      },
    ]);
  });

  it("converts Anthropic thinking budget and omits incompatible sampling fields", async () => {
    const payload = await buildAiRequestPayload({
      config: normalizeAiConfig({
        protocol: "anthropic",
        baseURL: "https://api.anthropic.com/v1",
        apiKey: "sk-ant-test",
        model: "claude-sonnet-4-5",
        thinkingLevel: "low",
        maxTokens: 4096,
      }),
      messages: [{ role: "user", content: "ping" }],
    });
    const body = JSON.parse(payload.body) as Record<string, unknown>;
    expect(body.thinking).toEqual({ type: "enabled", budget_tokens: 2048 });
    expect(body.temperature).toBeUndefined();
    expect(body.top_p).toBeUndefined();
  });

  it("keeps OpenAI-compatible payload top_p and custom params while rejecting invalid JSON", async () => {
    const payload = await buildAiRequestPayload({
      config: normalizeAiConfig({
        baseURL: "https://api.openai.com/v1",
        apiKey: "sk-test",
        model: "gpt-4.1-mini",
        topP: 0.9,
        maxTokens: 4096,
        extraBodyJson: '{"seed": 7}',
      }),
      messages: [{ role: "user", content: "ping" }],
    });
    const body = JSON.parse(payload.body) as Record<string, unknown>;
    expect(payload.url).toBe("https://api.openai.com/v1/chat/completions");
    expect(body.top_p).toBe(0.9);
    expect(body.seed).toBe(7);
    expect(body.max_tokens).toBe(4096);
    expect(() => parseAiExtraBodyParams("[1,2]")).toThrow("必须是 JSON 对象");
    expect(() => parseAiExtraBodyParams("{bad")).toThrow("不是有效 JSON");
  });

  it("extracts Anthropic text blocks and stop_reason", () => {
    expect(
      extractAiResponseContent({
        content: [
          { type: "thinking", thinking: "内部推理" },
          { type: "text", text: "candidates: []" },
        ],
      }),
    ).toBe("candidates: []");
    expect(extractAiFinishReason({ stop_reason: "max_tokens" })).toBe("length");
    expect(extractAiFinishReason({ stop_reason: "end_turn" })).toBe("end_turn");
  });

  it("injects official rule controls and failure diagnosis into AI messages", () => {
    const messages = buildAiGenerateMessages({
      mode: "single",
      prompt: "测试快照",
    });
    expect(messages[0]!.content).toContain("priorityTime");
    expect(messages[0]!.content).toContain("非法与无效");
    expect(messages[0]!.content).toContain("安全可点击层");
  });

  it("keeps profile construction valid with the new optional fields", () => {
    const profile = createAiProfile({
      baseURL: "https://api.anthropic.com/v1",
      protocol: "anthropic",
    });
    expect(profile.config.protocol).toBe("anthropic");
  });
});
