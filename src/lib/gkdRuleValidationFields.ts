/** Split from gkdRuleValidation.ts — behavior preserved; public API is re-exported by ./gkdRuleValidation. */
import { validateGkdCoordinateExpression } from "./swipeExpression";
import { GkdRuleValidationCode, GkdRuleValidationIssue, GkdRuleValidationResult } from "./gkdRuleValidationTypes";
import { POSITION_FIELDS, SWIPE_ARG_FIELDS } from "./gkdRuleValidationSchema";

export function checkKnownFields(
  value: Record<string, unknown>,
  path: string,
  fields: Set<string>,
  strict: boolean,
  issues: GkdRuleValidationIssue[],
): void {
  if (!strict) return;
  for (const key of Object.keys(value)) {
    if (!fields.has(key)) {
      issue(
        `${path}.${key}`,
        "不是当前支持的应用规则字段",
        "unknown-field",
        issues,
      );
    }
  }
}

export function requireNonEmptyString(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) {
    issue(path, "必填字段缺失", "missing", issues);
  } else if (typeof value !== "string") {
    issue(path, "必须是字符串", "type", issues);
  } else if (!value.trim()) {
    issue(path, "不能是空字符串", "value", issues);
  }
}

export function requireInteger(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) {
    issue(path, "必填字段缺失", "missing", issues);
  } else if (!Number.isSafeInteger(value)) {
    issue(path, "必须是整数", "type", issues);
  }
}

export function checkOptionalString(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value !== undefined && value !== null && typeof value !== "string") {
    issue(path, "必须是字符串", "type", issues);
  }
}

export function checkOptionalBoolean(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value !== undefined && value !== null && typeof value !== "boolean") {
    issue(path, "必须是布尔值 true/false，不能是选择器字符串", "type", issues);
  }
}

export function checkOptionalInteger(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value !== undefined && value !== null && !Number.isSafeInteger(value)) {
    issue(path, "必须是整数", "type", issues);
  }
}

export function checkOptionalNonNegativeInteger(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  if (!Number.isSafeInteger(value)) {
    issue(path, "必须是非负整数", "type", issues);
  } else if ((value as number) < 0) {
    issue(path, "必须大于等于 0", "value", issues);
  }
}

export function checkOptionalPositiveInteger(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  if (!Number.isSafeInteger(value)) {
    issue(path, "必须是大于等于 1 的整数", "type", issues);
  } else if ((value as number) < 1) {
    issue(path, "必须大于等于 1", "value", issues);
  }
}

export function checkActivityIds(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  const list = readStringList(value);
  if (list === null) {
    issue(path, "必须是字符串或字符串数组", "type", issues);
    return;
  }
  if (typeof value === "string") {
    if (!value.trim()) {
      issue(path, "activityIds 不能为空字符串", "value", issues);
    }
    return;
  }
  list.forEach((item, index) => {
    if (!item.trim()) {
      issue(`${path}[${index}]`, "activityIds 元素不能为空字符串", "value", issues);
    }
  });
}

export function checkOptionalStringList(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  if (readStringList(value) === null) {
    issue(path, "必须是字符串或字符串数组", "type", issues);
  }
}

export function checkOptionalIntegerList(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  const values = Array.isArray(value) ? value : [value];
  if (!values.every((item) => Number.isSafeInteger(item))) {
    issue(path, "必须是整数或整数数组", "type", issues);
  }
}

/** 官方数组字段：拒绝把标量数值当成数组的半接受。 */
export function checkOptionalIntegerArray(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  if (!Array.isArray(value) || !value.every((item) => Number.isSafeInteger(item))) {
    issue(path, "必须是整数数组", "type", issues);
  }
}

export function checkOptionalEnum(
  value: unknown,
  path: string,
  allowed: Set<string>,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  if (typeof value !== "string") {
    issue(path, "必须是字符串", "type", issues);
    return;
  }
  if (!allowed.has(value)) {
    issue(path, `必须是以下值之一：${[...allowed].join(" / ")}`, "value", issues);
  }
}

export function checkOptionalVersionCode(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  if (!isRecord(value)) {
    issue(path, "必须是版本匹配对象", "type", issues);
    return;
  }
  checkOptionalInteger(value.minimum, `${path}.minimum`, issues);
  checkOptionalInteger(value.maximum, `${path}.maximum`, issues);
  checkOptionalIntegerList(value.include, `${path}.include`, issues);
  checkOptionalIntegerList(value.exclude, `${path}.exclude`, issues);
}

export function checkOptionalVersionCodes(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  checkOptionalIntegerList(value, path, issues);
}

export function checkOptionalVersionName(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  if (!isRecord(value)) {
    issue(path, "必须是版本匹配对象", "type", issues);
    return;
  }
  checkOptionalString(value.pattern, `${path}.pattern`, issues);
  checkOptionalStringList(value.include, `${path}.include`, issues);
  checkOptionalStringList(value.exclude, `${path}.exclude`, issues);
}

export function checkOptionalVersionNames(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  checkOptionalStringList(value, path, issues);
}

export function checkOptionalPosition(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
  strict: boolean,
): void {
  if (value === undefined || value === null) return;
  if (!isRecord(value)) {
    issue(path, "必须是对象", "type", issues);
    return;
  }

  // strict 下拦截 AI 幻觉子键；非 strict（外部订阅）保留未知键以兼容既有合规规则。
  checkKnownFields(value, path, POSITION_FIELDS, strict, issues);

  // 无论 strict 真假，null 键一律拦截：GKD v1.13+ 解析器会把 null 当未知变量导致整组报废。
  POSITION_FIELDS.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(value, key) && value[key] === null) {
      issue(
        `${path}.${key}`,
        "坐标键不能显式为 null，未使用的键必须省略",
        "value",
        issues,
      );
    }
  });

  const isFilled = (key: string): boolean =>
    value[key] !== undefined && value[key] !== null;
  const hasHorizontal = ["left", "right", "x"].some(isFilled);
  const hasVertical = ["top", "bottom", "y"].some(isFilled);
  if (!hasHorizontal) {
    issue(path, "缺少水平坐标（left/right/x 至少填一个）", "missing", issues);
  }
  if (!hasVertical) {
    issue(path, "缺少垂直坐标（top/bottom/y 至少填一个）", "missing", issues);
  }

  // 所有已填键（含被同轴高优先级遮盖的键）都必须通过 v1.13+ 表达式编译校验。
  POSITION_FIELDS.forEach((key) => {
    const item = value[key];
    if (item === undefined || item === null) return;
    if (typeof item === "string") {
      if (!item.trim()) {
        issue(`${path}.${key}`, "坐标表达式不能为空字符串", "value", issues);
        return;
      }
    } else if (typeof item !== "number") {
      issue(`${path}.${key}`, "必须是字符串或数字", "type", issues);
      return;
    }
    const compiled = validateGkdCoordinateExpression(item as string | number);
    if (!compiled.ok) {
      issue(`${path}.${key}`, `坐标表达式不合法：${compiled.error}`, "value", issues);
    }
  });
}

export function checkOptionalSwipeArg(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
  strict: boolean,
): void {
  if (value === undefined || value === null) return;
  if (!isRecord(value)) {
    issue(path, "必须是对象", "type", issues);
    return;
  }

  checkKnownFields(value, path, SWIPE_ARG_FIELDS, strict, issues);

  if (value.start === undefined || value.start === null) {
    issue(`${path}.start`, "必填字段缺失", "missing", issues);
  } else {
    checkOptionalPosition(value.start, `${path}.start`, issues, strict);
  }

  if (value.end === null) {
    // end: null 在 GKD RawSubscriptionParser 会抛 "Expected an object"，无论 strict 真假均拦截。
    issue(
      `${path}.end`,
      "end 不能为 null（GKD 会抛 Expected an object）；省略该键表示原地按压",
      "value",
      issues,
    );
  } else if (value.end === undefined) {
    if (strict) {
      issue(`${path}.end`, "必填字段缺失（本工具生成的滑动规则必须带终点）", "missing", issues);
    }
  } else {
    checkOptionalPosition(value.end, `${path}.end`, issues, strict);
  }

  checkSwipeDuration(value.duration, `${path}.duration`, issues, strict);
}

export function checkSwipeDuration(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
  strict: boolean,
): void {
  if (value === undefined || value === null) {
    issue(path, "必填字段缺失：duration 必须是正整数", "missing", issues);
    return;
  }
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value <= 0) {
      issue(path, "必须是正整数（> 0）", "value", issues);
    }
    return;
  }
  if (typeof value === "string" && !strict) {
    // 非 strict 兼容外部订阅的纯正整数字符串（如 "300"）。
    if (!/^[0-9]+$/.test(value) || Number(value) <= 0) {
      issue(path, "必须是正整数或纯正整数字符串", "value", issues);
    }
    return;
  }
  issue(path, "必须是正整数（> 0）", "value", issues);
}

export function readStringList(value: unknown): string[] | null {
  if (typeof value === "string") return [value];
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value;
  }
  return null;
}

export function issue(
  path: string,
  message: string,
  code: GkdRuleValidationCode,
  issues: GkdRuleValidationIssue[],
): void {
  issues.push({ path, message, code });
}

export function invalid(
  path: string,
  message: string,
  code: GkdRuleValidationCode,
  issues: GkdRuleValidationIssue[],
): GkdRuleValidationResult {
  issue(path, message, code, issues);
  return result(issues);
}

export function result(issues: GkdRuleValidationIssue[]): GkdRuleValidationResult {
  return { valid: issues.length === 0, issues };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
