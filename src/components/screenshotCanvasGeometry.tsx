/** Split from ScreenshotCanvas.tsx — behavior preserved; public API is re-exported by ./ScreenshotCanvas. */
import { chooseDragStartLocalPoint, type DragLocalPoint } from "../lib/dragMagnifier";
import { buildCoordinateEnv } from "../lib/swipeGuardrails";
import { evaluateGkdSwipeArg, isSwipePointInSystemEdgeZone } from "../lib/swipeExpression";
import type { NodePickResult, NodePoint, NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import { ImageBox, MagnifierState, ScreenshotSwipeOverlay, SwipeGeometry } from "./screenshotCanvasTypes";

export function buildSwipeGeometry(
  snapshot: ParsedGkdSnapshot,
  box: ImageBox | null,
  overlay: ScreenshotSwipeOverlay | null | undefined,
): SwipeGeometry | null {
  if (!box || !overlay) return null;
  const evaluation = evaluateGkdSwipeArg(
    overlay.swipeArg,
    buildCoordinateEnv(snapshot, overlay.triggerNode),
  );
  if (!evaluation.ok) return null;
  return swipeEvaluationToGeometry(evaluation, snapshot, box);
}

export function swipePointsToGeometry(
  points: { startX: number; startY: number; endX: number; endY: number },
  snapshot: ParsedGkdSnapshot,
  box: ImageBox,
): SwipeGeometry {
  const toLocal = (value: number, total: number, size: number): number => {
    if (total <= 0) return 0;
    return clamp((value / total) * size, 0, size);
  };
  return {
    startX: points.startX,
    startY: points.startY,
    endX: points.endX,
    endY: points.endY,
    startLocalX: toLocal(points.startX, snapshot.screenWidth, box.width),
    startLocalY: toLocal(points.startY, snapshot.screenHeight, box.height),
    endLocalX: toLocal(points.endX, snapshot.screenWidth, box.width),
    endLocalY: toLocal(points.endY, snapshot.screenHeight, box.height),
    isPressOnly: false,
    startInEdgeZone: isSwipeStartInSystemEdgeZone(
      points.startX,
      points.startY,
      snapshot.screenWidth,
      snapshot.screenHeight,
    ),
    endInEdgeZone: isSwipePointInSystemEdgeZone(
      points.endX,
      points.endY,
      snapshot.screenWidth,
      snapshot.screenHeight,
    ),
  };
}

export function swipeEvaluationToGeometry(
  evaluation: Extract<
    ReturnType<typeof evaluateGkdSwipeArg>,
    { ok: true }
  >,
  snapshot: ParsedGkdSnapshot,
  box: ImageBox,
): SwipeGeometry {
  const toLocal = (value: number, total: number, size: number): number => {
    if (total <= 0) return 0;
    return clamp((value / total) * size, 0, size);
  };
  return {
    startX: evaluation.startX,
    startY: evaluation.startY,
    endX: evaluation.endX,
    endY: evaluation.endY,
    startLocalX: toLocal(evaluation.startX, snapshot.screenWidth, box.width),
    startLocalY: toLocal(evaluation.startY, snapshot.screenHeight, box.height),
    endLocalX: toLocal(evaluation.endX, snapshot.screenWidth, box.width),
    endLocalY: toLocal(evaluation.endY, snapshot.screenHeight, box.height),
    isPressOnly: evaluation.isPressOnly,
    startInEdgeZone: isSwipeStartInSystemEdgeZone(
      evaluation.startX,
      evaluation.startY,
      snapshot.screenWidth,
      snapshot.screenHeight,
    ),
    endInEdgeZone: evaluation.isPressOnly
      ? false
      : isSwipePointInSystemEdgeZone(
          evaluation.endX,
          evaluation.endY,
          snapshot.screenWidth,
          snapshot.screenHeight,
        ),
  };
}

/** 起点是否落在系统边缘手势区（左右 10% / 顶底 8%）。 */
export function isSwipeStartInSystemEdgeZone(
  startX: number,
  startY: number,
  screenWidth: number,
  screenHeight: number,
): boolean {
  return isSwipePointInSystemEdgeZone(startX, startY, screenWidth, screenHeight);
}

export function computeSwipeLinePoints(geometry: SwipeGeometry): {
  x2: number;
  y2: number;
} {
  const dx = geometry.endLocalX - geometry.startLocalX;
  const dy = geometry.endLocalY - geometry.startLocalY;
  const length = Math.sqrt(dx * dx + dy * dy);
  if (length < 28) {
    return { x2: geometry.endLocalX, y2: geometry.endLocalY };
  }
  const inset = 18;
  return {
    x2: geometry.endLocalX - (dx / length) * inset,
    y2: geometry.endLocalY - (dy / length) * inset,
  };
}

export function NodeRect({
  node,
  snapshot,
  kind,
  box,
}: {
  node: NormalizedSnapshotNode;
  snapshot: ParsedGkdSnapshot;
  kind: "picked" | "hit" | "support";
  box: ImageBox;
}) {
  const left = Math.min(node.attr.left, node.attr.right);
  const right = Math.max(node.attr.left, node.attr.right);
  const top = Math.min(node.attr.top, node.attr.bottom);
  const bottom = Math.max(node.attr.top, node.attr.bottom);

  return (
    <div
      className={`node-rect node-rect-${kind}`}
      style={{
        left: `${box.offsetLeft + (left / snapshot.screenWidth) * box.width}px`,
        top: `${box.offsetTop + (top / snapshot.screenHeight) * box.height}px`,
        width: `${((right - left) / snapshot.screenWidth) * box.width}px`,
        height: `${((bottom - top) / snapshot.screenHeight) * box.height}px`,
      }}
    />
  );
}

export function getContainedImageBox(img: HTMLImageElement): ImageBox {
  const rect = img.getBoundingClientRect();
  const naturalWidth = img.naturalWidth || rect.width || 1;
  const naturalHeight = img.naturalHeight || rect.height || 1;
  const containerRatio = rect.width / rect.height;
  const imageRatio = naturalWidth / naturalHeight;

  if (containerRatio > imageRatio) {
    const height = rect.height;
    const width = height * imageRatio;
    return {
      offsetLeft: (rect.width - width) / 2,
      offsetTop: 0,
      width,
      height,
    };
  }

  const width = rect.width;
  const height = width / imageRatio;
  return {
    offsetLeft: 0,
    offsetTop: (rect.height - height) / 2,
    width,
    height,
  };
}

export function toSnapshotPointFromClient(
  clientX: number,
  clientY: number,
  stage: HTMLDivElement,
  box: ImageBox,
  snapshot: ParsedGkdSnapshot,
): NodePoint | null {
  const localPoint = toLocalImagePointFromClient(clientX, clientY, stage, box);
  if (!localPoint) return null;

  return localPointToSnapshotPoint(localPoint, box, snapshot);
}

export function toClampedSnapshotPointFromClient(
  clientX: number,
  clientY: number,
  stage: HTMLDivElement,
  box: ImageBox,
  snapshot: ParsedGkdSnapshot,
): NodePoint {
  const rect = stage.getBoundingClientRect();
  const localX = clamp(clientX - rect.left - box.offsetLeft, 0, box.width);
  const localY = clamp(clientY - rect.top - box.offsetTop, 0, box.height);
  return {
    x: clamp(
      Math.round((localX / Math.max(box.width, 1)) * snapshot.screenWidth),
      0,
      snapshot.screenWidth,
    ),
    y: clamp(
      Math.round((localY / Math.max(box.height, 1)) * snapshot.screenHeight),
      0,
      snapshot.screenHeight,
    ),
  };
}

export function localPointToSnapshotPoint(
  point: { localX: number; localY: number },
  box: ImageBox,
  snapshot: ParsedGkdSnapshot,
): NodePoint {
  return {
    x: Math.round((point.localX / box.width) * snapshot.screenWidth),
    y: Math.round((point.localY / box.height) * snapshot.screenHeight),
  };
}

export function toLocalImagePointFromClient(
  clientX: number,
  clientY: number,
  stage: HTMLDivElement,
  box: ImageBox,
): { localX: number; localY: number } | null {
  const rect = stage.getBoundingClientRect();
  const localX = clientX - rect.left - box.offsetLeft;
  const localY = clientY - rect.top - box.offsetTop;

  if (localX < 0 || localY < 0 || localX > box.width || localY > box.height) {
    return null;
  }

  return { localX, localY };
}

export function getDragStartLocalPoint(
  box: ImageBox,
  magnifier: MagnifierState | null,
  savedLocal: DragLocalPoint | null,
  pickResult: NodePickResult | null,
  snapshot: ParsedGkdSnapshot,
): DragLocalPoint {
  const visibleLocal = magnifier
    ? {
      localX: magnifier.localX,
      localY: magnifier.localY,
    }
    : null;

  let fallbackLocal: DragLocalPoint;
  if (!pickResult) {
    fallbackLocal = {
      localX: box.width / 2,
      localY: box.height / 2,
    };
  } else {
    const node = pickResult.pickedNode;
    const centerX = (Math.min(node.attr.left, node.attr.right) +
      Math.max(node.attr.left, node.attr.right)) / 2;
    const centerY = (Math.min(node.attr.top, node.attr.bottom) +
      Math.max(node.attr.top, node.attr.bottom)) / 2;

    fallbackLocal = {
      localX: clamp((centerX / snapshot.screenWidth) * box.width, 0, box.width),
      localY: clamp((centerY / snapshot.screenHeight) * box.height, 0, box.height),
    };
  }

  return chooseDragStartLocalPoint({
    visibleLocal,
    savedLocal,
    fallbackLocal,
  });
}

export function clamp(value: number, min: number, max: number): number {
  if (max < min) return value;
  return Math.min(Math.max(value, min), max);
}
