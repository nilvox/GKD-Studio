/**
 * 统一打开外部链接。
 * Android App 内始终交给系统浏览器/对应应用，绝不在 WebView 内打开 GitHub 等外部页面，
 * 避免用户进入网页后无法返回或无法下载 APK。
 */
export function openExternalUrl(url: string): boolean {
  const href = url.trim();
  if (!/^https?:\/\//i.test(href)) return false;
  try {
    const bridge = window.GkdAndroidBridge;
    if (bridge && typeof bridge.openExternalUrl === "function") {
      bridge.openExternalUrl(href);
      return true;
    }
  } catch (_) {
    // 桥接失败时继续走浏览器兜底
  }
  try {
    const opened = window.open(href, "_blank", "noopener,noreferrer");
    if (!opened) {
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    }
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * 安装全局外链点击拦截。
 * 已被应用内逻辑处理（preventDefault）的点击不再转交浏览器。
 */
export function attachExternalLinkInterceptor(
  doc: Pick<Document, "addEventListener" | "removeEventListener">,
  openExternal: (url: string) => boolean = openExternalUrl,
): () => void {
  function interceptExternalLink(event: MouseEvent): void {
    if (event.defaultPrevented) return;
    if (
      (event.button !== undefined && event.button !== 0) ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
    ) return;
    const target = event.target as Element | null;
    const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute("href");
    if (!href || !/^https?:\/\//i.test(href)) return;
    if (openExternal(href)) event.preventDefault();
  }

  doc.addEventListener("click", interceptExternalLink);
  return () => doc.removeEventListener("click", interceptExternalLink);
}
