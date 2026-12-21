import { describe, expect, it } from "vitest";
import { normalizeSnapshot } from "./snapshotNormalize";
import { pickNodeAtPoint } from "./nodePicker";
import { generateSelectorCandidates } from "./selectorStrategies";
import { DEFAULT_RULE_SETTINGS } from "../data/ruleSettings";

function imageCloseSnapshot(): ReturnType<typeof normalizeSnapshot> {
  const raw = {
    id: 1,
    appId: "com.taobao.taobao",
    activityId: "com.alibaba.triver.triver_shop.newShop.ShopActivity",
    screenWidth: 1440,
    screenHeight: 3200,
    isLandscape: false,
    appInfo: { id: "com.taobao.taobao", name: "淘宝" },
    nodes: [
      { id: 0, pid: -1, attr: { name: "android.widget.FrameLayout", clickable: false, visibleToUser: true } },
      { id: 1, pid: 0, attr: { name: "android.view.View", clickable: false, visibleToUser: true } },
      {
        id: 2,
        pid: 1,
        attr: {
          name: "android.widget.Image",
          text: "O1CN01Ox86ty1YVMaocecBr_!!6000000003064-2-tps-120-120.png_140x10000.jpg_",
          desc: null,
          id: null,
          vid: null,
          clickable: true,
          visibleToUser: true,
          left: 660,
          top: 2131,
          right: 781,
          bottom: 2252,
          width: 121,
          height: 121,
          childCount: 0,
          index: 0,
          depth: 2,
        },
      },
    ],
  } as any;
  return normalizeSnapshot(raw, "", "test");
}

describe("imageCloseButton", () => {
  it("does not use a dynamic image URL as text; locates a clickable image by size", () => {
    const snapshot = imageCloseSnapshot();
    const pick = pickNodeAtPoint(snapshot, { x: 720, y: 2191 });
    expect(pick?.pickedNode.id).toBe(2);
    const candidates = generateSelectorCandidates({
      snapshot,
      ruleSettings: { ...DEFAULT_RULE_SETTINGS, activityIds: snapshot.activityId ?? "" },
      pickedNode: pick!.pickedNode,
      ancestors: pick!.ancestors,
      siblings: pick!.siblings,
      clickableAncestor: pick!.clickableAncestor,
      nearbyTextNodes: pick!.nearbyTextNodes,
    });
    const candidate = candidates.find((item) => item.strategyName === "imageCloseButton");
    expect(candidate).toBeDefined();
    expect(candidate?.validation.hitCount).toBe(1);
    expect(candidate?.validation.clickNodes[0]?.id).toBe(2);
    expect(candidate?.rule.matches[0]).toContain("width=121");
    expect(candidate?.rule.matches[0]).not.toContain("O1CN");
  });

  it("keeps the click-only image strategy out of swipe mode", () => {
    const snapshot = imageCloseSnapshot();
    const pick = pickNodeAtPoint(snapshot, { x: 720, y: 2191 });
    const candidates = generateSelectorCandidates({
      snapshot,
      ruleSettings: {
        ...DEFAULT_RULE_SETTINGS,
        action: "swipe",
        activityIds: snapshot.activityId ?? "",
      },
      pickedNode: pick!.pickedNode,
      ancestors: pick!.ancestors,
      siblings: pick!.siblings,
      clickableAncestor: pick!.clickableAncestor,
      nearbyTextNodes: pick!.nearbyTextNodes,
    });
    expect(candidates.some((item) => item.strategyName === "imageCloseButton")).toBe(false);
  });
});
