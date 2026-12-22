import { describe, expect, it } from "vitest";
import type {
  NodePickResult,
  ParsedGkdSnapshot,
} from "../../types/gkdSnapshot";
import type { SelectorCandidate } from "../../types/ruleDraft";
import {
  controlKeyForPick,
  formatCompactContext,
  formatSnapshotAppName,
  pointFromControlKey,
  selectorDisplayIndex,
} from "./snapshot";
import { composeSwipeFromGkd } from "./swipe";

const snapshot = {
  id: 7,
  screenWidth: 1080,
  screenHeight: 2400,
  appInfo: { name: "示例应用" },
} as unknown as ParsedGkdSnapshot;

describe("androidLite snapshot helpers", () => {
  it("formats app and node labels with stable fallbacks", () => {
    expect(formatSnapshotAppName(snapshot)).toBe("示例应用");
    expect(formatSnapshotAppName({} as ParsedGkdSnapshot)).toBe("未知应用");
    expect(formatCompactContext({ appName: "  示例应用  ", nodeId: 12 })).toEqual({
      appName: "示例应用",
      nodeLabel: "节点 #12",
    });
    expect(formatCompactContext({})).toEqual({
      appName: "未知应用",
      nodeLabel: "节点 -",
    });
  });

  it("builds a stable pick key and round-trips its center point", () => {
    const pick = {
      pickedNode: {
        id: 3,
        attr: { id: "title", vid: "", left: 10, top: 20, right: 30, bottom: 40 },
      },
    } as unknown as NodePickResult;
    const key = controlKeyForPick(snapshot, pick);
    expect(key).toBe("7|3|title||10,20,30,40");
    expect(pointFromControlKey(key)).toEqual({ x: 20, y: 30 });
    expect(pointFromControlKey("broken")).toBeNull();
  });

  it("maps candidate ids to one-based display indices", () => {
    const candidates = [
      { id: "a" },
      { id: "b" },
    ] as SelectorCandidate[];
    expect(selectorDisplayIndex(candidates, candidates[1])).toBe(2);
    expect(
      selectorDisplayIndex(candidates, { id: "missing" } as SelectorCandidate),
    ).toBe(1);
  });
});

describe("composeSwipeFromGkd", () => {
  it("converts an absolute upward swipe into direction, distance and duration", () => {
    expect(
      composeSwipeFromGkd(
        {
          start: { x: 540, y: 1728 },
          end: { x: 540, y: 672 },
          duration: 300,
        },
        snapshot,
      ),
    ).toEqual({ direction: "up", distancePercent: 44, duration: 300 });
  });

  it("keeps the conservative fallback for unparseable coordinates", () => {
    expect(
      composeSwipeFromGkd(
        {
          start: { x: "not-an-expression", y: 1 },
          end: { x: 1, y: 1 },
          duration: Number.NaN,
        },
        snapshot,
      ),
    ).toEqual({ direction: "up", distancePercent: 60, duration: 280 });
  });
});
