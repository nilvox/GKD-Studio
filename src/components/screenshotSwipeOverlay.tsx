/** Split from ScreenshotCanvas.tsx — behavior preserved; public API is re-exported by ./ScreenshotCanvas. */
import type { PointerEvent as ReactPointerEvent } from "react";
import { ImageBox, ScreenshotSwipeOverlay, SwipeGeometry } from "./screenshotCanvasTypes";
import { computeSwipeLinePoints } from "./screenshotCanvasGeometry";

export function SwipeOverlay({
  box,
  geometry,
  overlay,
  dragging,
  onStartPointerDown,
  onStartPointerUp,
  onStartPointerCancel,
  onEndPointerDown,
  onEndPointerUp,
  onEndPointerCancel,
}: {
  box: ImageBox;
  geometry: SwipeGeometry;
  overlay: ScreenshotSwipeOverlay;
  dragging: boolean;
  onStartPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onStartPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onStartPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onEndPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onEndPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onEndPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => void;
}) {
  const editable =
    overlay.editable !== false && !geometry.isPressOnly;
  const showEdgeBands =
    dragging || geometry.startInEdgeZone || geometry.endInEdgeZone;
  const linePoints = computeSwipeLinePoints(geometry);

  return (
    <div
      className="swipe-overlay"
      style={{
        left: `${box.offsetLeft}px`,
        top: `${box.offsetTop}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
      }}
    >
      {showEdgeBands && (
        <div className="swipe-edge-bands" aria-hidden="true">
          <span className="swipe-edge-band swipe-edge-band-left" />
          <span className="swipe-edge-band swipe-edge-band-right" />
          <span className="swipe-edge-band swipe-edge-band-top" />
          <span className="swipe-edge-band swipe-edge-band-bottom" />
        </div>
      )}
      <svg
        aria-hidden="true"
        className="swipe-overlay-svg"
        height={box.height}
        width={box.width}
      >
        <defs>
          <marker
            id="gkd-swipe-arrowhead"
            markerHeight="10"
            markerUnits="userSpaceOnUse"
            markerWidth="10"
            orient="auto"
            refX="8"
            refY="5"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#f97316" />
          </marker>
        </defs>
        {geometry.isPressOnly ? (
          <>
            <circle
              className="swipe-overlay-press-ring"
              cx={geometry.startLocalX}
              cy={geometry.startLocalY}
              r="16"
            />
            <text
              className="swipe-overlay-label"
              textAnchor="middle"
              x={geometry.startLocalX}
              y={Math.max(14, geometry.startLocalY - 24)}
            >
              按压 {overlay.swipeArg.duration}ms（只读兼容）
            </text>
          </>
        ) : (
          <line
            className="swipe-overlay-line"
            markerEnd="url(#gkd-swipe-arrowhead)"
            x1={geometry.startLocalX}
            x2={linePoints.x2}
            y1={geometry.startLocalY}
            y2={linePoints.y2}
          />
        )}
      </svg>
      <SwipeHandleButton
        interactive={editable}
        kind="start"
        label="起"
        x={geometry.startLocalX}
        y={geometry.startLocalY}
        onPointerCancel={onStartPointerCancel}
        onPointerDown={onStartPointerDown}
        onPointerUp={onStartPointerUp}
      />
      {!geometry.isPressOnly && (
        <SwipeHandleButton
          interactive={editable}
          kind="end"
          label="终"
          x={geometry.endLocalX}
          y={geometry.endLocalY}
          onPointerCancel={onEndPointerCancel}
          onPointerDown={onEndPointerDown}
          onPointerUp={onEndPointerUp}
        />
      )}
    </div>
  );
}

export function SwipeHandleButton({
  kind,
  label,
  x,
  y,
  interactive,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
}: {
  kind: "start" | "end";
  label: string;
  x: number;
  y: number;
  interactive: boolean;
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      aria-label={kind === "start" ? "拖动滑动起点" : "拖动滑动终点"}
      className={`swipe-handle swipe-handle-${kind}${
        interactive ? "" : " swipe-handle-readonly"
      }`}
      style={{
        left: `${x}px`,
        top: `${y}px`,
        touchAction: "none",
        pointerEvents: interactive ? "auto" : "none",
      }}
      tabIndex={interactive ? 0 : -1}
      onClick={(event) => {
        // 桌面 click 模式下手柄松手不冒泡到 stage，避免误触发重选点。
        event.stopPropagation();
      }}
      onPointerCancel={onPointerCancel}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    >
      <span className={`swipe-handle-dot swipe-handle-dot-${kind}`}>
        {label}
      </span>
    </button>
  );
}
