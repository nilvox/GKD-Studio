import { useLayoutEffect } from "react";
import type { MutableRefObject, RefObject } from "react";
import type { DragLocalPoint } from "../lib/dragMagnifier";
import type { ImageBox } from "./screenshotCanvasTypes";
import { getContainedImageBox } from "./screenshotCanvasGeometry";

export function useScreenshotImageBox(
  screenshotUrl: string,
  imgRef: RefObject<HTMLImageElement | null>,
  savedMagnifierLocalRef: MutableRefObject<DragLocalPoint | null>,
  clearHideMagnifierTimer: () => void,
  setImageBox: (box: ImageBox) => void,
): void {
  useLayoutEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    savedMagnifierLocalRef.current = null;
    clearHideMagnifierTimer();

    const updateImageBox = () => setImageBox(getContainedImageBox(img));
    updateImageBox();

    const observer = new ResizeObserver(updateImageBox);
    observer.observe(img);
    window.addEventListener("resize", updateImageBox);

    return () => {
      clearHideMagnifierTimer();
      observer.disconnect();
      window.removeEventListener("resize", updateImageBox);
    };
  }, [screenshotUrl]);
}
