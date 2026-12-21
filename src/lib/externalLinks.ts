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
    window.open(href, "_blank", "noopener,noreferrer");
    return true;
  } catch (_) {
    return false;
  }
}
