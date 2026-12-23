import { useMemo, useRef, useState } from "react";
import type { MouseEvent } from "react";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { GkdPosition } from "../types/ruleDraft";
import { evaluateGkdPosition, type GkdCoordinateEnv } from "../lib/swipeExpression";
import "./PositionEditor.css";

const H_KEYS = ["left", "right", "x"] as const;
const V_KEYS = ["top", "bottom", "y"] as const;

type HorizontalKey = (typeof H_KEYS)[number];
type VerticalKey = (typeof V_KEYS)[number];

export interface PositionEditorProps {
  snapshot: ParsedGkdSnapshot;
  node: NormalizedSnapshotNode | null;
  value: GkdPosition | null | undefined;
  onChange: (position: GkdPosition | null) => void;
}

function pickHorizontal(value: GkdPosition | null | undefined): HorizontalKey {
  if (value?.left !== undefined) return "left";
  if (value?.right !== undefined) return "right";
  return "x";
}

function pickVertical(value: GkdPosition | null | undefined): VerticalKey {
  if (value?.top !== undefined) return "top";
  if (value?.bottom !== undefined) return "bottom";
  return "y";
}

function ratioExpression(base: "screenWidth" | "screenHeight", ratio: number): string {
  const rounded = Number(ratio.toFixed(5));
  return `${base} * ${rounded}`;
}

function formatPx(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/**
 * 自定义点击坐标编辑器：既可直接填写 GKD 坐标表达式，也可在快照截图上点选。
 * 所有求值复用 swipeExpression 的表达式编译器，保证预览和落盘规则一致。
 */
export function PositionEditor({
  snapshot,
  node,
  value,
  onChange,
}: PositionEditorProps) {
  const [showCanvas, setShowCanvas] = useState(false);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const horizontalKey = pickHorizontal(value);
  const verticalKey = pickVertical(value);
  const horizontalValue = value?.[horizontalKey];
  const verticalValue = value?.[verticalKey];
  const activePosition = value ?? null;

  const env = useMemo<GkdCoordinateEnv>(() => {
    const screenWidth = snapshot.screenWidth;
    const screenHeight = snapshot.screenHeight;
    if (!node) {
      return {
        left: 0,
        top: 0,
        right: screenWidth,
        bottom: screenHeight,
        width: screenWidth,
        height: screenHeight,
        screenWidth,
        screenHeight,
      };
    }
    const width = Math.max(0, node.attr.right - node.attr.left);
    const height = Math.max(0, node.attr.bottom - node.attr.top);
    return {
      left: node.attr.left,
      top: node.attr.top,
      right: node.attr.right,
      bottom: node.attr.bottom,
      width,
      height,
      screenWidth,
      screenHeight,
    };
  }, [node, snapshot.screenHeight, snapshot.screenWidth]);

  const preview = useMemo(() => {
    if (!activePosition) return null;
    return evaluateGkdPosition(activePosition, env);
  }, [activePosition, env]);

  function emit(next: GkdPosition) {
    const cleaned: GkdPosition = {};
    for (const key of H_KEYS) {
      const item = next[key];
      if (item !== undefined && item !== null && String(item).trim() !== "") {
        cleaned[key] = item;
      }
    }
    for (const key of V_KEYS) {
      const item = next[key];
      if (item !== undefined && item !== null && String(item).trim() !== "") {
        cleaned[key] = item;
      }
    }
    const hasHorizontal = H_KEYS.some((key) => cleaned[key] !== undefined);
    const hasVertical = V_KEYS.some((key) => cleaned[key] !== undefined);
    onChange(hasHorizontal || hasVertical ? cleaned : null);
  }

  function setAxisValue(axis: "horizontal" | "vertical", text: string) {
    const next: GkdPosition = { ...(activePosition ?? {}) };
    if (axis === "horizontal") {
      for (const key of H_KEYS) delete next[key];
      if (text !== "") next[horizontalKey] = text;
    } else {
      for (const key of V_KEYS) delete next[key];
      if (text !== "") next[verticalKey] = text;
    }
    emit(next);
  }

  function changeHorizontalKey(nextKey: HorizontalKey) {
    if (nextKey === horizontalKey) return;
    const next: GkdPosition = { ...(activePosition ?? {}) };
    const previous = next[horizontalKey];
    for (const key of H_KEYS) delete next[key];
    if (previous !== undefined) next[nextKey] = previous;
    emit(next);
  }

  function changeVerticalKey(nextKey: VerticalKey) {
    if (nextKey === verticalKey) return;
    const next: GkdPosition = { ...(activePosition ?? {}) };
    const previous = next[verticalKey];
    for (const key of V_KEYS) delete next[key];
    if (previous !== undefined) next[nextKey] = previous;
    emit(next);
  }

  function handleCanvasClick(event: MouseEvent<HTMLDivElement>) {
    const image = imageRef.current;
    if (!image || !snapshot.screenWidth || !snapshot.screenHeight) return;
    const rect = image.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratioX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const ratioY = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    onChange({
      x: ratioExpression("screenWidth", ratioX),
      y: ratioExpression("screenHeight", ratioY),
    });
  }

  const resolved = preview?.ok ? preview : null;
  const renderWidth = Math.max(1, snapshot.screenWidth);
  const renderHeight = Math.max(1, snapshot.screenHeight);
  const markerLeft = resolved
    ? Math.min(100, Math.max(0, (resolved.x / renderWidth) * 100))
    : 0;
  const markerTop = resolved
    ? Math.min(100, Math.max(0, (resolved.y / renderHeight) * 100))
    : 0;

  return (
    <fieldset className="position-editor">
      <legend>点击坐标 <code>position</code></legend>
      <p className="position-editor-hint">
        {activePosition
          ? "自定义坐标已生效；留空后 clickCenter 会使用节点中心，longClickCenter 由 GKD 使用节点中心。"
          : "未自定义坐标：clickCenter 会写入节点中心，longClickCenter 省略 position，由 GKD 使用节点中心。"}
      </p>
      <div className="position-editor-quick">
        <button
          type="button"
          className="position-editor-button"
          onClick={() => onChange({ left: "width/2", top: "height/2" })}
        >
          使用节点中心
        </button>
        <button
          type="button"
          className="position-editor-button"
          onClick={() => setShowCanvas((visible) => !visible)}
          disabled={!snapshot.screenshotUrl}
        >
          {showCanvas ? "收起截图选点" : "在截图上点选"}
        </button>
        <button
          type="button"
          className="position-editor-button position-editor-button-quiet"
          onClick={() => onChange(null)}
          disabled={!activePosition}
        >
          留空
        </button>
      </div>

      {showCanvas && snapshot.screenshotUrl ? (
        <div className="position-editor-canvas-scroll">
          <div
            className="position-editor-canvas"
            onClick={handleCanvasClick}
            role="presentation"
          >
            <img
              ref={imageRef}
              className="position-editor-canvas-img"
              src={snapshot.screenshotUrl}
              alt={(snapshot.appInfo?.name ?? snapshot.appId) + " 坐标选点截图"}
              draggable={false}
            />
            {node ? (
              <div
                className="position-editor-node-box"
                style={{
                  left: `${Math.min(100, Math.max(0, (node.attr.left / renderWidth) * 100))}%`,
                  top: `${Math.min(100, Math.max(0, (node.attr.top / renderHeight) * 100))}%`,
                  width: `${Math.min(100, Math.max(0, ((node.attr.right - node.attr.left) / renderWidth) * 100))}%`,
                  height: `${Math.min(100, Math.max(0, ((node.attr.bottom - node.attr.top) / renderHeight) * 100))}%`,
                }}
              />
            ) : null}
            {resolved && resolved.inBounds ? (
              <span
                className="position-editor-marker"
                style={{ left: `${markerLeft}%`, top: `${markerTop}%` }}
                aria-hidden="true"
              />
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="position-editor-grid">
        <label className="position-editor-field">
          <span>水平基准</span>
          <select
            value={horizontalKey}
            onChange={(event) => changeHorizontalKey(event.target.value as HorizontalKey)}
          >
            <option value="left">left（节点左边缘）</option>
            <option value="right">right（节点右边缘）</option>
            <option value="x">x（屏幕绝对坐标）</option>
          </select>
        </label>
        <label className="position-editor-field">
          <span>水平表达式 <code>{horizontalKey}</code></span>
          <input
            type="text"
            inputMode="text"
            value={horizontalValue === undefined ? "" : String(horizontalValue)}
            placeholder={horizontalKey === "x" ? "screenWidth * 0.5" : "width/2"}
            aria-invalid={Boolean(preview && !preview.ok)}
            onChange={(event) => setAxisValue("horizontal", event.target.value)}
          />
        </label>
        <label className="position-editor-field">
          <span>垂直基准</span>
          <select
            value={verticalKey}
            onChange={(event) => changeVerticalKey(event.target.value as VerticalKey)}
          >
            <option value="top">top（节点上边缘）</option>
            <option value="bottom">bottom（节点下边缘）</option>
            <option value="y">y（屏幕绝对坐标）</option>
          </select>
        </label>
        <label className="position-editor-field">
          <span>垂直表达式 <code>{verticalKey}</code></span>
          <input
            type="text"
            inputMode="text"
            value={verticalValue === undefined ? "" : String(verticalValue)}
            placeholder={verticalKey === "y" ? "screenHeight * 0.5" : "height/2"}
            aria-invalid={Boolean(preview && !preview.ok)}
            onChange={(event) => setAxisValue("vertical", event.target.value)}
          />
        </label>
      </div>

      {activePosition ? (
        preview?.ok ? (
          <p
            className={
              "position-editor-preview" + (preview.inBounds ? "" : " position-editor-preview-warn")
            }
            role="status"
          >
            解析坐标：({formatPx(preview.x)}, {formatPx(preview.y)}) ·{" "}
            {snapshot.screenWidth}×{snapshot.screenHeight} ·{" "}
            {preview.inBounds ? "屏幕内" : "超出屏幕，GKD 会视为未匹配"}
          </p>
        ) : (
          <p className="position-editor-error" role="alert">
            坐标表达式不合法：{preview?.ok === false ? preview.error : "请填写横纵坐标"}
          </p>
        )
      ) : null}
    </fieldset>
  );
}
