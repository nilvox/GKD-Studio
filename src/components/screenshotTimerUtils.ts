import type { MutableRefObject } from "react";

export function clearTimerRef(ref: MutableRefObject<number | null>): void {
  if (ref.current === null) return;
  window.clearTimeout(ref.current);
  ref.current = null;
}

export function scheduleHideMagnifierTimer(
  ref: MutableRefObject<number | null>,
  setMagnifier: (value: null) => void,
): void {
  clearTimerRef(ref);
  ref.current = window.setTimeout(() => {
    setMagnifier(null);
    ref.current = null;
  }, 2000);
}

export function startIdleTimer(
  ref: MutableRefObject<number | null>,
  nextTouchIsScrollRef: MutableRefObject<boolean>,
): void {
  clearTimerRef(ref);
  ref.current = window.setTimeout(() => {
    nextTouchIsScrollRef.current = true;
    ref.current = null;
  }, 2000);
}
