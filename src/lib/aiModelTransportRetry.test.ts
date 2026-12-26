import { describe, expect, it } from "vitest";
import { isTransientNetworkError } from "./aiModelTransport";

describe("isTransientNetworkError", () => {
  it("recognizes explicit HTTP 5xx failures", () => {
    expect(isTransientNetworkError(new Error("模型请求失败 503: 服务繁忙"))).toBe(true);
    expect(isTransientNetworkError(new Error("Android 网络请求失败（HTTP 502）"))).toBe(true);
  });

  it("does not retry ordinary text that merely contains a 5xx number", () => {
    expect(isTransientNetworkError(new Error("返回 500 字结果"))).toBe(false);
    expect(isTransientNetworkError(new Error("token 503"))).toBe(false);
  });
});
