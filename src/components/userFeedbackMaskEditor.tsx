/** Split from UserFeedbackPanel.tsx — behavior preserved; public API is re-exported by ./UserFeedbackPanel. */
import { useEffect, useRef } from "react";
import { Check, Undo2 } from "lucide-react";
import { useRedactionCanvas } from "./useRedactionCanvas";
import { type FeedbackRect } from "../lib/userFeedback";
import { MASK_MIN_DRAG_SCREEN_PX } from "./userFeedbackShared";

export function MaskEditor({ sourceUrl, initialRects, fixedRects, onCancel, onComplete }: {
  sourceUrl: string; initialRects: FeedbackRect[]; fixedRects: FeedbackRect[]; onCancel: () => void;
  onComplete: (value: FeedbackRect[]) => void;
}) {
  const editor = useRef<HTMLDivElement>(null);
  const {
    canvasRef: canvas,
    imageRef: image,
    imageReady: loaded,
    loadError: imageError,
    rects,
    canUndo,
    commitRects,
    undo,
    pointerHandlers,
  } = useRedactionCanvas({
    sourceUrl,
    initialRects,
    fixedRects,
    maxPixels: 24000000,
    minScreenDragPx: MASK_MIN_DRAG_SCREEN_PX,
    loadErrorMessage: "截图加载失败，请返回后重新打开快照。",
    oversizeErrorMessage: "截图尺寸过大，无法安全编辑。",
    onEscape: onCancel,
    escapeCapture: true,
  });

  useEffect(() => {
    editor.current?.focus();
  }, []);

  function handleTab(event: React.KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== "Tab") return;
    const focusable = Array.from(editor.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === editor.current)) {
      event.preventDefault(); last.focus();
    }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  return <div ref={editor} className="user-feedback-mask-editor" role="dialog" aria-label="截图打码"
    aria-modal="true" tabIndex={-1} onKeyDown={handleTab}>
    <header className="user-feedback-mask-head">
      <strong>截图打码</strong>
      <button className="android-button" type="button" onClick={onCancel}>取消</button>
    </header>
    <div className="user-feedback-mask-stage">
      {imageError && <p className="user-feedback-notice" role="alert">{imageError}</p>}
      <canvas ref={canvas} role="img" aria-label="拖动框选截图打码区域" hidden={!loaded} {...pointerHandlers} />
    </div>
    <footer className="user-feedback-mask-toolbar">
      <button className="android-button" type="button" disabled={!canUndo} onClick={undo}><Undo2 size={15} />撤销</button>
      <button className="android-button" type="button" disabled={!loaded} onClick={() => {
        const img = image.current;
        if (img) commitRects([{ x: 0, y: 0, width: img.naturalWidth, height: img.naturalHeight }]);
      }}>遮住整张截图</button>
      <span>手动框选 {rects.length} 处 · 自动遮挡 {fixedRects.length} 处</span>
      <button className="android-button android-button-primary" type="button" disabled={!loaded}
        onClick={() => onComplete(rects)}><Check size={15} />完成</button>
    </footer>
  </div>;
}
