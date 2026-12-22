/**
 * 应用入口。Android 版（主线）。
 * 桌面版代码已移至 desktop 分支。
 */
import { useEffect } from "react";
import { AndroidLiteApp } from "./components/AndroidLiteApp";
import { attachExternalLinkInterceptor } from "./lib/externalLinks";
import "./styles/legacy-aurora.css";
import "./styles/legacy-layout.css";
import "./styles/polish.css";

export default function App() {
  useEffect(() => {
    return attachExternalLinkInterceptor(document);
  }, []);

  return <AndroidLiteApp />;
}
