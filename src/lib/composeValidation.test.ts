import { describe, expect, it } from "vitest";
import { blocksRuleCopy, isPartialValidation } from "./composeValidation";

describe("composeValidation", () => {
  it("only blocks copy for explicitly failed or invalid rules", () => {
    expect(blocksRuleCopy("satisfied")).toBe(false);
    expect(blocksRuleCopy("partial")).toBe(false);
    expect(blocksRuleCopy(undefined)).toBe(false);
    expect(blocksRuleCopy("unsatisfied")).toBe(true);
    expect(blocksRuleCopy("invalid")).toBe(true);
  });

  it("identifies partial results as a non-blocking warning", () => {
    expect(isPartialValidation("partial")).toBe(true);
    expect(isPartialValidation("satisfied")).toBe(false);
    expect(isPartialValidation("unsatisfied")).toBe(false);
    expect(isPartialValidation(undefined)).toBe(false);
  });
});
