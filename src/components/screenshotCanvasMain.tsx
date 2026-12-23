/** Split from ScreenshotCanvas.tsx — behavior preserved; public API is re-exported by ./ScreenshotCanvas. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { computeMagnifierStageCenter, computeRelativeDragLocalPoint, type DragLocalPoint } from "../lib/dragMagnifier";
import type { NodePoint } from "../types/gkdSnapshot";
import { DragStartState, ImageBox, MagnifierState, ScreenshotCanvasProps, ScreenshotSwipeOverlay, SwipeGeometry, SwipeHandleDragState } from "./screenshotCanvasTypes";
import { NodeRect, buildSwipeGeometry, getContainedImageBox, getDragStartLocalPoint, localPointToSnapshotPoint, swipePointsToGeometry, toClampedSnapshotPointFromClient, toLocalImagePointFromClient, toSnapshotPointFromClient } from "./screenshotCanvasGeometry";
import { Magnifier, buildMagnifierOverlayNodes, effectiveValidation } from "./screenshotMagnifier";
import { SwipeOverlay } from "./screenshotSwipeOverlay";

export function ScreenshotCanvas({
  snapshot,
  pickResult,
  selectedCandidate,
  aiValidation,
  extraFeatureNodes,
  interactionMode = "click",
  magnifierPickDisabled = false,
  magnifierForceReady = false,
  swipeOverlay,
  onPointSelected,
}: ScreenshotCanvasProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const lastDragPointRef = useRef<NodePoint | null>(null);
  const dragStartRef = useRef<DragStartState | null>(null);
  const savedMagnifierLocalRef = useRef<DragLocalPoint | null>(null);
  const hideMagnifierTimerRef = useRef<number | null>(null);
  const dragWatchdogTimerRef = useRef<number | null>(
    null,
  );
  const [imageBox, setImageBox] = useState<ImageBox | null>(null);
  const [magnifier, setMagnifier] = useState<MagnifierState | null>(null);
  const magnifierRef = useRef<MagnifierState | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const nextTouchIsScrollRef = useRef(false);
  const [swipeDragHandle, setSwipeDragHandle] = useState<"start" | "end" | null>(
    null,
  );
  const [swipeDragPreview, setSwipeDragPreview] = useState<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  } | null>(null);
  const swipeDragRef = useRef<SwipeHandleDragState | null>(null);
  const swipeWatchdogTimerRef = useRef<number | null>(null);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const imageBoxRef = useRef<ImageBox | null>(imageBox);
  imageBoxRef.current = imageBox;
  const swipeOverlayRef = useRef<ScreenshotSwipeOverlay | null | undefined>(
    swipeOverlay,
  );
  swipeOverlayRef.current = swipeOverlay;
  const swipeGeometry = swipeDragPreview && imageBox && swipeOverlay
    ? swipePointsToGeometry(swipeDragPreview, snapshot, imageBox)
    : buildSwipeGeometry(snapshot, imageBox, swipeOverlay);
  const swipeGeometryRef = useRef<SwipeGeometry | null>(swipeGeometry);
  swipeGeometryRef.current = swipeGeometry;

  /**
   * 边缘拖动时指针坐标会被 clamp 到同一像素，但 pointermove 仍会持续触发。
   * 忽略值相同的更新，避免 Android WebView 在边缘反复整页重渲染造成卡顿。
   */
  function applyMagnifier(next: MagnifierState | null): void {
    if (!next) {
      if (magnifierRef.current !== null) {
        magnifierRef.current = null;
        setMagnifier(null);
      }
      return;
    }
    const previous = magnifierRef.current;
    if (
      previous &&
      previous.localX === next.localX &&
      previous.localY === next.localY &&
      previous.stageX === next.stageX &&
      previous.stageY === next.stageY
    ) {
      return;
    }
    magnifierRef.current = next;
    setMagnifier(next);
  }

  function clearMagnifier(): void {
    applyMagnifier(null);
  }

  useEffect(() => {
    if (magnifierPickDisabled) {
      clearHideMagnifierTimer();
      clearMagnifier();
    }
  }, [magnifierPickDisabled]);

  useEffect(() => {
    if (magnifierForceReady) {
      clearIdleTimer();
      nextTouchIsScrollRef.current = false;
      if (stageRef.current) {
        stageRef.current.style.touchAction = "none";
      }
    }
  }, [magnifierForceReady]);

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
  }, [snapshot.screenshotUrl]);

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

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (interactionMode !== "dragMagnifier") return;

    clearIdleTimer();

    if (magnifierPickDisabled) {
      event.currentTarget.style.touchAction = "pan-y";
      return;
    }

    if (!magnifierForceReady && nextTouchIsScrollRef.current) {
      nextTouchIsScrollRef.current = false;
      event.currentTarget.style.touchAction = "pan-y";
      return;
    }

    event.preventDefault();
    event.currentTarget.style.touchAction = "none";

    const img = imgRef.current;
    if (!img) return;

    const box = getContainedImageBox(img);
    setImageBox(box);
    clearHideMagnifierTimer();
    clearDragWatchdogTimer();
    dragPointerIdRef.current = event.pointerId;
    dragStartRef.current = {
      localPoint: getDragStartLocalPoint(
        box,
        magnifier,
        savedMagnifierLocalRef.current,
        pickResult,
        snapshot,
      ),
      pointer: {
        clientX: event.clientX,
        clientY: event.clientY,
      },
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Android WebView may reject capture during interrupted touch sequences.
    }
    dragWatchdogTimerRef.current = window.setTimeout(() => {
      releaseDragCapture(false);
    }, 8000);
    lastDragPointRef.current = updateMagnifierFromLocalPoint(
      dragStartRef.current.localPoint,
      box,
    );
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    if (
      interactionMode !== "dragMagnifier" ||
      dragPointerIdRef.current !== event.pointerId
    ) {
      return;
    }
    event.preventDefault();

    const img = imgRef.current;
    const dragStart = dragStartRef.current;
    if (!img || !dragStart) return;

    const box = imageBox ?? getContainedImageBox(img);
    lastDragPointRef.current = updateMagnifierFromLocalPoint(
      computeRelativeDragLocalPoint({
        startLocal: dragStart.localPoint,
        startPointer: dragStart.pointer,
        currentPointer: {
          clientX: event.clientX,
          clientY: event.clientY,
        },
        imageWidth: box.width,
        imageHeight: box.height,
      }),
      box,
    );
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>): void {
    if (interactionMode !== "dragMagnifier") return;

    // Cooldown scroll touch ended — reset touch-action
    if (dragPointerIdRef.current === null) {
      event.currentTarget.style.touchAction = "";
      return;
    }

    if (dragPointerIdRef.current !== event.pointerId) return;
    event.preventDefault();

    const img = imgRef.current;
    const dragStart = dragStartRef.current;
    const box = img ? imageBox ?? getContainedImageBox(img) : null;
    const nextPoint =
      box && dragStart
        ? updateMagnifierFromLocalPoint(
          computeRelativeDragLocalPoint({
            startLocal: dragStart.localPoint,
            startPointer: dragStart.pointer,
            currentPointer: {
              clientX: event.clientX,
              clientY: event.clientY,
            },
            imageWidth: box.width,
            imageHeight: box.height,
          }),
          box,
        )
      : lastDragPointRef.current;

    lastDragPointRef.current = nextPoint ?? null;
    commitDragCapture();
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLDivElement>): void {
    if (interactionMode !== "dragMagnifier") return;

    if (dragPointerIdRef.current === null) {
      event.currentTarget.style.touchAction = "";
      return;
    }

    if (dragPointerIdRef.current !== event.pointerId) return;
    releaseDragCapture(true);
  }

  function releaseDragCapture(hideMagnifier: boolean): void {
    const pointerId = dragPointerIdRef.current;
    const stage = stageRef.current;
    if (pointerId !== null && stage?.hasPointerCapture(pointerId)) {
      try {
        stage.releasePointerCapture(pointerId);
      } catch {
        // Capture may already be gone after WebView cancellation.
      }
    }
    clearDragWatchdogTimer();
    dragPointerIdRef.current = null;
    dragStartRef.current = null;
    lastDragPointRef.current = null;
    if (stage) {
      stage.style.touchAction = "";
    }
    if (hideMagnifier) clearMagnifier();
    if (!hideMagnifier) startIdleCooldown();
  }

  function commitDragCapture(): void {
    if (dragPointerIdRef.current === null) return;
    const point = lastDragPointRef.current;
    if (!point) {
      releaseDragCapture(true);
      return;
    }
    releaseDragCapture(false);
    onPointSelected(point);
    scheduleHideMagnifier();
    startIdleCooldown();
  }

  function clearSwipeWatchdogTimer(): void {
    if (swipeWatchdogTimerRef.current === null) return;
    window.clearTimeout(swipeWatchdogTimerRef.current);
    swipeWatchdogTimerRef.current = null;
  }

  function releaseSwipeHandleDrag(commit = true): void {
    const drag = swipeDragRef.current;
    if (drag) {
      try {
        if (drag.element.hasPointerCapture(drag.pointerId)) {
          drag.element.releasePointerCapture(drag.pointerId);
        }
      } catch {
        // Android WebView 在触摸序列被系统打断后可能已自动释放 capture。
      }
      swipeDragRef.current = null;
      if (commit && drag.moved) {
        swipeOverlayRef.current?.onChangePixels?.({ ...drag.points });
      }
    }
    clearSwipeWatchdogTimer();
    setSwipeDragHandle(null);
    setSwipeDragPreview(null);
  }

  function moveSwipeHandleToClient(clientX: number, clientY: number): void {
    const drag = swipeDragRef.current;
    if (!drag) return;
    const overlay = swipeOverlayRef.current;
    const box = imageBoxRef.current;
    const currentSnapshot = snapshotRef.current;
    if (!overlay || !box || !currentSnapshot) return;
    const point = toClampedSnapshotPointFromClient(
      clientX,
      clientY,
      drag.stage,
      box,
      currentSnapshot,
    );
    if (drag.handle === "start") {
      drag.points.startX = point.x;
      drag.points.startY = point.y;
    } else {
      drag.points.endX = point.x;
      drag.points.endY = point.y;
    }
    drag.moved = true;
    // 拖动过程中仅在画布本地 60fps 预览轨迹，松手时再统一提交草稿，避免逐帧重渲染整页。
    setSwipeDragPreview({ ...drag.points });
  }

  function handleSwipeHandlePointerDown(
    handle: "start" | "end",
    event: ReactPointerEvent<HTMLButtonElement>,
  ): void {
    // 隔离画布外层选点/放大镜：手柄只操作自身轨迹，不触发 handlePointerDown。
    event.stopPropagation();
    event.preventDefault();
    const geometry = swipeGeometryRef.current;
    const overlay = swipeOverlayRef.current;
    const stage = stageRef.current;
    if (
      !geometry ||
      !overlay ||
      !stage ||
      overlay.editable === false ||
      geometry.isPressOnly
    ) {
      return;
    }
    clearSwipeWatchdogTimer();
    const element = event.currentTarget;
    swipeDragRef.current = {
      pointerId: event.pointerId,
      handle,
      element,
      stage,
      moved: false,
      points: {
        startX: geometry.startX,
        startY: geometry.startY,
        endX: geometry.endX,
        endY: geometry.endY,
      },
    };
    try {
      element.setPointerCapture(event.pointerId);
    } catch {
      // Android WebView 可能拒绝在中断的触摸序列中 capture，仍由 window 监听兜底。
    }
    setSwipeDragHandle(handle);
    setSwipeDragPreview({ ...swipeDragRef.current.points });
    swipeWatchdogTimerRef.current = window.setTimeout(() => {
      releaseSwipeHandleDrag(true);
    }, 8000);
  }

  function handleSwipeHandlePointerUp(
    event: ReactPointerEvent<HTMLButtonElement>,
  ): void {
    event.stopPropagation();
    const drag = swipeDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    releaseSwipeHandleDrag(true);
  }

  function handleSwipeHandlePointerCancel(
    event: ReactPointerEvent<HTMLButtonElement>,
  ): void {
    event.stopPropagation();
    const drag = swipeDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    releaseSwipeHandleDrag(false);
  }

  function clearDragWatchdogTimer(): void {
    if (dragWatchdogTimerRef.current === null) return;
    window.clearTimeout(dragWatchdogTimerRef.current);
    dragWatchdogTimerRef.current = null;
  }

  function clearHideMagnifierTimer(): void {
    if (hideMagnifierTimerRef.current === null) return;
    window.clearTimeout(hideMagnifierTimerRef.current);
    hideMagnifierTimerRef.current = null;
  }

  function scheduleHideMagnifier(): void {
    clearHideMagnifierTimer();
    hideMagnifierTimerRef.current = window.setTimeout(() => {
      setMagnifier(null);
      hideMagnifierTimerRef.current = null;
    }, 2000);
  }

  function clearIdleTimer(): void {
    if (idleTimerRef.current === null) return;
    window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = null;
  }

  function startIdleCooldown(): void {
    clearIdleTimer();
    idleTimerRef.current = window.setTimeout(() => {
      nextTouchIsScrollRef.current = true;
      idleTimerRef.current = null;
    }, 2000);
  }

  function updateMagnifierFromClient(
    clientX: number,
    clientY: number,
    stage: HTMLDivElement,
    box: ImageBox,
  ): NodePoint | null {
    const localPoint = toLocalImagePointFromClient(clientX, clientY, stage, box);
    if (!localPoint) {
      clearMagnifier();
      return null;
    }

    const snapshotPoint = localPointToSnapshotPoint(localPoint, box, snapshot);
    const center = computeMagnifierStageCenter({
      imageOffsetLeft: box.offsetLeft,
      imageOffsetTop: box.offsetTop,
      localX: localPoint.localX,
      localY: localPoint.localY,
    });

    applyMagnifier({
      localX: localPoint.localX,
      localY: localPoint.localY,
      stageX: center.stageX,
      stageY: center.stageY,
      snapshotX: snapshotPoint.x,
      snapshotY: snapshotPoint.y,
    });

    return snapshotPoint;
  }

  function updateMagnifierFromLocalPoint(
    localPoint: { localX: number; localY: number },
    box: ImageBox,
  ): NodePoint {
    savedMagnifierLocalRef.current = {
      localX: localPoint.localX,
      localY: localPoint.localY,
    };
    const snapshotPoint = localPointToSnapshotPoint(localPoint, box, snapshot);
    const center = computeMagnifierStageCenter({
      imageOffsetLeft: box.offsetLeft,
      imageOffsetTop: box.offsetTop,
      localX: localPoint.localX,
      localY: localPoint.localY,
    });

    applyMagnifier({
      localX: localPoint.localX,
      localY: localPoint.localY,
      stageX: center.stageX,
      stageY: center.stageY,
      snapshotX: snapshotPoint.x,
      snapshotY: snapshotPoint.y,
    });

    return snapshotPoint;
  }

  return (
    <div className="screenshot-shell">
      <div
        ref={stageRef}
        className={`screenshot-stage ${
          interactionMode === "dragMagnifier" && !magnifierPickDisabled
            ? "screenshot-stage-drag"
            : ""
        } ${magnifier ? "screenshot-stage-magnifying" : ""}`}
        style={magnifierPickDisabled ? { touchAction: "pan-y" } : undefined}
        onClick={handleClick}
        onMouseLeave={() => {
          if (interactionMode !== "dragMagnifier") clearMagnifier();
        }}
        onMouseMove={handleMouseMove}
        onPointerCancel={handlePointerCancel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <img
          ref={imgRef}
          alt="GKD snapshot"
          className="screenshot-image"
          src={snapshot.screenshotUrl}
          onLoad={() => {
            const img = imgRef.current;
            if (img) setImageBox(getContainedImageBox(img));
          }}
        />
        {imageBox &&
          (() => {
            const supportNodes = effectiveValidation(
              selectedCandidate,
              aiValidation,
            ).supportNodes;
            const seenIds = new Set(supportNodes.map((n) => n.id));
            const merged = supportNodes.slice();
            if (extraFeatureNodes) {
              for (let i = 0; i < extraFeatureNodes.length; i += 1) {
                const node = extraFeatureNodes[i];
                if (!seenIds.has(node.id)) {
                  seenIds.add(node.id);
                  merged.push(node);
                }
              }
            }
            return merged.map((node) => (
              <NodeRect
                key={`support-${node.id}`}
                box={imageBox}
                kind="support"
                node={node}
                snapshot={snapshot}
              />
            ));
          })()}
        {imageBox &&
          effectiveValidation(selectedCandidate, aiValidation).clickNodes.map((node) => (
            <NodeRect
              key={`hit-${node.id}`}
              box={imageBox}
              kind="hit"
              node={node}
              snapshot={snapshot}
            />
          ))}
        {imageBox && pickResult && (
          <NodeRect
            box={imageBox}
            kind="picked"
            node={pickResult.pickedNode}
            snapshot={snapshot}
          />
        )}
        {imageBox && swipeGeometry && swipeOverlay && (
          <SwipeOverlay
            box={imageBox}
            dragging={swipeDragHandle !== null}
            geometry={swipeGeometry}
            overlay={swipeOverlay}
            onStartPointerDown={(event) =>
              handleSwipeHandlePointerDown("start", event)}
            onStartPointerUp={handleSwipeHandlePointerUp}
            onStartPointerCancel={handleSwipeHandlePointerCancel}
            onEndPointerDown={(event) =>
              handleSwipeHandlePointerDown("end", event)}
            onEndPointerUp={handleSwipeHandlePointerUp}
            onEndPointerCancel={handleSwipeHandlePointerCancel}
          />
        )}
        {imageBox && magnifier && (
          <Magnifier
            box={imageBox}
            magnifier={magnifier}
            overlayNodes={buildMagnifierOverlayNodes(pickResult, selectedCandidate, aiValidation)}
            screenshotUrl={snapshot.screenshotUrl}
            snapshot={snapshot}
          />
        )}
      </div>
    </div>
  );
}
