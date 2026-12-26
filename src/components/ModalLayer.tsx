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
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import "../styles/modal-root.css";
import {
  acquireOverlayIsolation,
  isTopOverlayLayer,
  type OverlayIsolationHandle,
} from "./hooks/overlayIsolation";

interface ModalLayerContextValue {
  layerRef: MutableRefObject<OverlayIsolationHandle | null>;
}

const ModalLayerContext = createContext<ModalLayerContextValue | null>(null);

/**
 * 在弹层内注册 Escape 关闭逻辑：只由当前最顶层弹层响应，并跳过已被内部
 * 控件（如搜索框/模型选择器）preventDefault 的事件。
 */
export function useModalLayerEscape(onEscape: () => void, enabled = true): void {
  const context = useContext(ModalLayerContext);
  const handlerRef = useRef(onEscape);
  handlerRef.current = onEscape;

  useEffect(() => {
    if (!enabled) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const layer = context?.layerRef.current ?? null;
      if (layer && !isTopOverlayLayer(layer)) return;
      event.preventDefault();
      event.stopPropagation();
      handlerRef.current();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, context]);
}

function ensureModalRoot(): HTMLElement {
  const existing = document.getElementById("app-modal-root");
  if (existing) return existing;
  const host = document.createElement("div");
  host.id = "app-modal-root";
  document.body.appendChild(host);
  return host;
}

export function ModalLayer({
  children,
  onEscape,
}: {
  children: ReactNode;
  onEscape?: () => void;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const layerRef = useRef<OverlayIsolationHandle | null>(null);
  const onEscapeRef = useRef(onEscape);

  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  // 根节点创建放在 layout effect 内，避免在 render 阶段产生 DOM 副作用；
  // 与 0.3.2 相同：宿主创建与隔离获取在同一个 layout effect 内原子完成，
  // 弹层首次绘制前隔离层已生效，不存在“已挂到模态根但尚未隔离”的中间帧。
  useLayoutEffect(() => {
    if (typeof document === "undefined" || !document.body) return;
    setHost(ensureModalRoot());
    const layer = acquireOverlayIsolation();
    layerRef.current = layer;
    return () => {
      layerRef.current = null;
      layer.release();
    };
  }, []);

  // Escape 必须注册在拥有自己的 layerRef 的 ModalLayer 内部。此前由外层
  // 组件调用 useModalLayerEscape 时会拿到更外层弹层的 layerRef，叠层后
  // 当前层判断失败，Escape 会关掉下层抽屉或完全无响应。
  useEffect(() => {
    if (!host || !onEscape) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const layer = layerRef.current;
      if (!layer || !isTopOverlayLayer(layer)) return;
      event.preventDefault();
      event.stopPropagation();
      onEscapeRef.current?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [host, onEscape]);

  if (!host) {
    // 静态渲染（测试）没有 DOM，保留 children 供 SSR/标记断言使用。
    if (typeof document === "undefined") return <>{children}</>;
    return null;
  }
  const contextValue: ModalLayerContextValue = { layerRef };
  return createPortal(
    <ModalLayerContext.Provider value={contextValue}>
      {children}
    </ModalLayerContext.Provider>,
    host,
  );
}
