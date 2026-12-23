import { useEffect, useRef, useState } from "react";
import { Check, Copy, X } from "lucide-react";
import { copyTextToClipboard } from "../lib/clipboard";
import { redactSecrets } from "../lib/secretRedaction";
import type { AiUiMessage } from "../lib/aiUiShared";

export interface AndroidAiConfigToastProps {
  message: AiUiMessage;
  secrets: string[];
  onDismiss: () => void;
}

export function AndroidAiConfigToast({
  message,
  secrets,
  onDismiss,
}: AndroidAiConfigToastProps) {
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    },
    [],
  );

  return (
    <div
      aria-live="polite"
      className="android-message android-main-toast android-ai-config-toast"
      role="status"
    >
      <span className="android-main-toast-body">{message.text}</span>
      {message.isError && (
        <button
          aria-label="复制详细报错"
          className="android-main-toast-close"
          title="复制脱敏后的详细报错"
          type="button"
          onClick={() => {
            void copyTextToClipboard(
              redactSecrets(message.text, { secrets }),
            );
            setCopied(true);
            if (copiedTimerRef.current !== null) {
              window.clearTimeout(copiedTimerRef.current);
            }
            copiedTimerRef.current = window.setTimeout(() => {
              copiedTimerRef.current = null;
              setCopied(false);
            }, 1500);
          }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      )}
      <button
        aria-label="关闭模型配置提示"
        className="android-main-toast-close"
        type="button"
        onClick={onDismiss}
      >
        <X size={15} />
      </button>
    </div>
  );
}
