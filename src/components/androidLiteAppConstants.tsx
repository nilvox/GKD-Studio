/** Split from AndroidLiteApp.tsx — behavior preserved; public API is re-exported by ./AndroidLiteApp. */
import { BookOpen, Camera, ListChecks, Settings } from "lucide-react";
import type { AndroidMainView } from "./android/workspaceTypes";

export const MAIN_NAV_ITEMS: ReadonlyArray<{
  id: "home" | "library" | "tests" | "settings";
  label: string;
  Icon: typeof Camera;
}> = [
  { id: "home", label: "快照", Icon: Camera },
  { id: "library", label: "规则库", Icon: BookOpen },
  { id: "tests", label: "测试", Icon: ListChecks },
  { id: "settings", label: "设置", Icon: Settings },
];

export const VIEW_TITLES: Record<Exclude<AndroidMainView, "workspace">, string> = {
  home: "GKD 规则工作室",
  library: "订阅规则库",
  tests: "测试管理",
  settings: "设置",
};

export function readBrowserPreviewOptions(): { fixtureUrl: string } {
  return {
    fixtureUrl: import.meta.env.DEV
      ? import.meta.env.VITE_GKD_PREVIEW_FIXTURE?.trim() ?? "" : "",
  };
}

export const BROWSER_PREVIEW = readBrowserPreviewOptions();

export const MAIN_TRANSIENT_MS = 2500;
