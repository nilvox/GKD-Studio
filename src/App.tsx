/**
 * 应用入口。Android 版（主线）。
 * 桌面版代码已移至 desktop 分支。
 */
import { AndroidLiteApp } from "./components/AndroidLiteApp";
import "./styles/legacy-aurora.css";
import "./styles/legacy-layout.css";
import "./styles/polish.css";

export default function App() {
  return <AndroidLiteApp />;
}
