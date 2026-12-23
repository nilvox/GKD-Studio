/** Split from gkdRuleValidation.ts — behavior preserved; public API is re-exported by ./gkdRuleValidation. */
import { validateGkdSelectorSyntax } from "./selectorAdapter";
import { GkdRuleValidationIssue, GroupInheritedFields, ValidationContext } from "./gkdRuleValidationTypes";
import { checkActivityIds, checkKnownFields, checkOptionalBoolean, checkOptionalEnum, checkOptionalInteger, checkOptionalIntegerList, checkOptionalNonNegativeInteger, checkOptionalPosition, checkOptionalPositiveInteger, checkOptionalString, checkOptionalStringList, checkOptionalSwipeArg, checkOptionalVersionCode, checkOptionalVersionCodes, checkOptionalVersionName, checkOptionalVersionNames, isRecord, issue, readStringList, requireInteger, requireNonEmptyString } from "./gkdRuleValidationFields";
import { ACTION_NAMES, GLOBAL_APP_FIELDS, GLOBAL_GROUP_FIELDS, GLOBAL_RULE_FIELDS, GROUP_FIELDS, RESET_MATCH_VALUES, RULE_FIELDS, SELECTOR_FIELDS } from "./gkdRuleValidationSchema";

export function validateGroup(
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

export function collectRuleKeysByGroup(groups: unknown[]): Map<number, Set<number>> {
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

export function validateGroupRuleReferences(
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

export function validateRule(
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

export function validateGlobalScopeFields(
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
export function validateActionSwipeLinkage(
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
