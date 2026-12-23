import { describe, expect, it } from "vitest";
import {
  formatCandidateAction,
  formatScoreNote,
  humanStrategyDesc,
  humanStrategyTitle,
  reconcileActivity,
  riskLabel,
  sameRegionLabel,
  shortActivity,
} from "./candidateText";
import type { ParsedGkdSnapshot } from "../../types/gkdSnapshot";
import type { RuleSettings, SelectorCandidate } from "../../types/ruleDraft";

function candidate(overrides: Partial<SelectorCandidate> = {}): SelectorCandidate {
  return {
    debugReasons: [],
    risk: {
      level: "low",
      penaltyScore: -12,
      positiveScore: 128,
      finalScore: 88,
      items: [],
    },
    riskNotes: [],
    validation: { hitCount: 1 },
    actionPlan: { action: "click", rankAdjustment: 14 },
    rule: { action: "click" },
    strategyName: "ambiguousTargetNarrowing",
    ...overrides,
  } as SelectorCandidate;
}

describe("candidateText", () => {
  it("formats risk, strategy and score text without UI dependencies", () => {
    const item = candidate();
    expect(riskLabel("low")).toBe("低风险");
    expect(riskLabel("medium")).toBe("中风险");
    expect(riskLabel("high")).toBe("高风险");
    expect(humanStrategyTitle("ambiguousTargetNarrowing")).toBe("多命中自动收窄");
    expect(humanStrategyDesc(item)).toContain("当前快照唯一命中");
    expect(formatScoreNote(item)).toContain("评分 = min(100, 基础分和加分 128) -12 = 88");
    expect(formatScoreNote(item)).toContain("执行策略排序 +14");
  });

  it("preserves same-region and activity labels", () => {
    const item = candidate({ debugReasons: ["同框节点 #12"] });
    expect(sameRegionLabel(item)).toBe("同框候选：#12");
    expect(sameRegionLabel(candidate())).toBeNull();
    expect(shortActivity("com.example.ui.MainActivity")).toBe("ui.MainActivity");
    expect(shortActivity(null)).toBe("未知页面");
  });

  it("describes click and swipe candidate actions", () => {
    expect(formatCandidateAction(candidate())).toContain("action=click");
    const swipe = candidate({
      actionPlan: {
        action: "swipe",
        swipeArg: { start: { x: 100, y: 200 }, end: { x: 100, y: 500 }, duration: 300 },
        rankAdjustment: 0, riskNotes: [], debugAdvice: [],
      },
      rule: { action: "swipe" } as SelectorCandidate["rule"],
    });
    expect(formatCandidateAction(swipe)).toContain("滑动");
    expect(formatCandidateAction(swipe)).not.toContain("delay=");
  });

  it("reconciles activity only when the previous snapshot still owns it", () => {
    const current = { activityIds: "com.example/.OldActivity" } as RuleSettings;
    const previous = { activityId: "com.example/.OldActivity" } as ParsedGkdSnapshot;
    const next = { activityId: "com.example/.NewActivity" } as ParsedGkdSnapshot;
    expect(reconcileActivity(current, previous, next).activityIds).toBe("com.example/.NewActivity");
    expect(reconcileActivity(current, null, next)).toBe(current);
  });
});
