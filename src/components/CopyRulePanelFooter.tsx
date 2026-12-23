/** Extracted view block from CopyRulePanel; behavior preserved. */
import { Bug, Check, Copy } from "lucide-react";
import type { CopyRulePanelController } from "./useCopyRulePanelController";
import type { CopyRulePanelProps } from "./copyRulePanelShared";

export function CopyRulePanelFooter({ controller, panel }: { controller: CopyRulePanelController; panel: CopyRulePanelProps }) {
  const { copyState, lastCopyPointerRef, copyDisabled, draftForTest, handleCopy, footerStatus } = controller;
  const { onStartTest, onClose } = panel;
  return (
    <>
        <footer className="copy-rule-panel-footer">
          <span
            className={
              "copy-rule-panel-footer-status" +
              (copyState === "ok" ? " ok" : copyState === "fail" ? " fail" : "")
            }
            role="status"
          >
            {footerStatus}
          </span>
          <div className="copy-rule-panel-actions">
            <button type="button" className="copy-rule-panel-button" onClick={onClose}>
              取消
            </button>
            {onStartTest && draftForTest ? (
              <button
                type="button"
                className="copy-rule-panel-button"
                onClick={() => {
                  if (draftForTest) onStartTest(draftForTest);
                }}
              >
                <Bug size={14} aria-hidden="true" />
                推入测试
              </button>
            ) : null}
            <button
              type="button"
              className={"copy-rule-panel-button primary" + (copyState === "ok" ? " is-copied" : "")}
              disabled={copyDisabled}
              onPointerUp={(event) => {
                if (event.pointerType !== "touch") return;
                lastCopyPointerRef.current = Date.now();
                void handleCopy();
              }}
              onClick={() => {
                // 触摸设备上 pointerup 已经触发复制，忽略紧随其后的 click。
                if (Date.now() - lastCopyPointerRef.current < 600) return;
                void handleCopy();
              }}
            >
              {copyState === "ok" ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              {copyState === "copying" ? "复制中…" : copyState === "ok" ? "已复制" : "复制规则"}
            </button>
          </div>
        </footer>
    </>
  );
}
