/** Split from ScreenshotCanvas.tsx — behavior preserved; public API is re-exported by ./ScreenshotCanvas. */
import { computeMagnifiedNodeRect } from "../lib/dragMagnifier";
import type { NodePickResult, NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { SelectorCandidate, SelectorValidation } from "../types/ruleDraft";
import { ImageBox, MagnifierOverlayNode, MagnifierState } from "./screenshotCanvasTypes";

export function Magnifier({
  magnifier,
  screenshotUrl,
  snapshot,
  box,
  overlayNodes,
}: {
  magnifier: MagnifierState;
  screenshotUrl: string;
  snapshot: ParsedGkdSnapshot;
  box: ImageBox;
  overlayNodes: MagnifierOverlayNode[];
}) {
  const size = 154;
  const zoom = 2.6;

  return (
    <div
      className="screenshot-magnifier"
      style={{
        left: `${magnifier.stageX - size / 2}px`,
        top: `${magnifier.stageY - size / 2}px`,
        width: `${size}px`,
        height: `${size}px`,
        backgroundImage: `url("${screenshotUrl}")`,
        backgroundSize: `${box.width * zoom}px ${box.height * zoom}px`,
        backgroundPosition: `${size / 2 - magnifier.localX * zoom}px ${
          size / 2 - magnifier.localY * zoom
        }px`,
      }}
    >
      <span className="magnifier-coordinate">
        {magnifier.snapshotX}, {magnifier.snapshotY}
      </span>
      {overlayNodes.map(({ node, kind }) => (
        <MagnifierNodeRect
          key={`${kind}-${node.id}`}
          box={box}
          kind={kind}
          magnifier={magnifier}
          node={node}
          size={size}
          snapshot={snapshot}
          zoom={zoom}
        />
      ))}
    </div>
  );
}

export function buildMagnifierOverlayNodes(
  pickResult: NodePickResult | null,
  selectedCandidate: SelectorCandidate | null,
  aiValidation?: SelectorValidation | null,
): MagnifierOverlayNode[] {
  const nodes: MagnifierOverlayNode[] = [];
  const validation = effectiveValidation(selectedCandidate, aiValidation);

  validation.supportNodes.forEach((node) => {
    nodes.push({ node, kind: "support" });
  });
  validation.clickNodes.forEach((node) => {
    nodes.push({ node, kind: "hit" });
  });
  if (pickResult) {
    nodes.push({ node: pickResult.pickedNode, kind: "picked" });
  }

  return nodes;
}

export function effectiveValidation(
  selectedCandidate: SelectorCandidate | null,
  aiValidation?: SelectorValidation | null,
): SelectorValidation {
  return (
    selectedCandidate?.validation ??
    aiValidation ??
    { hitCount: 0, clickNodes: [], supportNodes: [] }
  );
}

export function MagnifierNodeRect({
  node,
  snapshot,
  kind,
  box,
  magnifier,
  size,
  zoom,
}: {
  node: NormalizedSnapshotNode;
  snapshot: ParsedGkdSnapshot;
  kind: "picked" | "hit" | "support";
  box: ImageBox;
  magnifier: MagnifierState;
  size: number;
  zoom: number;
}) {
  const rect = computeMagnifiedNodeRect({
    nodeBounds: {
      left: node.attr.left,
      top: node.attr.top,
      right: node.attr.right,
      bottom: node.attr.bottom,
    },
    screenWidth: snapshot.screenWidth,
    screenHeight: snapshot.screenHeight,
    imageWidth: box.width,
    imageHeight: box.height,
    magnifierLocalX: magnifier.localX,
    magnifierLocalY: magnifier.localY,
    magnifierSize: size,
    zoom,
  });

  return (
    <span
      className={`magnifier-node-rect magnifier-node-rect-${kind}`}
      style={{
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      }}
    />
  );
}
