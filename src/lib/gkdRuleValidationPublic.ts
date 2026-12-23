/** Split from gkdRuleValidation.ts — behavior preserved; public API is re-exported by ./gkdRuleValidation. */
import type { AppRuleDraft, GlobalRuleGroup } from "../types/ruleDraft";
import { GkdRuleValidationIssue, GkdRuleValidationOptions, GkdRuleValidationResult } from "./gkdRuleValidationTypes";
import { checkKnownFields, checkOptionalBoolean, checkOptionalString, invalid, isRecord, issue, requireInteger, requireNonEmptyString, result } from "./gkdRuleValidationFields";
import { APP_FIELDS, CATEGORY_FIELDS, SUBSCRIPTION_FIELDS } from "./gkdRuleValidationSchema";
import { collectRuleKeysByGroup, validateGroup } from "./gkdRuleValidationGroup";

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
