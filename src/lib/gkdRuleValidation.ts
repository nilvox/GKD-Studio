/**
 * GKD 应用规则的运行时结构校验。
 *
 * TypeScript 类型只在编译期生效；AI 返回的是 JSON5，必须在进入测试区或发送到
 * GKD 前再做一次真实值校验，尤其要区分 matchRoot 这类布尔字段和 selector 字符串。
 */
import type { AppRuleDraft, GlobalRuleGroup } from "../types/ruleDraft";
import { validateGkdSelectorSyntax } from "./selectorAdapter";
import { validateGkdCoordinateExpression } from "./swipeExpression";

export type GkdRuleValidationCode =
  | "missing"
  | "type"
  | "value"
  | "selector-syntax"
  | "unknown-field";

export interface GkdRuleValidationIssue {
  path: string;
  message: string;
  code: GkdRuleValidationCode;
}

export interface GkdRuleValidationOptions {
  /** AI 输出使用严格模式：未知字段直接拒绝。导入外部订阅时允许保留未知字段。 */
  strict?: boolean;
  /** 是否调用本地 selector 解析器检查语法。 */
  validateSelectors?: boolean;
  /** 订阅级校验时传入全局规则组 key 集合，用于检查 scopeKeys 引用。 */
  groupKeys?: ReadonlySet<number>;
  /** 订阅级校验时传入组 key -> 组内规则 key，用于检查 preKeys/共享 key 引用。 */
  ruleKeysByGroup?: ReadonlyMap<number, ReadonlySet<number>>;
  /** 订阅库解析阶段允许引用当前组之外的规则 key（仍检查自引用/环）。 */
  allowExternalReferences?: boolean;
}

export interface GkdRuleValidationResult {
  valid: boolean;
  issues: GkdRuleValidationIssue[];
}

const APP_FIELDS = new Set(["id", "name", "groups"]);

const GROUP_FIELDS = new Set([
  "key",
  "name",
  "desc",
  "enable",
  "rules",
  "activityIds",
  "excludeActivityIds",
  "versionCode",
  "excludeVersionCodes",
  "versionCodes",
  "versionName",
  "excludeVersionNames",
  "versionNames",
  "actionCd",
  "cd",
  "actionDelay",
  "delay",
  "fastQuery",
  "matchRoot",
  "matchDelay",
  "matchTime",
  "actionMaximum",
  "resetMatch",
  "actionCdKey",
  "actionMaximumKey",
  "order",
  "forcedTime",
  "snapshotUrls",
  "excludeSnapshotUrls",
  "exampleUrls",
  "priorityTime",
  "priorityActionMaximum",
  "scopeKeys",
  "ignoreGlobalGroupMatch",
  "action",
  "position",
  "swipeArg",
]);

const RULE_FIELDS = new Set([
  "key",
  "name",
  "preKeys",
  "action",
  "matches",
  "anyMatches",
  "excludeMatches",
  "excludeAllMatches",
  "activityIds",
  "excludeActivityIds",
  "enable",
  "fastQuery",
  "matchRoot",
  "actionDelay",
  "matchDelay",
  "matchTime",
  "actionMaximum",
  "actionCd",
  "cd",
  "delay",
  "forcedTime",
  "resetMatch",
  "versionCode",
  "versionCodes",
  "excludeVersionCodes",
  "versionName",
  "versionNames",
  "excludeVersionNames",
  "snapshotUrls",
  "excludeSnapshotUrls",
  "exampleUrls",
  "actionCdKey",
  "actionMaximumKey",
  "order",
  "priorityTime",
  "priorityActionMaximum",
  "position",
  "swipeArg",
]);

/**
 * 官方 RawGlobalGroup 继承 RawCommonProps + RawGroupProps + RawGlobalRuleProps，
 * 不包含应用规则组的 activityIds/version/action/position/swipeArg/ignoreGlobalGroupMatch。
 */
const GLOBAL_GROUP_FIELDS = new Set([
  "key",
  "name",
  "desc",
  "enable",
  "rules",
  "scopeKeys",
  "actionCd",
  "cd",
  "actionDelay",
  "delay",
  "fastQuery",
  "matchRoot",
  "matchDelay",
  "matchTime",
  "actionMaximum",
  "resetMatch",
  "actionCdKey",
  "actionMaximumKey",
  "order",
  "forcedTime",
  "snapshotUrls",
  "excludeSnapshotUrls",
  "exampleUrls",
  "priorityTime",
  "priorityActionMaximum",
  "matchAnyApp",
  "matchLauncher",
  "matchSystemApp",
  "apps",
  "disableIfAppGroupMatch",
]);

/** 官方 RawGlobalRule 继承 RawRuleProps + RawGlobalRuleProps，不包含应用作用域字段。 */
const GLOBAL_RULE_FIELDS = new Set([
  "key",
  "name",
  "preKeys",
  "action",
  "matches",
  "anyMatches",
  "excludeMatches",
  "excludeAllMatches",
  "enable",
  "fastQuery",
  "matchRoot",
  "actionDelay",
  "matchDelay",
  "matchTime",
  "actionMaximum",
  "actionCd",
  "cd",
  "delay",
  "forcedTime",
  "resetMatch",
  "snapshotUrls",
  "excludeSnapshotUrls",
  "exampleUrls",
  "actionCdKey",
  "actionMaximumKey",
  "order",
  "priorityTime",
  "priorityActionMaximum",
  "position",
  "swipeArg",
  "matchAnyApp",
  "matchLauncher",
  "matchSystemApp",
  "apps",
]);

const GLOBAL_APP_FIELDS = new Set([
  "id",
  "enable",
  "activityIds",
  "excludeActivityIds",
  "versionCode",
  "versionCodes",
  "excludeVersionCodes",
  "versionName",
  "versionNames",
  "excludeVersionNames",
]);

const SUBSCRIPTION_FIELDS = new Set([
  "id",
  "name",
  "version",
  "author",
  "apps",
  "globalGroups",
  "categories",
  "updateUrl",
  "checkUpdateUrl",
  "supportUri",
]);

const CATEGORY_FIELDS = new Set(["key", "name", "enable"]);

const ACTION_NAMES = new Set([
  "click",
  "clickNode",
  "clickCenter",
  "longClick",
  "longClickNode",
  "longClickCenter",
  "back",
  "swipe",
  "none",
]);

const RESET_MATCH_VALUES = new Set(["app", "activity", "match"]);
const POSITION_FIELDS = new Set(["left", "top", "right", "bottom", "x", "y"]);
const SWIPE_ARG_FIELDS = new Set(["start", "end", "duration"]);
const SELECTOR_FIELDS = [
  "matches",
  "anyMatches",
  "excludeMatches",
  "excludeAllMatches",
] as const;

export function validateAppRuleDraft(
  value: unknown,
  options: GkdRuleValidationOptions = {},
): GkdRuleValidationResult {
  const issues: GkdRuleValidationIssue[] = [];
  const strict = options.strict === true;
  const validateSelectors = options.validateSelectors !== false;

  if (!isRecord(value)) {
    return invalid("app", "必须是对象", "type", issues);
  }

  checkKnownFields(value, "app", APP_FIELDS, strict, issues);
  requireNonEmptyString(value.id, "app.id", issues);
  checkOptionalString(value.name, "app.name", issues);

  if (!Array.isArray(value.groups)) {
    issue("app.groups", "必须是数组", "type", issues);
    return result(issues);
  }
  if (value.groups.length === 0) {
    issue("app.groups", "至少需要一个规则组", "value", issues);
  }
  const groupKeys = new Set<number>(
    value.groups
      .map((group) => (isRecord(group) && Number.isSafeInteger(group.key) ? group.key : null))
      .filter((key): key is number => key !== null),
  );
  const seenGroupKeys = new Set<number>();
  value.groups.forEach((group, groupIndex) => {
    if (!isRecord(group) || !Number.isSafeInteger(group.key)) return;
    if (seenGroupKeys.has(group.key as number)) {
      issue(
        `app.groups[${groupIndex}].key`,
        `规则组 key 重复：${String(group.key)}`,
        "value",
        issues,
      );
    }
    seenGroupKeys.add(group.key as number);
  });
  const ruleKeysByGroup = collectRuleKeysByGroup(value.groups);
  value.groups.forEach((group, groupIndex) => {
    validateGroup(
      group,
      `app.groups[${groupIndex}]`,
      {
        strict, validateSelectors, issues, groupKeys, ruleKeysByGroup,
        allowExternalReferences: options.allowExternalReferences === true,
      },
    );
  });

  return result(issues);
}

export function formatGkdRuleValidationIssues(
  validation: GkdRuleValidationResult,
): string {
  return validation.issues
    .slice(0, 6)
    .map((item) => `${item.path}: ${item.message}`)
    .join("；");
}

export function assertValidAppRuleDraft(
  value: unknown,
  label = "规则",
  options: GkdRuleValidationOptions = {},
): asserts value is AppRuleDraft {
  const validation = validateAppRuleDraft(value, options);
  if (!validation.valid) {
    throw new Error(`${label}不合法：${formatGkdRuleValidationIssues(validation)}`);
  }
}

interface ValidationContext {
  strict: boolean;
  validateSelectors: boolean;
  issues: GkdRuleValidationIssue[];
  groupKeys?: ReadonlySet<number>;
  ruleKeysByGroup?: ReadonlyMap<number, ReadonlySet<number>>;
  allowExternalReferences?: boolean;
}

interface GroupInheritedFields {
  action?: string;
  swipeArg?: unknown;
  position?: unknown;
}

function validateGroup(
  value: unknown,
  path: string,
  context: ValidationContext,
  variant: "app" | "global" = "app",
): void {
  if (!isRecord(value)) {
    issue(path, "必须是对象", "type", context.issues);
    return;
  }

  checkKnownFields(
    value,
    path,
    variant === "global" ? GLOBAL_GROUP_FIELDS : GROUP_FIELDS,
    context.strict,
    context.issues,
  );
  requireInteger(value.key, `${path}.key`, context.issues);
  requireNonEmptyString(value.name, `${path}.name`, context.issues);
  checkOptionalString(value.desc, `${path}.desc`, context.issues);
  checkOptionalBoolean(value.enable, `${path}.enable`, context.issues);
  if (variant === "app") {
    checkActivityIds(value.activityIds, `${path}.activityIds`, context.issues);
    checkActivityIds(
      value.excludeActivityIds,
      `${path}.excludeActivityIds`,
      context.issues,
    );
  } else {
    validateGlobalScopeFields(value, path, context);
    checkOptionalString(
      value.disableIfAppGroupMatch,
      `${path}.disableIfAppGroupMatch`,
      context.issues,
    );
  }
  checkOptionalNonNegativeInteger(value.matchTime, `${path}.matchTime`, context.issues);
  checkOptionalPositiveInteger(
    value.actionMaximum,
    `${path}.actionMaximum`,
    context.issues,
  );
  checkOptionalNonNegativeInteger(value.actionCd, `${path}.actionCd`, context.issues);
  checkOptionalNonNegativeInteger(value.cd, `${path}.cd`, context.issues);
  checkOptionalNonNegativeInteger(
    value.actionDelay,
    `${path}.actionDelay`,
    context.issues,
  );
  checkOptionalNonNegativeInteger(value.delay, `${path}.delay`, context.issues);
  checkOptionalNonNegativeInteger(value.matchDelay, `${path}.matchDelay`, context.issues);
  checkOptionalInteger(value.order, `${path}.order`, context.issues);
  checkOptionalNonNegativeInteger(value.priorityTime, `${path}.priorityTime`, context.issues);
  checkOptionalPositiveInteger(
    value.priorityActionMaximum,
    `${path}.priorityActionMaximum`,
    context.issues,
  );
  checkOptionalInteger(value.actionCdKey, `${path}.actionCdKey`, context.issues);
  checkOptionalInteger(value.actionMaximumKey, `${path}.actionMaximumKey`, context.issues);
  checkOptionalNonNegativeInteger(
    value.forcedTime,
    `${path}.forcedTime`,
    context.issues,
  );
  checkOptionalBoolean(value.fastQuery, `${path}.fastQuery`, context.issues);
  checkOptionalBoolean(value.matchRoot, `${path}.matchRoot`, context.issues);
  checkOptionalBoolean(
    value.ignoreGlobalGroupMatch,
    `${path}.ignoreGlobalGroupMatch`,
    context.issues,
  );
  checkOptionalEnum(
    value.resetMatch,
    `${path}.resetMatch`,
    RESET_MATCH_VALUES,
    context.issues,
  );
  checkOptionalStringList(value.snapshotUrls, `${path}.snapshotUrls`, context.issues);
  checkOptionalStringList(
    value.excludeSnapshotUrls,
    `${path}.excludeSnapshotUrls`,
    context.issues,
  );
  checkOptionalStringList(value.exampleUrls, `${path}.exampleUrls`, context.issues);
  checkOptionalIntegerList(value.scopeKeys, `${path}.scopeKeys`, context.issues);
  if (context.groupKeys && value.scopeKeys !== undefined && value.scopeKeys !== null) {
    const scopeKeys = Array.isArray(value.scopeKeys) ? value.scopeKeys : [value.scopeKeys];
    const missing = scopeKeys.filter((key) =>
      Number.isSafeInteger(key) && !context.groupKeys?.has(key as number));
    if (missing.length > 0) {
      issue(
        `${path}.scopeKeys`,
        `引用了当前应用规则中不存在的规则组 key：${[...new Set(missing)].join("、")}`,
        "value",
        context.issues,
      );
    }
  }
  if (variant === "app") {
    checkOptionalVersionCode(value.versionCode, `${path}.versionCode`, context.issues);
    checkOptionalVersionCodes(value.versionCodes, `${path}.versionCodes`, context.issues);
    checkOptionalVersionCodes(
      value.excludeVersionCodes,
      `${path}.excludeVersionCodes`,
      context.issues,
    );
    checkOptionalVersionName(value.versionName, `${path}.versionName`, context.issues);
    checkOptionalVersionNames(value.versionNames, `${path}.versionNames`, context.issues);
    checkOptionalVersionNames(
      value.excludeVersionNames,
      `${path}.excludeVersionNames`,
      context.issues,
    );
    checkOptionalEnum(value.action, `${path}.action`, ACTION_NAMES, context.issues);
    checkOptionalPosition(value.position, `${path}.position`, context.issues, context.strict);
    checkOptionalSwipeArg(value.swipeArg, `${path}.swipeArg`, context.issues, context.strict);
  }

  if (!Array.isArray(value.rules)) {
    issue(`${path}.rules`, "必须是数组", "type", context.issues);
    return;
  }
  if (value.rules.length === 0) {
    issue(`${path}.rules`, "至少需要一条规则", "value", context.issues);
  }
  validateGroupRuleReferences(value, path, context);
  const groupInherited: GroupInheritedFields = {
    action: variant === "app" && typeof value.action === "string" ? value.action : undefined,
    swipeArg: variant === "app" ? value.swipeArg : undefined,
    position: variant === "app" ? value.position : undefined,
  };
  value.rules.forEach((rule, ruleIndex) => {
    validateRule(rule, `${path}.rules[${ruleIndex}]`, context, groupInherited, variant);
  });
}

function collectRuleKeysByGroup(groups: unknown[]): Map<number, Set<number>> {
  const result = new Map<number, Set<number>>();
  for (const group of groups) {
    if (!isRecord(group) || !Number.isSafeInteger(group.key)) continue;
    const keys = new Set<number>();
    if (Array.isArray(group.rules)) {
      for (const rule of group.rules) {
        if (isRecord(rule) && Number.isSafeInteger(rule.key)) {
          keys.add(rule.key as number);
        }
      }
    }
    result.set(group.key as number, keys);
  }
  return result;
}

function validateGroupRuleReferences(
  value: Record<string, unknown>,
  path: string,
  context: ValidationContext,
): void {
  const rules = Array.isArray(value.rules) ? value.rules : [];
  const localKeys = new Set<number>();
  const seenKeys = new Set<number>();
  rules.forEach((rule, index) => {
    if (!isRecord(rule) || !Number.isSafeInteger(rule.key)) return;
    const key = rule.key as number;
    if (seenKeys.has(key)) {
      issue(`${path}.rules[${index}].key`, `规则 key 重复：${key}`, "value", context.issues);
    }
    seenKeys.add(key);
    localKeys.add(key);
  });
  const scopeKeys = Array.isArray(value.scopeKeys)
    ? value.scopeKeys.filter((key): key is number => Number.isSafeInteger(key))
    : [];
  const allowed = new Set<number>(localKeys);
  if (context.ruleKeysByGroup) {
    scopeKeys.forEach((scopeKey) => {
      context.ruleKeysByGroup?.get(scopeKey)?.forEach((key) => allowed.add(key));
    });
  }
  const allowExternal = context.allowExternalReferences === true ||
    (!context.ruleKeysByGroup && scopeKeys.length > 0);
  const asArray = (raw: unknown): unknown[] =>
    raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  rules.forEach((rule, index) => {
    if (!isRecord(rule)) return;
    const ruleKey = Number.isSafeInteger(rule.key) ? rule.key as number : null;
    const preKeys = asArray(rule.preKeys).filter(
      (key): key is number => Number.isSafeInteger(key),
    );
    preKeys.forEach((preKey) => {
      if (ruleKey !== null && preKey === ruleKey) {
        issue(`${path}.rules[${index}].preKeys`, `preKeys 不能引用自身 key=${preKey}`, "value", context.issues);
      } else if (!allowed.has(preKey) && !allowExternal) {
        issue(`${path}.rules[${index}].preKeys`, `preKeys 引用了不存在的规则 key=${preKey}`, "value", context.issues);
      }
    });
  });
  // 同组 preKeys 不能成环。
  const graph = new Map<number, number[]>();
  rules.forEach((rule) => {
    if (!isRecord(rule) || !Number.isSafeInteger(rule.key)) return;
    graph.set(
      rule.key as number,
      asArray(rule.preKeys).filter(
        (key): key is number => Number.isSafeInteger(key) && localKeys.has(key as number),
      ),
    );
  });
  const visiting = new Set<number>();
  const visited = new Set<number>();
  const hasCycle = (key: number): boolean => {
    if (visiting.has(key)) return true;
    if (visited.has(key)) return false;
    visiting.add(key);
    const cyclic = (graph.get(key) ?? []).some(hasCycle);
    visiting.delete(key);
    visited.add(key);
    return cyclic;
  };
  if ([...graph.keys()].some(hasCycle)) {
    issue(`${path}.rules`, "preKeys 引用成环，顺序执行无法成立", "value", context.issues);
  }
}

function validateRule(
  value: unknown,
  path: string,
  context: ValidationContext,
  groupInherited: GroupInheritedFields,
  variant: "app" | "global" = "app",
): void {
  if (!isRecord(value)) {
    issue(path, "必须是对象", "type", context.issues);
    return;
  }

  checkKnownFields(
    value,
    path,
    variant === "global" ? GLOBAL_RULE_FIELDS : RULE_FIELDS,
    context.strict,
    context.issues,
  );
  checkOptionalInteger(value.key, `${path}.key`, context.issues);
  checkOptionalString(value.name, `${path}.name`, context.issues);
  checkOptionalIntegerList(value.preKeys, `${path}.preKeys`, context.issues);
  checkOptionalEnum(value.action, `${path}.action`, ACTION_NAMES, context.issues);
  if (variant === "app") {
    checkActivityIds(value.activityIds, `${path}.activityIds`, context.issues);
    checkActivityIds(
      value.excludeActivityIds,
      `${path}.excludeActivityIds`,
      context.issues,
    );
  } else {
    validateGlobalScopeFields(value, path, context);
  }
  checkOptionalBoolean(value.enable, `${path}.enable`, context.issues);
  checkOptionalBoolean(value.fastQuery, `${path}.fastQuery`, context.issues);
  checkOptionalBoolean(value.matchRoot, `${path}.matchRoot`, context.issues);
  checkOptionalNonNegativeInteger(
    value.actionDelay,
    `${path}.actionDelay`,
    context.issues,
  );
  checkOptionalNonNegativeInteger(value.matchDelay, `${path}.matchDelay`, context.issues);
  checkOptionalInteger(value.order, `${path}.order`, context.issues);
  checkOptionalNonNegativeInteger(value.priorityTime, `${path}.priorityTime`, context.issues);
  checkOptionalPositiveInteger(
    value.priorityActionMaximum,
    `${path}.priorityActionMaximum`,
    context.issues,
  );
  checkOptionalInteger(value.actionCdKey, `${path}.actionCdKey`, context.issues);
  checkOptionalInteger(value.actionMaximumKey, `${path}.actionMaximumKey`, context.issues);
  checkOptionalNonNegativeInteger(value.matchTime, `${path}.matchTime`, context.issues);
  checkOptionalPositiveInteger(
    value.actionMaximum,
    `${path}.actionMaximum`,
    context.issues,
  );
  checkOptionalNonNegativeInteger(value.actionCd, `${path}.actionCd`, context.issues);
  checkOptionalNonNegativeInteger(value.cd, `${path}.cd`, context.issues);
  checkOptionalNonNegativeInteger(value.delay, `${path}.delay`, context.issues);
  checkOptionalNonNegativeInteger(
    value.forcedTime,
    `${path}.forcedTime`,
    context.issues,
  );
  checkOptionalEnum(
    value.resetMatch,
    `${path}.resetMatch`,
    RESET_MATCH_VALUES,
    context.issues,
  );
  if (variant === "app") {
    checkOptionalVersionCode(value.versionCode, `${path}.versionCode`, context.issues);
    checkOptionalVersionCodes(value.versionCodes, `${path}.versionCodes`, context.issues);
    checkOptionalVersionCodes(
      value.excludeVersionCodes,
      `${path}.excludeVersionCodes`,
      context.issues,
    );
    checkOptionalVersionName(value.versionName, `${path}.versionName`, context.issues);
    checkOptionalVersionNames(value.versionNames, `${path}.versionNames`, context.issues);
    checkOptionalVersionNames(
      value.excludeVersionNames,
      `${path}.excludeVersionNames`,
      context.issues,
    );
  }
  checkOptionalStringList(value.snapshotUrls, `${path}.snapshotUrls`, context.issues);
  checkOptionalStringList(
    value.excludeSnapshotUrls,
    `${path}.excludeSnapshotUrls`,
    context.issues,
  );
  checkOptionalStringList(value.exampleUrls, `${path}.exampleUrls`, context.issues);
  checkOptionalPosition(value.position, `${path}.position`, context.issues, context.strict);
  checkOptionalSwipeArg(value.swipeArg, `${path}.swipeArg`, context.issues, context.strict);

  let hasMatches = false;
  for (const field of SELECTOR_FIELDS) {
    const selectors = readStringList(value[field]);
    if (selectors === null) {
      if (value[field] !== undefined && value[field] !== null) {
        issue(
          `${path}.${field}`,
          "必须是选择器字符串或字符串数组",
          "type",
          context.issues,
        );
      }
      continue;
    }
    if (field === "matches" || field === "anyMatches") {
      hasMatches ||= selectors.length > 0;
    }
    selectors.forEach((selector, index) => {
      if (!selector.trim()) {
        issue(
          `${path}.${field}[${index}]`,
          "选择器不能为空字符串",
          "value",
          context.issues,
        );
        return;
      }
      if (!context.validateSelectors) return;
      const syntaxError = validateGkdSelectorSyntax(selector);
      if (syntaxError) {
        issue(
          `${path}.${field}[${index}]`,
          `选择器语法错误：${syntaxError}`,
          "selector-syntax",
          context.issues,
        );
      }
    });
  }
  if (!hasMatches) {
    issue(
      path,
      "至少需要 matches 或 anyMatches 中的一条非空选择器",
      "value",
      context.issues,
    );
  }

  if (context.strict) {
    validateActionSwipeLinkage(value, path, groupInherited, context.issues);
  }
}

/**
 * 全局规则组校验：复用应用规则的公共控制字段校验，同时限定为官方
 * RawGlobalGroup/RawGlobalRule 字段，避免把应用作用域字段误放进全局组。
 */
export function validateGlobalRuleGroup(
  value: unknown,
  options: GkdRuleValidationOptions = {},
): GkdRuleValidationResult {
  const issues: GkdRuleValidationIssue[] = [];
  if (!isRecord(value)) {
    return invalid("globalGroup", "必须是对象", "type", issues);
  }
  validateGroup(value, "globalGroup", {
    strict: options.strict === true,
    validateSelectors: options.validateSelectors !== false,
    issues,
    groupKeys: options.groupKeys,
    ruleKeysByGroup: options.ruleKeysByGroup,
    allowExternalReferences: options.allowExternalReferences === true,
  }, "global");
  return result(issues);
}

/** 单个应用规则组校验（供订阅库解析后的归一化组复用）。 */
export function validateAppRuleGroup(
  value: unknown,
  options: GkdRuleValidationOptions = {},
): GkdRuleValidationResult {
  const issues: GkdRuleValidationIssue[] = [];
  if (!isRecord(value)) {
    return invalid("appGroup", "必须是对象", "type", issues);
  }
  validateGroup(value, "appGroup", {
    strict: options.strict === true,
    validateSelectors: options.validateSelectors !== false,
    issues,
    groupKeys: options.groupKeys,
    ruleKeysByGroup: options.ruleKeysByGroup,
    allowExternalReferences: options.allowExternalReferences === true,
  }, "app");
  return result(issues);
}

export function assertValidGlobalRuleGroup(
  value: unknown,
  label = "全局规则组",
  options: GkdRuleValidationOptions = {},
): asserts value is GlobalRuleGroup {
  const validation = validateGlobalRuleGroup(value, options);
  if (!validation.valid) {
    throw new Error(`${label}不合法：${formatGkdRuleValidationIssues(validation)}`);
  }
}

/**
 * 订阅级校验入口。设备同步、订阅库解析与测试副本都应走这里，
 * 避免只检查 apps 而把 globalGroups/categories 的非法值放到 GKD 才报错。
 */
export function validateSubscriptionDraft(
  value: unknown,
  options: GkdRuleValidationOptions = {},
): GkdRuleValidationResult {
  const issues: GkdRuleValidationIssue[] = [];
  if (!isRecord(value)) {
    return invalid("subscription", "必须是对象", "type", issues);
  }
  const strict = options.strict === true;
  const validateSelectors = options.validateSelectors !== false;
  checkKnownFields(value, "subscription", SUBSCRIPTION_FIELDS, strict, issues);
  requireInteger(value.id, "subscription.id", issues);
  if (Number.isSafeInteger(value.id) && (value.id as number) < 0) {
    issue("subscription.id", "必须大于等于 0", "value", issues);
  }
  requireNonEmptyString(value.name, "subscription.name", issues);
  requireInteger(value.version, "subscription.version", issues);
  checkOptionalString(value.author, "subscription.author", issues);

  if (!Array.isArray(value.apps)) {
    issue("subscription.apps", "必须是数组", "type", issues);
  } else {
    value.apps.forEach((app, index) => {
      const validation = validateAppRuleDraft(app, {
        strict,
        validateSelectors,
      });
      validation.issues.forEach((appIssue) => {
        const suffix = appIssue.path === "app"
          ? ""
          : `.${appIssue.path.replace(/^app\./, "")}`;
        issues.push({ ...appIssue, path: `subscription.apps[${index}]${suffix}` });
      });
    });
  }

  if (value.globalGroups !== undefined) {
    if (!Array.isArray(value.globalGroups)) {
      issue("subscription.globalGroups", "必须是数组", "type", issues);
    } else {
      const globalGroupKeys = new Set<number>();
      const ruleKeysByGroup = new Map<number, Set<number>>();
      if (Array.isArray(value.apps)) {
        value.apps.forEach((app) => {
          if (isRecord(app) && Array.isArray(app.groups)) {
            app.groups.forEach((group) => {
              if (isRecord(group) && Number.isSafeInteger(group.key)) {
                globalGroupKeys.add(group.key as number);
              }
            });
            collectRuleKeysByGroup(app.groups).forEach((keys, key) => {
              ruleKeysByGroup.set(key, keys);
            });
          }
        });
      }
      value.globalGroups.forEach((group) => {
        if (isRecord(group) && Number.isSafeInteger(group.key)) {
          globalGroupKeys.add(group.key as number);
        }
      });
      collectRuleKeysByGroup(value.globalGroups).forEach((keys, key) => {
        ruleKeysByGroup.set(key, keys);
      });
      value.globalGroups.forEach((group, index) => {
        const validation = validateGlobalRuleGroup(group, {
          strict,
          validateSelectors,
          groupKeys: globalGroupKeys,
          ruleKeysByGroup,
        });
        validation.issues.forEach((groupIssue) => {
          const suffix = groupIssue.path === "globalGroup"
            ? ""
            : `.${groupIssue.path.replace(/^globalGroup\./, "")}`;
          issues.push({
            ...groupIssue,
            path: `subscription.globalGroups[${index}]${suffix}`,
          });
        });
      });
    }
  }

  if (value.categories !== undefined) {
    if (!Array.isArray(value.categories)) {
      issue("subscription.categories", "必须是数组", "type", issues);
    } else {
      value.categories.forEach((category, index) => {
        const path = `subscription.categories[${index}]`;
        if (!isRecord(category)) {
          issue(path, "必须是对象", "type", issues);
          return;
        }
        checkKnownFields(category, path, CATEGORY_FIELDS, strict, issues);
        requireInteger(category.key, `${path}.key`, issues);
        requireNonEmptyString(category.name, `${path}.name`, issues);
        checkOptionalBoolean(category.enable, `${path}.enable`, issues);
      });
    }
  }
  return result(issues);
}

function validateGlobalScopeFields(
  value: Record<string, unknown>,
  path: string,
  context: ValidationContext,
): void {
  for (const field of ["matchAnyApp", "matchLauncher", "matchSystemApp"] as const) {
    checkOptionalBoolean(value[field], `${path}.${field}`, context.issues);
  }
  if (value.apps === undefined) return;
  if (!Array.isArray(value.apps)) {
    issue(`${path}.apps`, "必须是数组", "type", context.issues);
    return;
  }
  value.apps.forEach((app, index) => {
    const appPath = `${path}.apps[${index}]`;
    if (!isRecord(app)) {
      issue(appPath, "必须是对象", "type", context.issues);
      return;
    }
    checkKnownFields(app, appPath, GLOBAL_APP_FIELDS, context.strict, context.issues);
    requireNonEmptyString(app.id, `${appPath}.id`, context.issues);
    checkOptionalBoolean(app.enable, `${appPath}.enable`, context.issues);
    checkActivityIds(app.activityIds, `${appPath}.activityIds`, context.issues);
    checkActivityIds(
      app.excludeActivityIds,
      `${appPath}.excludeActivityIds`,
      context.issues,
    );
    checkOptionalVersionCode(app.versionCode, `${appPath}.versionCode`, context.issues);
    checkOptionalVersionCodes(app.versionCodes, `${appPath}.versionCodes`, context.issues);
    checkOptionalVersionCodes(
      app.excludeVersionCodes,
      `${appPath}.excludeVersionCodes`,
      context.issues,
    );
    checkOptionalVersionName(app.versionName, `${appPath}.versionName`, context.issues);
    checkOptionalVersionNames(app.versionNames, `${appPath}.versionNames`, context.issues);
    checkOptionalVersionNames(
      app.excludeVersionNames,
      `${appPath}.excludeVersionNames`,
      context.issues,
    );
  });
}

/**
 * strict 下的动作/坐标联动：滑动规则必须显式 action: "swipe" 且必带 swipeArg、不混带 position；
 * 非滑动动作携带 swipeArg 一律拦截。考虑组级继承的有效字段（{ ...group, ...rule }）。
 */
function validateActionSwipeLinkage(
  value: Record<string, unknown>,
  path: string,
  groupInherited: GroupInheritedFields,
  issues: GkdRuleValidationIssue[],
): void {
  const effectiveAction = value.action !== undefined ? value.action : groupInherited.action;
  const effectiveSwipeArg = value.swipeArg !== undefined ? value.swipeArg : groupInherited.swipeArg;
  const effectivePosition = value.position !== undefined ? value.position : groupInherited.position;

  const actionIsSwipe = effectiveAction === "swipe";
  const hasSwipeArg = effectiveSwipeArg !== undefined && effectiveSwipeArg !== null;
  const hasPosition = effectivePosition !== undefined && effectivePosition !== null;

  if (actionIsSwipe) {
    if (!hasSwipeArg) {
      issue(`${path}.swipeArg`, "滑动规则（action: swipe）必须提供 swipeArg", "missing", issues);
    }
    if (hasPosition) {
      issue(`${path}.position`, "滑动规则不能同时携带 position 坐标", "value", issues);
    }
  } else if (hasSwipeArg) {
    issue(
      `${path}.action`,
      '规则携带 swipeArg 时必须显式声明 action: "swipe"',
      "value",
      issues,
    );
  }
}

function checkKnownFields(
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

function requireNonEmptyString(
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

function requireInteger(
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

function checkOptionalString(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value !== undefined && value !== null && typeof value !== "string") {
    issue(path, "必须是字符串", "type", issues);
  }
}

function checkOptionalBoolean(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value !== undefined && value !== null && typeof value !== "boolean") {
    issue(path, "必须是布尔值 true/false，不能是选择器字符串", "type", issues);
  }
}

function checkOptionalInteger(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value !== undefined && value !== null && !Number.isSafeInteger(value)) {
    issue(path, "必须是整数", "type", issues);
  }
}

function checkOptionalNonNegativeInteger(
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

function checkOptionalPositiveInteger(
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

function checkActivityIds(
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

function checkOptionalStringList(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  if (readStringList(value) === null) {
    issue(path, "必须是字符串或字符串数组", "type", issues);
  }
}

function checkOptionalIntegerList(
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

function checkOptionalEnum(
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

function checkOptionalVersionCode(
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

function checkOptionalVersionCodes(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  checkOptionalIntegerList(value, path, issues);
}

function checkOptionalVersionName(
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

function checkOptionalVersionNames(
  value: unknown,
  path: string,
  issues: GkdRuleValidationIssue[],
): void {
  if (value === undefined || value === null) return;
  checkOptionalStringList(value, path, issues);
}

function checkOptionalPosition(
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

function checkOptionalSwipeArg(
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

function checkSwipeDuration(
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

function readStringList(value: unknown): string[] | null {
  if (typeof value === "string") return [value];
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value;
  }
  return null;
}

function issue(
  path: string,
  message: string,
  code: GkdRuleValidationCode,
  issues: GkdRuleValidationIssue[],
): void {
  issues.push({ path, message, code });
}

function invalid(
  path: string,
  message: string,
  code: GkdRuleValidationCode,
  issues: GkdRuleValidationIssue[],
): GkdRuleValidationResult {
  issue(path, message, code, issues);
  return result(issues);
}

function result(issues: GkdRuleValidationIssue[]): GkdRuleValidationResult {
  return { valid: issues.length === 0, issues };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
