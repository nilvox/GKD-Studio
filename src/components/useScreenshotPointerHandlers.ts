import type { MouseEvent, RefObject } from "react";
import type { NodePoint, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { ImageBox } from "./screenshotCanvasTypes";
import { getContainedImageBox, toSnapshotPointFromClient } from "./screenshotCanvasGeometry";

export interface ScreenshotPointerHandlersParams {
  interactionMode: "click" | "dragMagnifier";
  imgRef: RefObject<HTMLImageElement | null>;
  imageBox: ImageBox | null;
  setImageBox: (box: ImageBox) => void;
  snapshot: ParsedGkdSnapshot;
  onPointSelected: (point: NodePoint) => void;
  updateMagnifierFromClient: (
    clientX: number,
    clientY: number,
    stage: HTMLDivElement,
    box: ImageBox,
  ) => NodePoint | null;
}

export function useScreenshotPointerHandlers(params: ScreenshotPointerHandlersParams) {
  const { interactionMode, imgRef, imageBox, setImageBox, snapshot, onPointSelected, updateMagnifierFromClient } = params;

  function handleClick(event: MouseEvent<HTMLDivElement>): void {
    if (interactionMode === "dragMagnifier") return;
    const img = imgRef.current;
    if (!img) return;
    const box = getContainedImageBox(img);
    setImageBox(box);
    const point = toSnapshotPointFromClient(
      event.clientX,
      event.clientY,
      event.currentTarget,
      box,
      snapshot,
    );
    if (!point) return;
    onPointSelected(point);
  }

  function handleMouseMove(event: MouseEvent<HTMLDivElement>): void {
    if (interactionMode === "dragMagnifier") return;
    const img = imgRef.current;
    if (!img) return;
    const box = imageBox ?? getContainedImageBox(img);
    updateMagnifierFromClient(event.clientX, event.clientY, event.currentTarget, box);
  }

  return { handleClick, handleMouseMove };
}
