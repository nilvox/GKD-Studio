import { describe, expect, it } from "vitest";
import {
  formatGkdRuleValidationIssues,
  validateAppRuleDraft,
  validateGlobalRuleGroup,
  validateSubscriptionDraft,
} from "./gkdRuleValidation";

describe("gkd rule runtime validation", () => {
  it("rejects the Issue #12 matchRoot-as-selector shape", () => {
    const validation = validateAppRuleDraft({
      id: "com.copymanga.app",
      name: "拷貝漫畫",
      groups: [{
        key: 0,
        name: "开屏广告",
        rules: [{
          key: 0,
          matches: ['[vid="ad_close"][desc^="关闭"][visibleToUser=true]'],
          matchRoot: "content_container",
        }],
      }],
    }, { strict: true });

    expect(validation.valid).toBe(false);
    expect(formatGkdRuleValidationIssues(validation)).toContain(
      "app.groups[0].rules[0].matchRoot",
    );
    expect(formatGkdRuleValidationIssues(validation)).toContain("布尔值");
  });

  it("rejects an unparsable selector before it reaches the test zone", () => {
    const validation = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [{
        key: 0,
        name: "g",
        rules: [{ key: 0, matches: ["not a selector ???"] }],
      }],
    }, { strict: true, validateSelectors: true });

    expect(validation.valid).toBe(false);
    expect(validation.issues.some((item) => item.code === "selector-syntax")).toBe(true);
  });

  it("allows string shorthand when validating imported subscriptions", () => {
    const validation = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [{
        key: 0,
        name: "g",
        rules: [{ matches: '[vid="skip"]', matchRoot: true }],
        customGroupField: true,
      }],
      customAppField: true,
    }, { strict: false, validateSelectors: false });

    expect(validation.valid).toBe(true);
  });

  it("rejects empty activityIds strings and arrays containing empty strings", () => {
    const emptyString = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [{
        key: 0,
        name: "g",
        activityIds: "",
        rules: [{ key: 0, matches: ['[vid="skip"]'] }],
      }],
    }, { strict: true, validateSelectors: false });

    expect(emptyString.valid).toBe(false);
    expect(emptyString.issues.some((item) => item.path === "app.groups[0].activityIds" && item.code === "value")).toBe(true);

    const arrayWithEmpty = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [{
        key: 0,
        name: "g",
        rules: [{ key: 0, matches: ['[vid="skip"]'], activityIds: ["com.demo.Main", "  "] }],
      }],
    }, { strict: true, validateSelectors: false });

    expect(arrayWithEmpty.valid).toBe(false);
    expect(arrayWithEmpty.issues.some((item) => item.path === "app.groups[0].rules[0].activityIds[1]" && item.code === "value")).toBe(true);

    const emptyArrayOverride = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [{
        key: 0,
        name: "g",
        activityIds: ".Other",
        rules: [{ key: 0, matches: ['[vid="skip"]'], activityIds: [] }],
      }],
    }, { strict: true, validateSelectors: false });

    expect(emptyArrayOverride.valid).toBe(true);
  });

  it("validates non-negative integer timing fields and actionMaximum >= 1", () => {
    const badTiming = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [{
        key: 0,
        name: "g",
        matchTime: -1,
        actionDelay: -10,
        delay: 1.5,
        actionCd: -5,
        cd: -2,
        forcedTime: -100,
        actionMaximum: 0,
        rules: [{
          key: 0,
          matches: ['[vid="skip"]'],
          matchTime: 100.5,
          actionDelay: -1,
          actionCd: -1,
          forcedTime: -1,
          actionMaximum: 0,
        }],
      }],
    }, { strict: true, validateSelectors: false });

    expect(badTiming.valid).toBe(false);
    const paths = badTiming.issues.map((item) => item.path);
    expect(paths).toContain("app.groups[0].matchTime");
    expect(paths).toContain("app.groups[0].actionDelay");
    expect(paths).toContain("app.groups[0].delay");
    expect(paths).toContain("app.groups[0].actionCd");
    expect(paths).toContain("app.groups[0].cd");
    expect(paths).toContain("app.groups[0].forcedTime");
    expect(paths).toContain("app.groups[0].actionMaximum");
    expect(paths).toContain("app.groups[0].rules[0].matchTime");
    expect(paths).toContain("app.groups[0].rules[0].actionDelay");
    expect(paths).toContain("app.groups[0].rules[0].actionCd");
    expect(paths).toContain("app.groups[0].rules[0].forcedTime");
    expect(paths).toContain("app.groups[0].rules[0].actionMaximum");

    const zeroAllowed = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [{
        key: 0,
        name: "g",
        matchTime: 0,
        actionDelay: 0,
        actionCd: 0,
        forcedTime: 0,
        actionMaximum: 1,
        rules: [{ key: 0, matches: ['[vid="skip"]'] }],
      }],
    }, { strict: true, validateSelectors: false });

    expect(zeroAllowed.valid).toBe(true);
  });

  it("emits a single issue when action is not a string", () => {
    const validation = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [{
        key: 0,
        name: "g",
        rules: [{ key: 0, matches: ['[vid="skip"]'], action: 123 }],
      }],
    }, { strict: true, validateSelectors: false });

    expect(validation.valid).toBe(false);
    const actionIssues = validation.issues.filter(
      (item) => item.path === "app.groups[0].rules[0].action",
    );
    expect(actionIssues).toHaveLength(1);
    expect(actionIssues[0].code).toBe("type");
  });
});

function buildApp(
  groupExtra: Record<string, unknown>,
  rules: Array<Record<string, unknown>>,
): Record<string, unknown> {
  return {
    id: "com.demo",
    name: "Demo",
    groups: [{ key: 0, name: "g", ...groupExtra, rules }],
  };
}

function strictValidate(app: Record<string, unknown>) {
  return validateAppRuleDraft(app, { strict: true, validateSelectors: false });
}

function looseValidate(app: Record<string, unknown>) {
  return validateAppRuleDraft(app, { strict: false, validateSelectors: false });
}

function hasIssue(
  validation: { issues: Array<{ path: string; code: string }> },
  path: string,
  code?: string,
): boolean {
  return validation.issues.some(
    (item) => item.path === path && (code === undefined || item.code === code),
  );
}

const validSwipeArg = {
  start: { x: "screenWidth * 0.5", y: "screenHeight * 0.72" },
  end: { x: "screenWidth * 0.5", y: "screenHeight * 0.28" },
  duration: 280,
};

describe("swipe rule strict validation", () => {
  it("accepts a complete swipe rule", () => {
    const validation = strictValidate(
      buildApp({}, [{ key: 0, action: "swipe", matches: ['[vid="skip"]'], swipeArg: validSwipeArg }]),
    );
    expect(validation.valid).toBe(true);
  });

  it("rejects a swipe rule without swipeArg", () => {
    const validation = strictValidate(
      buildApp({}, [{ key: 0, action: "swipe", matches: ['[vid="skip"]'] }]),
    );
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].rules[0].swipeArg", "missing")).toBe(true);
  });

  it("rejects a swipe rule missing end", () => {
    const validation = strictValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "100", y: "100" }, duration: 280 },
      }]),
    );
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].rules[0].swipeArg.end", "missing")).toBe(true);
  });

  it("rejects end: null", () => {
    const validation = strictValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "100", y: "100" }, end: null, duration: 280 },
      }]),
    );
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].rules[0].swipeArg.end", "value")).toBe(true);
  });

  it("rejects a null coordinate key inside a Position", () => {
    const validation = strictValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: {
          start: { left: null, top: "5" },
          end: { x: "1", y: "1" },
          duration: 280,
        },
      }]),
    );
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].rules[0].swipeArg.start.left", "value")).toBe(true);
  });

  it("rejects missing, zero and negative duration", () => {
    const missing = strictValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "1", y: "1" }, end: { x: "2", y: "2" } },
      }]),
    );
    expect(hasIssue(missing, "app.groups[0].rules[0].swipeArg.duration", "missing")).toBe(true);

    const zero = strictValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "1", y: "1" }, end: { x: "2", y: "2" }, duration: 0 },
      }]),
    );
    expect(hasIssue(zero, "app.groups[0].rules[0].swipeArg.duration", "value")).toBe(true);

    const negative = strictValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "1", y: "1" }, end: { x: "2", y: "2" }, duration: -100 },
      }]),
    );
    expect(hasIssue(negative, "app.groups[0].rules[0].swipeArg.duration", "value")).toBe(true);
  });

  it("rejects a Position missing a single axis", () => {
    const validation = strictValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "100" }, end: { x: "1", y: "1" }, duration: 280 },
      }]),
    );
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].rules[0].swipeArg.start", "missing")).toBe(true);
  });

  it("rejects a swipe rule that also carries position", () => {
    const validation = strictValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: validSwipeArg,
        position: { x: "1", y: "1" },
      }]),
    );
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].rules[0].position", "value")).toBe(true);
  });

  it("rejects swipeArg without an explicit action", () => {
    const validation = strictValidate(
      buildApp({}, [{ key: 0, matches: ['[vid="skip"]'], swipeArg: validSwipeArg }]),
    );
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].rules[0].action", "value")).toBe(true);
  });

  it("rejects ^ and min() expressions in swipeArg coordinates", () => {
    const pow = strictValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "100 ^ 2", y: "100" }, end: { x: "1", y: "1" }, duration: 280 },
      }]),
    );
    expect(hasIssue(pow, "app.groups[0].rules[0].swipeArg.start.x", "value")).toBe(true);

    const fn = strictValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "min(1,2)", y: "100" }, end: { x: "1", y: "1" }, duration: 280 },
      }]),
    );
    expect(hasIssue(fn, "app.groups[0].rules[0].swipeArg.start.x", "value")).toBe(true);
  });

  it("rejects hallucinated swipeArg subkeys such as startX", () => {
    const validation = strictValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "1", y: "1" }, end: { x: "2", y: "2" }, duration: 100, startX: 5 },
      }]),
    );
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].rules[0].swipeArg.startX", "unknown-field")).toBe(true);
  });
});

describe("swipe rule non-strict (external subscription) validation", () => {
  it("accepts group-level inherited swipeArg", () => {
    const validation = looseValidate(
      buildApp(
        {
          action: "swipe",
          swipeArg: {
            start: { x: "screenWidth * 0.5", y: "screenHeight * 0.72" },
            end: { x: "screenWidth * 0.5", y: "screenHeight * 0.28" },
            duration: 280,
          },
        },
        [{ key: 0, matches: ['[vid="skip"]'] }],
      ),
    );
    expect(validation.valid).toBe(true);
  });

  it("accepts an omitted end as a press-only rule", () => {
    const validation = looseValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "100", y: "200" }, duration: 100 },
      }]),
    );
    expect(validation.valid).toBe(true);
  });

  it("accepts swipeArg without an explicit action", () => {
    const validation = looseValidate(
      buildApp({}, [{ key: 0, matches: ['[vid="skip"]'], swipeArg: validSwipeArg }]),
    );
    expect(validation.valid).toBe(true);
  });

  it("still rejects null coordinate keys", () => {
    const validation = looseValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: {
          start: { left: null, top: "5" },
          end: { x: "1", y: "1" },
          duration: 100,
        },
      }]),
    );
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].rules[0].swipeArg.start.left", "value")).toBe(true);
  });

  it("still rejects duration <= 0", () => {
    const validation = looseValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "1", y: "1" }, end: { x: "2", y: "2" }, duration: 0 },
      }]),
    );
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].rules[0].swipeArg.duration", "value")).toBe(true);
  });

  it("still rejects ^ and min() expressions", () => {
    const pow = looseValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "100 ^ 2", y: "100" }, end: { x: "1", y: "1" }, duration: 100 },
      }]),
    );
    expect(hasIssue(pow, "app.groups[0].rules[0].swipeArg.start.x", "value")).toBe(true);

    const fn = looseValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "min(1,2)", y: "100" }, end: { x: "1", y: "1" }, duration: 100 },
      }]),
    );
    expect(hasIssue(fn, "app.groups[0].rules[0].swipeArg.start.x", "value")).toBe(true);
  });

  it("still rejects a Position missing a single axis", () => {
    const validation = looseValidate(
      buildApp({}, [{
        key: 0,
        action: "swipe",
        matches: ['[vid="skip"]'],
        swipeArg: { start: { x: "100" }, end: { x: "1", y: "1" }, duration: 100 },
      }]),
    );
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].rules[0].swipeArg.start", "missing")).toBe(true);
  });

  it("accepts complete official control fields on groups and rules", () => {
    const validation = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [{
        key: 0,
        name: "g",
        actionDelay: 100,
        actionCd: 1000,
        matchDelay: 50,
        forcedTime: 10000,
        order: 2,
        priorityTime: 3000,
        priorityActionMaximum: 2,
        actionCdKey: 11,
        actionMaximumKey: 12,
        scopeKeys: [1, 2],
        ignoreGlobalGroupMatch: true,
        excludeSnapshotUrls: ["https://i.gkd.li/i/1"],
        versionCode: { include: [10, 11], exclude: [9], minimum: 8, maximum: 20 },
        versionName: { include: ["1.0"], exclude: ["0.9"], pattern: "^2\\." },
        rules: [{
          key: 0,
          matches: ['[vid="skip"]'],
          matchDelay: 50,
          forcedTime: 10000,
          order: 2,
          priorityTime: 3000,
          priorityActionMaximum: 2,
          actionCdKey: 11,
          actionMaximumKey: 12,
        }, {
          key: 11,
          matches: ['[vid="shared-cd"]'],
        }, {
          key: 12,
          matches: ['[vid="shared-max"]'],
        }],
      }, {
        key: 1,
        name: "g1",
        rules: [{ key: 0, matches: ['[vid="g1"]'] }],
      }, {
        key: 2,
        name: "g2",
        rules: [{ key: 0, matches: ['[vid="g2"]'] }],
      }],
    }, { strict: true, validateSelectors: false });

    expect(validation.valid).toBe(true);
  });

  it("rejects invalid advanced numeric controls and malformed version matchers", () => {
    const validation = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [{
        key: 0,
        name: "g",
        matchDelay: -1,
        order: 1.5,
        priorityActionMaximum: 0,
        actionCdKey: "x",
        scopeKeys: [99],
        rules: [{
          key: 0,
          matches: ['[vid="skip"]'],
          matchDelay: 1.2,
          actionMaximumKey: 1.2,
          versionCode: { include: "1" },
          versionName: { include: [1] },
        }],
      }],
    }, { strict: true, validateSelectors: false });

    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "app.groups[0].matchDelay", "type")).toBe(false);
    expect(hasIssue(validation, "app.groups[0].matchDelay", "value")).toBe(true);
    expect(hasIssue(validation, "app.groups[0].order", "type")).toBe(true);
    expect(hasIssue(validation, "app.groups[0].priorityActionMaximum", "value")).toBe(true);
    expect(hasIssue(validation, "app.groups[0].actionCdKey", "type")).toBe(true);
    expect(hasIssue(validation, "app.groups[0].scopeKeys", "value")).toBe(true);
    expect(hasIssue(validation, "app.groups[0].rules[0].matchDelay", "type")).toBe(true);
    expect(hasIssue(validation, "app.groups[0].rules[0].actionMaximumKey", "type")).toBe(true);
    expect(hasIssue(validation, "app.groups[0].rules[0].versionCode.include", "type")).toBe(true);
    expect(hasIssue(validation, "app.groups[0].rules[0].versionName.include", "type")).toBe(true);
  });

  it("validates global rule groups with their official field set", () => {
    const valid = validateGlobalRuleGroup({
      key: 1,
      name: "全局弹窗",
      matchAnyApp: false,
      apps: [{ id: "com.demo", enable: true, versionCode: { minimum: 10 } }],
      rules: [{ key: 2, matches: '[text="关闭"]', action: "clickCenter", matchDelay: 50 }],
    }, { strict: true, validateSelectors: false });
    expect(valid.valid).toBe(true);

    const invalid = validateGlobalRuleGroup({
      key: 1,
      name: "全局弹窗",
      matchAnyApp: "yes",
      apps: [{ id: "com.demo", enable: "yes" }],
      rules: [{ key: 2, matches: "A", matchDelay: "bad", activityIds: ["Bad"] }],
    }, { strict: true, validateSelectors: false });
    expect(invalid.valid).toBe(false);
    expect(hasIssue(invalid, "globalGroup.matchAnyApp", "type")).toBe(true);
    expect(hasIssue(invalid, "globalGroup.apps[0].enable", "type")).toBe(true);
    expect(hasIssue(invalid, "globalGroup.rules[0].matchDelay", "type")).toBe(true);
    expect(hasIssue(invalid, "globalGroup.rules[0].activityIds", "unknown-field")).toBe(true);
  });

  it("reports subscription-level errors in both apps and global groups", () => {
    const validation = validateSubscriptionDraft({
      id: 1,
      name: "测试订阅",
      version: 1,
      author: "local",
      apps: [{
        id: "com.demo",
        name: "Demo",
        groups: [{ key: 1, name: "g", rules: [{ matches: "A", matchDelay: "bad" }] }],
      }],
      globalGroups: [{
        key: 2,
        name: "全局",
        rules: [{ key: 3, matches: "B", actionMaximum: 0 }],
      }],
      categories: [{ key: 1, name: "分类", enable: "yes" }],
    }, { strict: false, validateSelectors: false });
    expect(validation.valid).toBe(false);
    expect(hasIssue(validation, "subscription.apps[0].groups[0].rules[0].matchDelay", "type")).toBe(true);
    expect(hasIssue(validation, "subscription.globalGroups[0].rules[0].actionMaximum", "value")).toBe(true);
    expect(hasIssue(validation, "subscription.categories[0].enable", "type")).toBe(true);
  });
});

describe("official GKD field alignment", () => {
  it("accepts scalar scopeKeys (official IArray<Integer>) and validates its reference", () => {
    const valid = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [
        { key: 1, name: "g1", rules: [{ key: 1, matches: "A" }] },
        { key: 2, name: "g2", scopeKeys: 1, rules: [{ key: 2, preKeys: 1, matches: "B" }] },
      ],
    }, { strict: true, validateSelectors: false });
    expect(valid.valid).toBe(true);

    const missing = validateAppRuleDraft({
      id: "com.demo",
      name: "Demo",
      groups: [{ key: 2, name: "g2", scopeKeys: 99, rules: [{ key: 2, matches: "B" }] }],
    }, { strict: true, validateSelectors: false });
    expect(missing.valid).toBe(false);
    expect(hasIssue(missing, "app.groups[0].scopeKeys", "value")).toBe(true);
  });

  it("allows global-only subscriptions without apps (official RawSubscription.apps is optional)", () => {
    const validation = validateSubscriptionDraft({
      id: 1,
      name: "全局订阅",
      version: 1,
      globalGroups: [{ key: 1, name: "全局", rules: [{ key: 1, matches: "A" }] }],
    }, { strict: true, validateSelectors: false });
    expect(validation.valid).toBe(true);
  });

  it("accepts category desc and rejects rule-level enable in strict mode", () => {
    const withDesc = validateSubscriptionDraft({
      id: 1, name: "订阅", version: 1, apps: [],
      categories: [{ key: 1, name: "分类", desc: "分类说明", enable: null }],
    }, { strict: true, validateSelectors: false });
    expect(withDesc.valid).toBe(true);

    const ruleEnable = validateAppRuleDraft({
      id: "com.demo", name: "Demo",
      groups: [{ key: 1, name: "g", rules: [{ key: 1, matches: "A", enable: false }] }],
    }, { strict: true, validateSelectors: false });
    expect(ruleEnable.valid).toBe(false);
    expect(hasIssue(ruleEnable, "app.groups[0].rules[0].enable", "unknown-field")).toBe(true);

    const groupEnable = validateAppRuleDraft({
      id: "com.demo", name: "Demo",
      groups: [{ key: 1, name: "g", enable: false, rules: [{ key: 1, matches: "A" }] }],
    }, { strict: true, validateSelectors: false });
    expect(groupEnable.valid).toBe(true);
  });

  it("allows enable on global group apps but rejects it on global rule apps in strict mode", () => {
    const groupApps = validateGlobalRuleGroup({
      key: 1, name: "全局", apps: [{ id: "com.demo", enable: false }],
      rules: [{ key: 1, matches: "A" }],
    }, { strict: true, validateSelectors: false });
    expect(groupApps.valid).toBe(true);

    const ruleApps = validateGlobalRuleGroup({
      key: 1, name: "全局",
      rules: [{ key: 1, matches: "A", apps: [{ id: "com.demo", enable: true }] }],
    }, { strict: true, validateSelectors: false });
    expect(ruleApps.valid).toBe(false);
    expect(hasIssue(ruleApps, "globalGroup.rules[0].apps[0].enable", "unknown-field")).toBe(true);
  });

  it("rejects dangling actionCdKey / actionMaximumKey references in the current scope", () => {
    const invalid = validateAppRuleDraft({
      id: "com.demo", name: "Demo",
      groups: [{
        key: 1, name: "g", actionCdKey: 99,
        rules: [{ key: 1, matches: "A", actionMaximumKey: 98 }],
      }],
    }, { strict: true, validateSelectors: false });
    expect(invalid.valid).toBe(false);
    expect(hasIssue(invalid, "app.groups[0].actionCdKey", "value")).toBe(true);
    expect(hasIssue(invalid, "app.groups[0].rules[0].actionMaximumKey", "value")).toBe(true);

    const valid = validateAppRuleDraft({
      id: "com.demo", name: "Demo",
      groups: [
        { key: 1, name: "base", rules: [{ key: 7, matches: "A" }] },
        { key: 2, name: "g", scopeKeys: 1, actionCdKey: 7, actionMaximumKey: 7,
          rules: [{ key: 1, matches: "B", actionCdKey: 7, actionMaximumKey: 7 }] },
      ],
    }, { strict: true, validateSelectors: false });
    expect(valid.valid).toBe(true);
  });

  it("enforces that position only pairs with clickCenter / longClickCenter when action is explicit", () => {
    const position = { x: "width / 2", y: "height / 2" };
    const make = (action?: string) => validateAppRuleDraft({
      id: "com.demo", name: "Demo",
      groups: [{ key: 1, name: "g", rules: [{
        key: 1, matches: "A",
        ...(action ? { action } : {}),
        position,
      }] }],
    }, { strict: true, validateSelectors: false });

    for (const action of ["click", "longClick", "clickNode", "back", "none"]) {
      const result = make(action);
      expect(result.valid, action).toBe(false);
      expect(hasIssue(result, "app.groups[0].rules[0].position", "value"), action).toBe(true);
    }
    expect(make("clickCenter").valid).toBe(true);
    expect(make("longClickCenter").valid).toBe(true);
    expect(make().valid).toBe(true);
  });

  it("rejects legacy cd/delay aliases on global groups and rules in strict mode", () => {
    const groupAlias = validateGlobalRuleGroup({
      key: 1, name: "全局", cd: 1000, rules: [{ key: 1, matches: "A" }],
    }, { strict: true, validateSelectors: false });
    expect(groupAlias.valid).toBe(false);
    expect(hasIssue(groupAlias, "globalGroup.cd", "unknown-field")).toBe(true);

    const ruleAlias = validateGlobalRuleGroup({
      key: 1, name: "全局", rules: [{ key: 1, matches: "A", delay: 100 }],
    }, { strict: true, validateSelectors: false });
    expect(ruleAlias.valid).toBe(false);
    expect(hasIssue(ruleAlias, "globalGroup.rules[0].delay", "unknown-field")).toBe(true);
  });

  it("rejects a group whose scopeKeys references itself", () => {
    const result = validateAppRuleDraft({
      id: "com.demo", name: "Demo",
      groups: [{ key: 1, name: "g", scopeKeys: [1], rules: [{ key: 1, matches: "A" }] }],
    }, { strict: true, validateSelectors: false });
    expect(result.valid).toBe(false);
    expect(hasIssue(result, "app.groups[0].scopeKeys", "value")).toBe(true);
  });

  it("treats explicit null action as absent when resolving position linkage", () => {
    const position = { x: "width / 2", y: "height / 2" };
    const withCenterGroup = validateAppRuleDraft({
      id: "com.demo", name: "Demo",
      groups: [{ key: 1, name: "g", action: "clickCenter", rules: [{
        key: 1, matches: "A", action: null, position,
      }] }],
    }, { strict: true, validateSelectors: false });
    expect(withCenterGroup.valid).toBe(true);

    const withClickGroup = validateAppRuleDraft({
      id: "com.demo", name: "Demo",
      groups: [{ key: 1, name: "g", action: "click", rules: [{
        key: 1, matches: "A", action: null, position,
      }] }],
    }, { strict: true, validateSelectors: false });
    expect(withClickGroup.valid).toBe(false);
    expect(hasIssue(withClickGroup, "app.groups[0].rules[0].position", "value")).toBe(true);
  });

  it("type-checks optional subscription URLs", () => {
    const result = validateSubscriptionDraft({
      id: 1, name: "订阅", version: 1, apps: [],
      updateUrl: 123,
      checkUpdateUrl: {},
      supportUri: [],
    }, { strict: true, validateSelectors: false });
    expect(result.valid).toBe(false);
    expect(hasIssue(result, "subscription.updateUrl", "type")).toBe(true);
    expect(hasIssue(result, "subscription.checkUpdateUrl", "type")).toBe(true);
    expect(hasIssue(result, "subscription.supportUri", "type")).toBe(true);
  });
});
