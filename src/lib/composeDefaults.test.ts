import { describe, expect, it } from "vitest";
import { createBackStep } from "./ruleComposer";
import { applyComposeDefaults, extractComposeDefaults } from "./composeDefaults";
import type { ComposeStep } from "../types/ruleComposer";

describe("compose defaults", () => {
  it("keeps the remembered action and timing values for a new step", () => {
    const previous: ComposeStep = {
      ...createBackStep("test-step"),
      action: "swipe",
      actionDelay: 420,
      actionCd: 1800,
      matchTime: 5000,
    };
    const next = applyComposeDefaults(
      { ...createBackStep("next-step"), action: "click", actionDelay: null },
      extractComposeDefaults(previous),
    );
    expect(next.action).toBe("swipe");
    expect(next.actionDelay).toBe(420);
    expect(next.actionCd).toBe(1800);
    expect(next.matchTime).toBe(5000);
  });

  it("does not write snapshot-specific fields into the remembered defaults", () => {
    const defaults = extractComposeDefaults({
      ...createBackStep("s"),
      action: "click",
      matchesOverride: ["[text=\"x\"]"],
      activityIds: ["com.example/.Main"],
    });
    expect(defaults).not.toHaveProperty("matchesOverride");
    expect(defaults).not.toHaveProperty("activityIds");
  });
});
