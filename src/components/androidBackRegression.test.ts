import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("Android back ordering regressions", () => {
  it("dismisses the topmost select sheet before closing the compose panel", () => {
    const source = read("./android/createShellActions.ts");
    const start = source.indexOf("function backHome");
    const end = source.indexOf("function releaseFeedbackSnapshotUrl", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const body = source.slice(start, end);
    const sheetDismiss = body.indexOf("sheetSelectRef.current?.dismiss()");
    const composeClose = body.indexOf("if (composePanel)");
    expect(sheetDismiss).toBeGreaterThan(-1);
    expect(composeClose).toBeGreaterThan(-1);
    expect(sheetDismiss).toBeLessThan(composeClose);
  });

  it("routes browser-history back through the same top-overlay path", () => {
    const source = read("./useAndroidLiteEffects.ts");
    expect(source).toContain("overlayOpenRef.current ||");
    expect(source).toContain("window.__GkdAndroidBack?.();");
  });
});
