/**
 * 统一模态层（Dialog / Sheet / 全屏确认页共用）。
 *
 * 所有会遮挡主界面的弹层都通过这里挂到 #app-modal-root：
 * 1. 弹层位于 React 应用根节点之外，不受工作区/画布/底栏的 stacking context 影响；
 * 2. 打开期间主应用 #root 进入 inert，并在旧 WebView 上降级为 pointer-events:none；
 * 3. 锁定根文档与主壳滚动并恢复原值，杜绝点击穿透与滚动穿透；
 * 4. 弹层仍位于 <html data-preset data-mode> 下，主题 Token 与明暗模式照常继承。
 */
import {
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import "../styles/modal-root.css";

interface IsolationSnapshot {
  root: HTMLElement | null;
  rootPointerEvents: string;
  rootInert: boolean | null;
  htmlOverflow: string;
  bodyOverflow: string;
  htmlOverscroll: string;
  bodyOverscroll: string;
  appScroller: HTMLElement | null;
  appOverflowY: string;
  appScrollTop: number;
}

let activeModalLayers = 0;
let isolationSnapshot: IsolationSnapshot | null = null;

function acquireModalIsolation(): () => void {
  if (activeModalLayers === 0 && typeof document !== "undefined") {
    const root = document.getElementById("root");
    const html = document.documentElement;
    const body = document.body;
    const appScroller = document.querySelector<HTMLElement>(".android-shell");
    isolationSnapshot = {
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
    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    if (appScroller) appScroller.style.overflowY = "hidden";
  }
  activeModalLayers += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeModalLayers = Math.max(0, activeModalLayers - 1);
    if (activeModalLayers !== 0 || !isolationSnapshot || typeof document === "undefined") {
      return;
    }
    const snapshot = isolationSnapshot;
    isolationSnapshot = null;
    const html = document.documentElement;
    const body = document.body;
    if (snapshot.root) {
      snapshot.root.style.pointerEvents = snapshot.rootPointerEvents;
      if (snapshot.rootInert !== null && "inert" in snapshot.root) {
        (snapshot.root as HTMLElement & { inert: boolean }).inert = snapshot.rootInert;
      }
    }
    html.style.overflow = snapshot.htmlOverflow;
    body.style.overflow = snapshot.bodyOverflow;
    html.style.overscrollBehavior = snapshot.htmlOverscroll;
    body.style.overscrollBehavior = snapshot.bodyOverscroll;
    if (snapshot.appScroller) {
      snapshot.appScroller.style.overflowY = snapshot.appOverflowY;
      snapshot.appScroller.scrollTop = snapshot.appScrollTop;
    }
  };
}

function ensureModalRoot(): HTMLElement {
  const existing = document.getElementById("app-modal-root");
  if (existing) return existing;
  const host = document.createElement("div");
  host.id = "app-modal-root";
  document.body.appendChild(host);
  return host;
}

export function ModalLayer({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const nextHost = ensureModalRoot();
    setHost(nextHost);
    return acquireModalIsolation();
  }, []);

  // 首帧/服务端渲染先保留在原位置，layoutEffect 同步切到 body 下的模态根。
  if (!host) return <>{children}</>;
  return createPortal(children, host);
}
