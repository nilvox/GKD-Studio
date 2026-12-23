/** Split from userFeedbackDiagnostics.ts — behavior preserved; public API is re-exported by ./userFeedbackDiagnostics. */
import type { FeedbackEnvDiagnostics } from "./userFeedbackTypes";
import { ENV_ALLOWED_KEYS, ENV_APPEARANCE_KEYS, ENV_APPEARANCE_MAX_TEXT_LENGTH, ENV_CSS_SUPPORTS_KEYS, ENV_LAYOUT_AUDIT_KEYS, ENV_LIMITS, MAX_ENV_JSON_BYTES, MAX_LAYOUT_AUDIT_ITEMS, MAX_RECENT_ERRORS, MAX_RECENT_ERROR_LENGTH } from "./feedbackDiagnosticsShared";

export function isValidFeedbackEnv(
  value: unknown,
): value is FeedbackEnvDiagnostics {
  if (!isRecord(value)) return false;
  for (const key of Object.keys(value)) {
    if (!ENV_ALLOWED_KEYS.has(key)) return false;
  }
  if (
    value.webViewPackage !== undefined &&
    (typeof value.webViewPackage !== "string" ||
      value.webViewPackage.length > ENV_LIMITS.webViewPackageMaxLength)
  ) {
    return false;
  }
  if (
    value.webViewVersion !== undefined &&
    (typeof value.webViewVersion !== "string" ||
      value.webViewVersion.length > ENV_LIMITS.webViewVersionMaxLength)
  ) {
    return false;
  }
  if (
    value.webViewMajor !== undefined &&
    !isIntInRange(
      value.webViewMajor,
      ENV_LIMITS.webViewMajorMin,
      ENV_LIMITS.webViewMajorMax,
    )
  ) {
    return false;
  }
  if (
    value.uaChromeMajor !== undefined &&
    !isIntInRange(
      value.uaChromeMajor,
      ENV_LIMITS.uaChromeMajorMin,
      ENV_LIMITS.uaChromeMajorMax,
    )
  ) {
    return false;
  }
  if (
    value.viewportWidth !== undefined &&
    !isFiniteInRange(
      value.viewportWidth,
      ENV_LIMITS.viewportMin,
      ENV_LIMITS.viewportMax,
    )
  ) {
    return false;
  }
  if (
    value.viewportHeight !== undefined &&
    !isFiniteInRange(
      value.viewportHeight,
      ENV_LIMITS.viewportMin,
      ENV_LIMITS.viewportMax,
    )
  ) {
    return false;
  }
  if (
    value.devicePixelRatio !== undefined &&
    !isFiniteInRange(
      value.devicePixelRatio,
      ENV_LIMITS.devicePixelRatioMin,
      ENV_LIMITS.devicePixelRatioMax,
    )
  ) {
    return false;
  }
  if (
    value.fontScale !== undefined &&
    !isFiniteInRange(
      value.fontScale,
      ENV_LIMITS.fontScaleMin,
      ENV_LIMITS.fontScaleMax,
    )
  ) {
    return false;
  }
  if (
    value.densityDpi !== undefined &&
    !isIntInRange(
      value.densityDpi,
      ENV_LIMITS.densityDpiMin,
      ENV_LIMITS.densityDpiMax,
    )
  ) {
    return false;
  }
  if (
    value.smallestScreenWidthDp !== undefined &&
    !isIntInRange(
      value.smallestScreenWidthDp,
      ENV_LIMITS.smallestScreenWidthDpMin,
      ENV_LIMITS.smallestScreenWidthDpMax,
    )
  ) {
    return false;
  }
  if (value.appearance !== undefined) {
    if (!isRecord(value.appearance)) return false;
    for (const [key, item] of Object.entries(value.appearance)) {
      if (!ENV_APPEARANCE_KEYS.has(key)) return false;
      if (
        typeof item !== "string" ||
        item.length > ENV_APPEARANCE_MAX_TEXT_LENGTH
      ) {
        return false;
      }
    }
  }
  if (value.cssSupports !== undefined) {
    if (!isRecord(value.cssSupports)) return false;
    for (const [key, item] of Object.entries(value.cssSupports)) {
      if (!ENV_CSS_SUPPORTS_KEYS.has(key)) return false;
      if (typeof item !== "boolean") return false;
    }
  }
  if (value.recentErrors !== undefined) {
    if (
      !Array.isArray(value.recentErrors) ||
      value.recentErrors.length > MAX_RECENT_ERRORS
    ) {
      return false;
    }
    for (const item of value.recentErrors) {
      if (typeof item !== "string" || item.length > MAX_RECENT_ERROR_LENGTH) {
        return false;
      }
    }
  }
  if (value.layoutAudit !== undefined) {
    if (
      !Array.isArray(value.layoutAudit) ||
      value.layoutAudit.length > MAX_LAYOUT_AUDIT_ITEMS
    ) {
      return false;
    }
    for (const item of value.layoutAudit) {
      if (!isRecord(item)) return false;
      const keys = Object.keys(item);
      if (keys.length !== ENV_LAYOUT_AUDIT_KEYS.size) return false;
      for (const key of keys) {
        if (!ENV_LAYOUT_AUDIT_KEYS.has(key)) return false;
      }
      if (
        typeof item.tag !== "string" ||
        item.tag.length > ENV_LIMITS.layoutAuditTagMaxLength
      ) {
        return false;
      }
      if (
        typeof item.className !== "string" ||
        item.className.length > ENV_LIMITS.layoutAuditClassNameMaxLength
      ) {
        return false;
      }
      if (
        !isFiniteInRange(
          item.width,
          ENV_LIMITS.layoutAuditDimensionMin,
          ENV_LIMITS.layoutAuditDimensionMax,
        ) ||
        !isFiniteInRange(
          item.height,
          ENV_LIMITS.layoutAuditDimensionMin,
          ENV_LIMITS.layoutAuditDimensionMax,
        ) ||
        !isFiniteInRange(
          item.scrollWidth,
          ENV_LIMITS.layoutAuditDimensionMin,
          ENV_LIMITS.layoutAuditDimensionMax,
        ) ||
        !isFiniteInRange(
          item.clientWidth,
          ENV_LIMITS.layoutAuditDimensionMin,
          ENV_LIMITS.layoutAuditDimensionMax,
        )
      ) {
        return false;
      }
    }
  }
  try {
    return utf8ByteLength(JSON.stringify(value)) <= MAX_ENV_JSON_BYTES;
  } catch {
    return false;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function isFiniteInRange(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}

export function isIntInRange(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

export function clampNumber(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function utf8ByteLength(value: string): number {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(value).length;
  }
  return value.length * 3;
}
