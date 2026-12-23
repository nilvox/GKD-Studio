/** Split from ScreenshotCanvas.tsx — behavior preserved; public API is re-exported by ./ScreenshotCanvas. */
import { type DragLocalPoint } from "../lib/dragMagnifier";
import type { NodePickResult, NodePoint, NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { GkdSwipeArg, SelectorCandidate, SelectorValidation } from "../types/ruleDraft";

export interface ScreenshotSwipeOverlay {
  swipeArg: GkdSwipeArg;
  triggerNode?: NormalizedSnapshotNode | null;
  editable?: boolean;
  onChangePixels?: (points: {
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  }) => void;
}

export interface ScreenshotCanvasProps {
  snapshot: ParsedGkdSnapshot;
  pickResult: NodePickResult | null;
  selectedCandidate: SelectorCandidate | null;
  aiValidation?: SelectorValidation | null;
  extraFeatureNodes?: NormalizedSnapshotNode[];
  interactionMode?: "click" | "dragMagnifier";
  magnifierPickDisabled?: boolean;
  /** 显式进入「重选节点 / + 加特征」模式时，清零 2 秒滚动冷却并确保下一指立刻呼出放大镜。 */
  magnifierForceReady?: boolean;
  swipeOverlay?: ScreenshotSwipeOverlay | null;
  onPointSelected: (point: NodePoint) => void;
}

export interface ImageBox {
  offsetLeft: number;
  offsetTop: number;
  width: number;
  height: number;
}

export interface MagnifierState {
  localX: number;
  localY: number;
  stageX: number;
  stageY: number;
  snapshotX: number;
  snapshotY: number;
}

export interface DragStartState {
  localPoint: DragLocalPoint;
  pointer: { clientX: number; clientY: number };
}

export interface SwipeHandleDragState {
  pointerId: number;
  handle: "start" | "end";
  element: HTMLButtonElement;
  stage: HTMLDivElement;
  moved: boolean;
  points: { startX: number; startY: number; endX: number; endY: number };
}

export interface SwipeGeometry {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  startLocalX: number;
  startLocalY: number;
  endLocalX: number;
  endLocalY: number;
  isPressOnly: boolean;
  startInEdgeZone: boolean;
  endInEdgeZone: boolean;
}

export interface MagnifierOverlayNode {
  node: NormalizedSnapshotNode;
  kind: "picked" | "hit" | "support";
}
