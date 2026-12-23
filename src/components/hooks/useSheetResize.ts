import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
  TouchEvent as ReactTouchEvent,
} from "react";
import {
  computeKeyboardResizedSheetHeight,
  computeResizedSheetHeight,
} from "../../lib/sheetResize";

interface SheetDragState {
  startY: number;
  startHeight: number;
  pointerId: number | null;
  touchId: number | null;
}

/**
 * 给底部抽屉把手提供可停任意高度的拖动能力。
 * 指针事件优先；没有 PointerEvent 的旧 WebView 回退到 touch 事件。
 */
export function useSheetResize<T extends HTMLElement = HTMLElement>(
  open = true,
  minHeight = 160,
  options: {
    initialRatio?: number;
    collapseBelow?: number;
    onCollapse?: () => void;
  } = {},
) {
  const panelRef: RefObject<T | null> = useRef<T | null>(null);
  const dragRef = useRef<SheetDragState | null>(null);
  const heightRef = useRef<number | null>(null);
  const initialHeight = () => {
    if (!options.initialRatio || typeof window === "undefined") return null;
    return Math.round(window.innerHeight * options.initialRatio);
  };
  const [sheetHeight, setSheetHeight] = useState<number | null>(initialHeight);
  const [dragging, setDragging] = useState(false);

  const finishDrag = useCallback(() => {
    const finalHeight = heightRef.current;
    dragRef.current = null;
    setDragging(false);
    if (
      options.collapseBelow !== undefined &&
      finalHeight !== null &&
      finalHeight < options.collapseBelow
    ) {
      options.onCollapse?.();
    }
  }, [options.collapseBelow, options.onCollapse]);

  useEffect(() => {
    if (!open) {
      dragRef.current = null;
      heightRef.current = null;
      setDragging(false);
      setSheetHeight(initialHeight());
    }
  }, [open]);

  function beginDrag(clientY: number, pointerId: number | null, touchId: number | null) {
    const panel = panelRef.current;
    if (!panel) return;
    const startHeight = panel.getBoundingClientRect().height;
    if (!Number.isFinite(startHeight) || startHeight <= 0) return;
    dragRef.current = { startY: clientY, startHeight, pointerId, touchId };
    heightRef.current = Math.round(startHeight);
    setSheetHeight(Math.round(startHeight));
    setDragging(true);
  }

  function moveDrag(clientY: number) {
    const drag = dragRef.current;
    if (!drag) return;
    const next = computeResizedSheetHeight({
      startHeight: drag.startHeight,
      startY: drag.startY,
      currentY: clientY,
      viewportHeight: window.innerHeight,
      minHeight,
    });
    heightRef.current = next;
    setSheetHeight(next);
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Android WebView 在中断的触摸序列中可能拒绝 capture。
    }
    beginDrag(event.clientY, event.pointerId, null);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    moveDrag(event.clientY);
  }

  function onPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // capture 可能已经随触摸结束自动释放。
    }
    finishDrag();
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!open) return;
    if (
      event.key !== "ArrowUp" &&
      event.key !== "ArrowDown" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    event.preventDefault();
    const panel = panelRef.current;
    const currentHeight =
      heightRef.current ??
      panel?.getBoundingClientRect().height ??
      minHeight;
    const nextHeight = computeKeyboardResizedSheetHeight({
      currentHeight,
      key: event.key,
      viewportHeight: window.innerHeight,
      minHeight,
    });
    heightRef.current = nextHeight;
    setSheetHeight(nextHeight);
    if (
      options.collapseBelow !== undefined &&
      nextHeight < options.collapseBelow
    ) {
      options.onCollapse?.();
    }
  }

  function onTouchStart(event: ReactTouchEvent<HTMLDivElement>) {
    if (typeof window !== "undefined" && "PointerEvent" in window) return;
    const touch = event.touches[0];
    if (!touch) return;
    event.preventDefault();
    event.stopPropagation();
    beginDrag(touch.clientY, null, touch.identifier);
  }

  function onTouchMove(event: ReactTouchEvent<HTMLDivElement>) {
    if (typeof window !== "undefined" && "PointerEvent" in window) return;
    const drag = dragRef.current;
    if (!drag || drag.touchId === null) return;
    const touch = Array.from(event.touches).find((item) => item.identifier === drag.touchId);
    if (!touch) return;
    event.preventDefault();
    moveDrag(touch.clientY);
  }

  function onTouchEnd(event: ReactTouchEvent<HTMLDivElement>) {
    if (typeof window !== "undefined" && "PointerEvent" in window) return;
    const drag = dragRef.current;
    if (!drag || drag.touchId === null) return;
    if (Array.from(event.touches).some((item) => item.identifier === drag.touchId)) return;
    finishDrag();
  }

  const panelStyle: CSSProperties = {
    height: sheetHeight === null ? undefined : `${sheetHeight}px`,
    maxHeight: "100vh",
    transition: dragging ? "none" : undefined,
  };

  return {
    panelRef,
    panelStyle,
    dragging,
    handleProps: {
      role: "separator" as const,
      tabIndex: 0,
      "aria-label": "调整面板高度（方向键上下，Home 最小，End 最大）",
      "aria-orientation": "horizontal" as const,
      onKeyDown,
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    },
  };
}
