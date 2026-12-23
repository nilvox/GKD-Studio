/** Split from userFeedbackDiagnostics.ts — behavior preserved; public API is re-exported by ./userFeedbackDiagnostics. */
import envContract from "../../server/feedback/app/context_env_contract.json";
import { sanitizeFeedbackText } from "./userFeedbackRedaction";
import type { CollectFeedbackEnvOptions, FeedbackEnvAppearance, FeedbackEnvCssSupports, FeedbackEnvDiagnostics, FeedbackLayoutAuditItem } from "./userFeedbackTypes";
import { ENV_APPEARANCE_MAX_TEXT_LENGTH, ENV_LIMITS, MAX_ENV_JSON_BYTES, MAX_LAYOUT_AUDIT_ITEMS, MAX_RECENT_ERRORS, MAX_RECENT_ERROR_LENGTH } from "./feedbackDiagnosticsShared";
import { parseUaChromeMajor } from "./feedbackDiagnosticsBrowser";
import { clampNumber, isFiniteInRange, utf8ByteLength } from "./feedbackDiagnosticsValidation";

export function collectFeedbackEnvDiagnostics(
  options: CollectFeedbackEnvOptions,
): FeedbackEnvDiagnostics {
  const env: FeedbackEnvDiagnostics = {};
  const native = options.nativeDiagnostics;
  const secrets = options.secrets ?? [];
  const sensitiveTexts = options.sensitiveTexts ?? [];

  if (native?.webViewPackage && native.webViewPackage.trim()) {
    env.webViewPackage = native.webViewPackage
      .trim()
      .slice(0, ENV_LIMITS.webViewPackageMaxLength);
  }
  if (native?.webViewVersion && native.webViewVersion.trim()) {
    env.webViewVersion = native.webViewVersion
      .trim()
      .slice(0, ENV_LIMITS.webViewVersionMaxLength);
  }
  if (
    typeof native?.webViewMajor === "number" &&
    Number.isInteger(native.webViewMajor) &&
    native.webViewMajor >= ENV_LIMITS.webViewMajorMin &&
    native.webViewMajor <= ENV_LIMITS.webViewMajorMax
  ) {
    env.webViewMajor = native.webViewMajor;
  }
  const uaChromeMajor = parseUaChromeMajor(options.userAgent ?? "");
  if (uaChromeMajor !== undefined) {
    env.uaChromeMajor = uaChromeMajor;
  }
  if (
    isFiniteInRange(
      options.viewportWidth,
      ENV_LIMITS.viewportMin,
      ENV_LIMITS.viewportMax,
    )
  ) {
    env.viewportWidth = Math.round(options.viewportWidth);
  }
  if (
    isFiniteInRange(
      options.viewportHeight,
      ENV_LIMITS.viewportMin,
      ENV_LIMITS.viewportMax,
    )
  ) {
    env.viewportHeight = Math.round(options.viewportHeight);
  }
  if (
    isFiniteInRange(
      options.devicePixelRatio,
      ENV_LIMITS.devicePixelRatioMin,
      ENV_LIMITS.devicePixelRatioMax,
    )
  ) {
    env.devicePixelRatio = Math.round(options.devicePixelRatio * 100) / 100;
  }
  if (
    isFiniteInRange(
      native?.fontScale,
      ENV_LIMITS.fontScaleMin,
      ENV_LIMITS.fontScaleMax,
    ) &&
    native!.fontScale! > 0
  ) {
    env.fontScale = Math.round(native!.fontScale! * 1000) / 1000;
  }
  if (
    typeof native?.densityDpi === "number" &&
    Number.isInteger(native.densityDpi) &&
    native.densityDpi > ENV_LIMITS.densityDpiMin &&
    native.densityDpi <= ENV_LIMITS.densityDpiMax
  ) {
    env.densityDpi = native.densityDpi;
  }
  if (
    typeof native?.smallestScreenWidthDp === "number" &&
    Number.isInteger(native.smallestScreenWidthDp) &&
    native.smallestScreenWidthDp > ENV_LIMITS.smallestScreenWidthDpMin &&
    native.smallestScreenWidthDp <= ENV_LIMITS.smallestScreenWidthDpMax
  ) {
    env.smallestScreenWidthDp = native.smallestScreenWidthDp;
  }

  if (options.appearance) {
    const app: FeedbackEnvAppearance = {};
    if (
      typeof options.appearance.preset === "string" &&
      options.appearance.preset.trim()
    ) {
      app.preset = options.appearance.preset
        .trim()
        .slice(0, ENV_APPEARANCE_MAX_TEXT_LENGTH);
    }
    if (
      typeof options.appearance.colorMode === "string" &&
      options.appearance.colorMode.trim()
    ) {
      app.colorMode = options.appearance.colorMode
        .trim()
        .slice(0, ENV_APPEARANCE_MAX_TEXT_LENGTH);
    }
    if (
      typeof options.appearance.resolvedMode === "string" &&
      options.appearance.resolvedMode.trim()
    ) {
      app.resolvedMode = options.appearance.resolvedMode
        .trim()
        .slice(0, ENV_APPEARANCE_MAX_TEXT_LENGTH);
    }
    if (
      typeof options.appearance.font === "string" &&
      options.appearance.font.trim()
    ) {
      app.font = options.appearance.font
        .trim()
        .slice(0, ENV_APPEARANCE_MAX_TEXT_LENGTH);
    }
    if (Object.keys(app).length > 0) {
      env.appearance = app;
    }
  }

  if (options.cssSupports) {
    const supports: FeedbackEnvCssSupports = {};
    for (const key of envContract.cssSupportsKeys as Array<
      keyof FeedbackEnvCssSupports
    >) {
      if (typeof options.cssSupports[key] === "boolean") {
        supports[key] = options.cssSupports[key];
      }
    }
    if (Object.keys(supports).length > 0) {
      env.cssSupports = supports;
    }
  }

  if (Array.isArray(options.recentErrors) && options.recentErrors.length > 0) {
    const cleaned = options.recentErrors
      .filter(
        (item): item is string =>
          typeof item === "string" && item.trim().length > 0,
      )
      .slice(-MAX_RECENT_ERRORS)
      .map((item) =>
        sanitizeFeedbackText(
          item.trim().replace(/\s+/g, " "),
          secrets,
          sensitiveTexts,
        ).slice(0, MAX_RECENT_ERROR_LENGTH),
      );
    if (cleaned.length > 0) {
      env.recentErrors = cleaned;
    }
  }

  if (Array.isArray(options.layoutAudit) && options.layoutAudit.length > 0) {
    const cleanedAudit: FeedbackLayoutAuditItem[] = [];
    const dimMin = ENV_LIMITS.layoutAuditDimensionMin;
    const dimMax = ENV_LIMITS.layoutAuditDimensionMax;
    for (const item of options.layoutAudit.slice(0, MAX_LAYOUT_AUDIT_ITEMS)) {
      if (!item || typeof item.tag !== "string") continue;
      cleanedAudit.push({
        tag: item.tag
          .trim()
          .toLowerCase()
          .slice(0, ENV_LIMITS.layoutAuditTagMaxLength),
        className: sanitizeFeedbackText(
          (item.className || "").trim().replace(/\s+/g, " "),
          secrets,
          sensitiveTexts,
        ).slice(0, ENV_LIMITS.layoutAuditClassNameMaxLength),
        width: clampNumber(item.width, dimMin, dimMax),
        height: clampNumber(item.height, dimMin, dimMax),
        scrollWidth: clampNumber(item.scrollWidth, dimMin, dimMax),
        clientWidth: clampNumber(item.clientWidth, dimMin, dimMax),
      });
    }
    if (cleanedAudit.length > 0) {
      env.layoutAudit = cleanedAudit;
    }
  }

  // 保底确保 env JSON 序列化后不超过 4096 字节。
  while (utf8ByteLength(JSON.stringify(env)) > MAX_ENV_JSON_BYTES) {
    if (env.layoutAudit && env.layoutAudit.length > 0) {
      env.layoutAudit = env.layoutAudit.slice(0, -1);
      if (env.layoutAudit.length === 0) delete env.layoutAudit;
      continue;
    }
    if (env.recentErrors && env.recentErrors.length > 0) {
      env.recentErrors = env.recentErrors.slice(1);
      if (env.recentErrors.length === 0) delete env.recentErrors;
      continue;
    }
    const fallbackKey = (
      [
        "appearance",
        "cssSupports",
        "webViewPackage",
        "webViewVersion",
        "webViewMajor",
        "uaChromeMajor",
        "viewportWidth",
        "viewportHeight",
        "devicePixelRatio",
        "fontScale",
        "densityDpi",
        "smallestScreenWidthDp",
      ] as const
    ).find((key) => key in env);
    if (!fallbackKey) break;
    delete (env as Record<string, unknown>)[fallbackKey];
  }

  return env;
}
