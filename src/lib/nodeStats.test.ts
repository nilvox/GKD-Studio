import { describe, expect, it } from "vitest";
import type { RawGkdSnapshot, RawSnapshotNode, SnapshotNodeAttr } from "../types/gkdSnapshot";
import { normalizeSnapshot } from "./snapshotNormalize";
import { getSnapshotNodeStats } from "./nodeStats";

function attr(overrides: Partial<SnapshotNodeAttr> = {}): SnapshotNodeAttr {
  return {
    id: null,
    vid: null,
    name: "android.widget.TextView",
    text: null,
    desc: null,
    clickable: false,
    focusable: false,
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
    ...overrides,
  };
}

function raw(nodes: RawSnapshotNode[]): RawGkdSnapshot {
  return {
    id: 1,
    appId: "com.demo",
    activityId: "com.demo.MainActivity",
    screenWidth: 400,
    screenHeight: 800,
    isLandscape: false,
    nodes,
  };
}

describe("node stats and nullAttr normalization", () => {
  it("counts total, visible, clickable, interactive, missingAttr and zeroSize", () => {
    const snapshot = normalizeSnapshot(raw([
      { id: 1, pid: -1, idQf: null, textQf: null, attr: attr({ clickable: true }) },
      { id: 2, pid: 1, idQf: null, textQf: null, attr: attr({ longClickable: true, visibleToUser: false }) },
      { id: 3, pid: 1, idQf: null, textQf: null, attr: attr({ width: 0, height: 0, right: 0, bottom: 0 }) },
      { id: 4, pid: 1, idQf: null, textQf: null, attr: attr() },
    ]), "blob:test", "test.zip");

    expect(getSnapshotNodeStats(snapshot)).toEqual({
      total: 4,
      visible: 2,
      clickable: 1,
      interactive: 2,
      missingAttr: 0,
      zeroSize: 1,
    });
  });

  it("keeps official nullAttr nodes in the tree with an empty attr placeholder", () => {
    const snapshot = normalizeSnapshot(raw([
      { id: 1, pid: -1, idQf: null, textQf: null, attr: attr() },
      { id: 2, pid: 1, idQf: null, textQf: null, nullAttr: { reason: "missing" } },
    ]), "blob:test", "test.zip");

    const missing = snapshot.nodeById.get(2);
    expect(missing).toBeDefined();
    expect(missing?.missingAttr).toBe(true);
    expect(missing?.attr.id).toBeNull();
    expect(missing?.attr.name).toBe("");
    expect(snapshot.nodeById.get(1)?.children).toEqual([2]);
    expect(getSnapshotNodeStats(snapshot).missingAttr).toBe(1);
    expect(getSnapshotNodeStats(snapshot).zeroSize).toBe(0);
  });
});
