import { afterEach, describe, expect, it, vi } from "vitest";
import { copyTextToClipboard } from "./clipboard";

describe("clipboard helper", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the Android WebView bridge when available", async () => {
    const copyToClipboard = vi.fn(() => true);
    vi.stubGlobal("window", {
      GkdAndroidBridge: {
        copyToClipboard,
      },
    });

    await copyTextToClipboard("hello");

    expect(copyToClipboard).toHaveBeenCalledWith("hello");
  });

  it("falls back when the Android WebView bridge reports failure", async () => {
    const copyToClipboard = vi.fn(() => false);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("window", { GkdAndroidBridge: { copyToClipboard } });
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    await copyTextToClipboard("hello");

    expect(copyToClipboard).toHaveBeenCalledWith("hello");
    expect(writeText).toHaveBeenCalledWith("hello");
  });

  it("throws when every clipboard path fails", async () => {
    vi.stubGlobal("window", { GkdAndroidBridge: { copyToClipboard: vi.fn(() => false) } });
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });

    await expect(copyTextToClipboard("hello")).rejects.toThrow("复制失败");
  });

  it("falls back to navigator clipboard outside Android WebView", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", {
      clipboard: {
        writeText,
      },
    });

    await copyTextToClipboard("hello");

    expect(writeText).toHaveBeenCalledWith("hello");
  });
});
