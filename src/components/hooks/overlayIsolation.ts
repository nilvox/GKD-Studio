/**
 * 弹层共享隔离层：统一管理 #root inert / pointer-events、html/body 滚动锁与
 * .android-shell 滚动位置。使用栈式引用计数，保证 ModalLayer 与 SheetSelectHost
 * 以任意嵌套顺序打开/关闭时，只在最后一个弹层释放时恢复原始快照。
 */

interface OverlaySnapshot {
  root: HTMLElement | null;
  rootPointerEvents: string;
  rootInert: boolean | null;
  htmlOverflow: string;
  htmlOverscroll: string;
  bodyOverflow: string;
  bodyOverscroll: string;
  appScroller: HTMLElement | null;
  appOverflowY: string;
  appScrollTop: number;
}

export interface OverlayIsolationHandle {
  readonly token: symbol;
  release: () => void;
}

let activeLayers = 0;
let snapshot: OverlaySnapshot | null = null;
let layerStack: symbol[] = [];

export function isTopOverlayLayer(
  handle: OverlayIsolationHandle | symbol | null | undefined,
): boolean {
  if (!handle || layerStack.length === 0) return false;
  const token = typeof handle === "symbol" ? handle : handle.token;
  return layerStack[layerStack.length - 1] === token;
}

export function acquireOverlayIsolation(): OverlayIsolationHandle {
  const token = Symbol("overlay-layer");
  if (activeLayers === 0 && typeof document !== "undefined") {
    const root = document.getElementById("root");
    const html = document.documentElement;
    const body = document.body;
    const appScroller = document.querySelector<HTMLElement>(".android-shell");
    snapshot = {
      root,
      rootPointerEvents: root?.style.pointerEvents ?? "",
      rootInert:
        root && "inert" in root
          ? Boolean((root as HTMLElement & { inert: boolean }).inert)
          : null,
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      htmlOverscroll: html.style.overscrollBehavior,
      bodyOverscroll: body.style.overscrollBehavior,
      appScroller,
      appOverflowY: appScroller?.style.overflowY ?? "",
      appScrollTop: appScroller?.scrollTop ?? 0,
    };
    if (root) {
      root.style.pointerEvents = "none";
      if ("inert" in root) {
        (root as HTMLElement & { inert: boolean }).inert = true;
      }
    }
    // 这里必须使用 hidden，不能使用 clip：
    // .android-shell 是应用唯一的滚动容器，而 clip 会让它不再是滚动容器，
    // 写入 overflow 时 scrollTop 会被归零且丢失，关闭弹层后页面停回顶部。
    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    if (appScroller) appScroller.style.overflowY = "hidden";
  }
  activeLayers += 1;
  layerStack = [...layerStack, token];

  let released = false;
  return {
    token,
    release() {
      if (released) return;
      released = true;
      layerStack = layerStack.filter((item) => item !== token);
      activeLayers = Math.max(0, activeLayers - 1);
      if (activeLayers !== 0 || !snapshot || typeof document === "undefined") {
        return;
      }
      const previous = snapshot;
      snapshot = null;
      const html = document.documentElement;
      const body = document.body;
      if (previous.root) {
        previous.root.style.pointerEvents = previous.rootPointerEvents;
        if (previous.rootInert !== null && "inert" in previous.root) {
          (previous.root as HTMLElement & { inert: boolean }).inert =
            previous.rootInert;
        }
      }
      html.style.overflow = previous.htmlOverflow;
      body.style.overflow = previous.bodyOverflow;
      html.style.overscrollBehavior = previous.htmlOverscroll;
      body.style.overscrollBehavior = previous.bodyOverscroll;
      if (previous.appScroller) {
        previous.appScroller.style.overflowY = previous.appOverflowY;
        previous.appScroller.scrollTop = previous.appScrollTop;
      }
    },
  };
}
