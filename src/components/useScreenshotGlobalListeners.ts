import { useEffect } from "react";
import type { MutableRefObject } from "react";
import type { SwipeHandleDragState } from "./screenshotCanvasTypes";

export interface ScreenshotGlobalListenersParams {
  swipeDragRef: MutableRefObject<SwipeHandleDragState | null>;
  moveSwipeHandleToClient: (clientX: number, clientY: number) => void;
  releaseDragCapture: (hideMagnifier: boolean) => void;
  commitDragCapture: () => void;
  releaseSwipeHandleDrag: (commit?: boolean) => void;
  clearIdleTimer: () => void;
  clearSwipeWatchdogTimer: () => void;
}

export function useScreenshotGlobalListeners(params: ScreenshotGlobalListenersParams): void {
  const {
    swipeDragRef,
    moveSwipeHandleToClient,
    releaseDragCapture,
    commitDragCapture,
    releaseSwipeHandleDrag,
    clearIdleTimer,
    clearSwipeWatchdogTimer,
  } = params;
  useEffect(() => {
    const release = () => releaseDragCapture(true);
    const commit = () => commitDragCapture();
    const releaseSwipeCommit = () => releaseSwipeHandleDrag(true);
    const releaseSwipeDiscard = () => releaseSwipeHandleDrag(false);
    const moveSwipe = (event: globalThis.PointerEvent) => {
      const drag = swipeDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      event.preventDefault();
      moveSwipeHandleToClient(event.clientX, event.clientY);
    };
    window.addEventListener("pointermove", moveSwipe);
    window.addEventListener("pointerup", commit);
    window.addEventListener("pointerup", releaseSwipeCommit);
    window.addEventListener("pointercancel", release);
    window.addEventListener("pointercancel", releaseSwipeDiscard);
    window.addEventListener("touchend", commit);
    window.addEventListener("touchend", releaseSwipeCommit);
    window.addEventListener("touchcancel", release);
    window.addEventListener("touchcancel", releaseSwipeDiscard);
    window.addEventListener("blur", release);
    window.addEventListener("blur", releaseSwipeDiscard);
    document.addEventListener("visibilitychange", release);
    document.addEventListener("visibilitychange", releaseSwipeDiscard);
    return () => {
      clearIdleTimer();
      clearSwipeWatchdogTimer();
      releaseSwipeHandleDrag(false);
      releaseDragCapture(true);
      window.removeEventListener("pointermove", moveSwipe);
      window.removeEventListener("pointerup", commit);
      window.removeEventListener("pointerup", releaseSwipeCommit);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("pointercancel", releaseSwipeDiscard);
      window.removeEventListener("touchend", commit);
      window.removeEventListener("touchend", releaseSwipeCommit);
      window.removeEventListener("touchcancel", release);
      window.removeEventListener("touchcancel", releaseSwipeDiscard);
      window.removeEventListener("blur", release);
      window.removeEventListener("blur", releaseSwipeDiscard);
      document.removeEventListener("visibilitychange", release);
      document.removeEventListener("visibilitychange", releaseSwipeDiscard);
    };
  }, []);
}
