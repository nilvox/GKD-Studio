/** Split from userFeedbackDiagnostics.ts — behavior preserved; public API is re-exported by ./userFeedbackDiagnostics. */
import type { FeedbackEnvCssSupports, NativeFeedbackDiagnostics } from "./userFeedbackTypes";

export function parseUaChromeMajor(userAgent: string): number | undefined {
  if (typeof userAgent !== "string" || !userAgent) return undefined;
  const match = /(?:Chrome|Chromium)\/(\d{1,4})/i.exec(userAgent);
  if (!match) return undefined;
  const major = Number.parseInt(match[1], 10);
  return Number.isInteger(major) && major > 0 && major <= 10_000 ? major : undefined;
}

export function mergeFeedbackSystemVersion(
  initialUserAgent: string,
  nativeDiagnostics: NativeFeedbackDiagnostics | null | undefined,
): string {
  const safeUa = (initialUserAgent || "").trim().slice(0, 500);
  const nativeSystem = (nativeDiagnostics?.systemVersion || "").trim();
  if (!nativeSystem) {
    return safeUa;
  }
  const webViewVersion = (nativeDiagnostics?.webViewVersion || "").trim();
  if (webViewVersion) {
    return `${nativeSystem} · WebView ${webViewVersion}`.slice(0, 500);
  }
  const nativeMajor = nativeDiagnostics?.webViewMajor;
  if (
    typeof nativeMajor === "number" &&
    Number.isInteger(nativeMajor) &&
    nativeMajor > 0
  ) {
    return `${nativeSystem} · Chrome/${nativeMajor}`.slice(0, 500);
  }
  const uaMajor = parseUaChromeMajor(safeUa);
  if (uaMajor !== undefined) {
    return `${nativeSystem} · Chrome/${uaMajor}`.slice(0, 500);
  }
  return nativeSystem.slice(0, 500);
}

export function detectCssSupports(): FeedbackEnvCssSupports {
  if (typeof CSS === "undefined" || typeof CSS.supports !== "function") {
    return {};
  }
  const safeCheck = (fn: () => boolean): boolean => {
    try {
      return Boolean(fn());
    } catch {
      return false;
    }
  };
  return {
    flexGap: safeCheck(
      () => CSS.supports("display", "flex") && CSS.supports("gap", "1px"),
    ),
    inset: safeCheck(() => CSS.supports("inset", "0")),
    has: safeCheck(() => CSS.supports("selector(:has(*))")),
    dvh: safeCheck(() => CSS.supports("height", "100dvh")),
    overflowClip: safeCheck(() => CSS.supports("overflow-x", "clip")),
  };
}
