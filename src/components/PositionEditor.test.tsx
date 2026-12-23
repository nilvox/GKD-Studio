import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PositionEditor } from "./PositionEditor";
import type { ParsedGkdSnapshot, SnapshotNode } from "../types/gkdSnapshot";

function snapshot(width = 500, height = 200): ParsedGkdSnapshot {
  const attrs = {
    id: "com.demo:id/close",
    vid: "close",
    name: "android.widget.TextView",
    text: "关闭",
    desc: null,
    clickable: true,
    focusable: false,
    checkable: false,
    checked: false,
    editable: false,
    longClickable: false,
    visibleToUser: true,
    left: 100,
    top: 50,
    right: 300,
    bottom: 150,
    width: 200,
    height: 100,
    childCount: 0,
    index: 0,
    depth: 1,
  };
  const node: SnapshotNode = { id: 1, pid: 0, idQf: true, textQf: true, attr: attrs };
  return {
    appId: "com.demo",
    activityId: "com.demo.MainActivity",
    appInfo: { id: "com.demo", name: "Demo" },
    screenWidth: width,
    screenHeight: height,
    isLandscape: width > height,
    screenshotUrl: "blob:test",
    nodes: [node],
    nodeById: new Map([[1, node]]),
  } as unknown as ParsedGkdSnapshot;
}

describe("PositionEditor", () => {
  it("renders the current screen-ratio position and resolved pixel preview", () => {
    const html = renderToStaticMarkup(createElement(PositionEditor, {
      snapshot: snapshot(),
      node: null,
      value: { x: "screenWidth * 0.25", y: "screenHeight * 0.5" },
      onChange: () => {},
    }));
    expect(html).toContain("点击坐标");
    expect(html).toContain("解析坐标：(125, 100)");
    expect(html).toContain("屏幕内");
    expect(html).toContain('value="screenWidth * 0.25"');
  });

  it("uses node bounds for node-relative position expressions", () => {
    const sample = snapshot();
    const html = renderToStaticMarkup(createElement(PositionEditor, {
      snapshot: sample,
      node: sample.nodeById.get(1) ?? null,
      value: { left: "width/2", top: "height/2" },
      onChange: () => {},
    }));
    expect(html).toContain("解析坐标：(200, 100)");
    expect(html).toContain("屏幕内");
  });

  it("shows a clear error for malformed coordinate expressions", () => {
    const html = renderToStaticMarkup(createElement(PositionEditor, {
      snapshot: snapshot(),
      node: null,
      value: { x: "screenWidth ** 2", y: "0" },
      onChange: () => {},
    }));
    expect(html).toContain("坐标表达式不合法");
    expect(html).toContain('aria-invalid="true"');
  });
});
