/**
 * 应用入口。Android 版（主线）。
 * 桌面版代码已移至 desktop 分支。
 */
import { useEffect } from "react";
import { AndroidLiteApp } from "./components/AndroidLiteApp";
import { openExternalUrl } from "./lib/externalLinks";
import "./styles/legacy-aurora.css";
import "./styles/legacy-layout.css";
import "./styles/polish.css";

export default function App() {
  useEffect(() => {
    function interceptExternalLink(event: MouseEvent) {
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !/^https?:\/\//i.test(href)) return;
      if (openExternalUrl(href)) event.preventDefault();
    }
    document.addEventListener("click", interceptExternalLink);
    return () => document.removeEventListener("click", interceptExternalLink);
  }, []);

  return <AndroidLiteApp />;
}
