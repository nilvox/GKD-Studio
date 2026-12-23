/** 跨平台剪贴板：安卓 WebView 桥 → GkdAndroidBridge.copyToClipboard，桌面 fallback 到 navigator.clipboard。 */
export async function copyTextToClipboard(text: string): Promise<void> {
  const bridge = window.GkdAndroidBridge;
  if (typeof bridge?.copyToClipboard === "function") {
    try {
      bridge.copyToClipboard(text);
      return;
    } catch {
      // 原生桥异常时继续走浏览器剪贴板或 textarea 回退。
    }
  }

  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // 权限拒绝、非安全上下文或旧 WebView 时继续回退。
    }
  }

  if (!copyWithTextareaFallback(text)) {
    throw new Error("复制失败，请长按文本手动复制");
  }
}

function copyWithTextareaFallback(text: string): boolean {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}
