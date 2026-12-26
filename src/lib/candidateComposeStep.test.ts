import { describe, expect, it } from "vitest";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { SelectorCandidate } from "../types/ruleDraft";
import { createCandidateComposeStep } from "./candidateComposeStep";

function makeSnapshot(): ParsedGkdSnapshot {
  const node: NormalizedSnapshotNode = {
    id: 1,
    pid: -1,
    idQf: null,
    textQf: null,
    children: [],
    attr: {
      id: "com.demo:id/ok",
      vid: "ok",
      name: "android.widget.Button",
      text: "确定",
      desc: null,
      clickable: true,
      focusable: true,
      checkable: false,
      checked: false,
      editable: false,
      longClickable: false,
      visibleToUser: true,
      left: 0,
      top: 0,
      right: 100,
      bottom: 50,
      width: 100,
      height: 50,
      childCount: 0,
      index: 0,
      depth: 0,
    },
  };
  return {
    id: 1,
    appId: "com.demo",
    activityId: "com.demo.MainActivity",
    screenWidth: 400,
    screenHeight: 800,
    isLandscape: false,
    nodes: [node],
    nodeById: new Map([[node.id, node]]),
    screenshotUrl: "",
    sourceName: "test",
  };
}

function makeCandidate(): SelectorCandidate {
  return {
    id: "candidate-1",
    strategyName: "exactId",
    title: "点击确定",
    plan: { kind: "single", target: { typeName: "android.widget.Button", conditions: [] } } as unknown as SelectorCandidate["plan"],
    actionPlan: {} as SelectorCandidate["actionPlan"],
    groupName: "demo",
    baseScore: 90,
    validation: { hitCount: 1, clickNodes: [], supportNodes: [], status: "satisfied" },
    risk: {} as SelectorCandidate["risk"],
    riskNotes: [],
    debugAdvice: [],
    debugReasons: [],
    rule: {
      key: 0,
      name: "点击确定",
      matches: ['[id="com.demo:id/ok"]'],
      action: "swipe",
      actionDelay: 180,
      actionCd: 600,
      actionMaximum: 2,
      matchTime: 5000,
      resetMatch: "activity",
      matchRoot: true,
      fastQuery: false,
      activityIds: "com.demo/.MainActivity",
      swipeArg: {
        start: { x: 200, y: 600 },
        end: { x: 200, y: 200 },
        duration: 300,
      },
    },
  };
}

describe("candidateComposeStep", () => {
  it("keeps candidate selectors and action fields without applying manual defaults", () => {
    const step = createCandidateComposeStep(makeSnapshot(), makeCandidate(), 1, "step-1");
    expect(step).not.toBeNull();
    if (!step) return;
    expect(step.selectorForm).toBe("full");
    expect(step.contextMode).toBe("target");
    expect(step.matchesOverride).toEqual(['[id="com.demo:id/ok"]']);
    expect(step.action).toBe("swipe");
    expect(step.actionDelay).toBe(180);
    expect(step.actionCd).toBe(600);
    expect(step.actionMaximum).toBe(2);
    expect(step.matchTime).toBe(5000);
    expect(step.resetMatch).toBe("activity");
    expect(step.matchRoot).toBe(true);
    expect(step.fastQuery).toBe(false);
    expect(step.activityIds).toEqual(["com.demo/.MainActivity"]);
    expect(step.swipeArgOverride).toEqual({
      start: { x: 200, y: 600 },
      end: { x: 200, y: 200 },
      duration: 300,
    });
  });
});
