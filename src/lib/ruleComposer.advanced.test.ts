import JSON5 from "json5";
import { describe, expect, it } from "vitest";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import {
  composeAppRuleDraft,
  composeGlobalRuleGroup,
  createComposeStep,
  stringifyGlobalRuleOutput,
  stringifyRuleOutput,
} from "./ruleComposer";
import { validateAppRuleDraft, validateGlobalRuleGroup } from "./gkdRuleValidation";

function makeSnapshot(): ParsedGkdSnapshot {
  const node: NormalizedSnapshotNode = {
    id: 1,
    pid: -1,
    idQf: null,
    textQf: null,
    children: [],
    attr: {
      id: "com.demo:id/ok",
      vid: "ok",
      name: "android.widget.Button",
      text: "确定",
      desc: null,
      clickable: true,
      focusable: true,
      checkable: false,
      checked: false,
      editable: false,
      longClickable: false,
      visibleToUser: true,
      left: 0,
      top: 0,
      right: 100,
      bottom: 50,
      width: 100,
      height: 50,
      childCount: 0,
      index: 0,
      depth: 0,
    },
  };
  return {
    id: 1,
    appId: "com.demo",
    activityId: "com.demo.MainActivity",
    screenWidth: 400,
    screenHeight: 800,
    isLandscape: false,
    nodes: [node],
    nodeById: new Map([[node.id, node]]),
    screenshotUrl: "",
    sourceName: "test",
  };
}

describe("rule composer official control fields", () => {
  it("writes extended control fields without changing existing defaults", () => {
    const snapshot = makeSnapshot();
    const step = createComposeStep(snapshot, 1, "step-1");
    expect(step).not.toBeNull();
    if (!step) return;
    const result = composeAppRuleDraft({
      snapshot,
      steps: [{
        ...step,
        matchDelay: 50,
        forcedTime: 10000,
        order: 3,
        priorityTime: 3000,
        priorityActionMaximum: 2,
        actionCdKey: 11,
        actionMaximumKey: 12,
        anyMatches: ['[text="取消"]', '[text="关闭"]'],
        excludeSnapshotUrls: ["https://i.gkd.li/i/1"],
        versionCode: { include: [10, 11], exclude: [9], minimum: 8, maximum: 20 },
        versionName: { include: ["1.0"], exclude: ["0.9"], pattern: "^2\\." },
      }],
      group: {
        name: "规则组",
        matchDelay: 40,
        order: 2,
        priorityTime: 2000,
        priorityActionMaximum: 1,
        actionCdKey: 7,
        actionMaximumKey: 8,
        excludeSnapshotUrls: ["https://i.gkd.li/i/2"],
        versionCode: { minimum: 5 },
        versionName: { pattern: "^1\\." },
        ignoreGlobalGroupMatch: true,
      },
    });

    expect(result.draft).not.toBeNull();
    if (!result.draft) return;
    const group = result.draft.groups[0];
    expect(group.matchDelay).toBe(40);
    expect(group.order).toBe(2);
    expect(group.priorityTime).toBe(2000);
    expect(group.priorityActionMaximum).toBe(1);
    expect(group.actionCdKey).toBe(7);
    expect(group.actionMaximumKey).toBe(8);
    expect(group.versionCode).toEqual({ minimum: 5 });
    expect(group.versionName).toEqual({ pattern: "^1\\." });
    expect(group.ignoreGlobalGroupMatch).toBe(true);
    const rule = group.rules[0];
    expect(rule.matchDelay).toBe(50);
    expect(rule.forcedTime).toBe(10000);
    expect(rule.order).toBe(3);
    expect(rule.priorityTime).toBe(3000);
    expect(rule.priorityActionMaximum).toBe(2);
    expect(rule.actionCdKey).toBe(11);
    expect(rule.actionMaximumKey).toBe(12);
    expect(rule.anyMatches).toEqual(['[text="取消"]', '[text="关闭"]']);
    expect(rule.versionCode).toEqual({
      include: [10, 11],
      exclude: [9],
      minimum: 8,
      maximum: 20,
    });
    expect(rule.versionName).toEqual({
      include: ["1.0"],
      exclude: ["0.9"],
      pattern: "^2\\.",
    });
    expect(rule.excludeSnapshotUrls).toEqual([
      "https://i.gkd.li/i/1",
      "https://i.gkd.li/i/2",
    ]);
    expect(validateAppRuleDraft(result.draft, {
      strict: true,
      validateSelectors: false,
    }).valid).toBe(true);
  });

  it("composes a from-scratch global rule group without app scope fields", () => {
    const snapshot = makeSnapshot();
    const step = createComposeStep(snapshot, 1, "step-global");
    expect(step).not.toBeNull();
    if (!step) return;
    const result = composeGlobalRuleGroup({
      snapshot,
      steps: [{
        ...step,
        action: "click",
        matchAnyApp: true,
        matchLauncher: true,
        apps: [{ id: "com.demo", enable: true }],
      }],
      scope: "global",
      group: {
        name: "全局关闭弹窗",
        desc: "任意应用可用",
        matchAnyApp: false,
        matchLauncher: false,
        matchSystemApp: true,
        apps: [{ id: "com.demo", enable: true }],
        disableIfAppGroupMatch: "应用内规则",
        actionDelay: 100,
        versionCode: { minimum: 1 },
      },
    });

    expect(result.draft).toBeNull();
    expect(result.globalGroup).not.toBeNull();
    if (!result.globalGroup) return;
    expect(result.globalGroup).toMatchObject({
      key: 0,
      name: "全局关闭弹窗",
      matchAnyApp: false,
      matchLauncher: false,
      matchSystemApp: true,
      apps: [{ id: "com.demo", enable: true }],
      disableIfAppGroupMatch: "应用内规则",
      actionDelay: 100,
    });
    expect(result.globalGroup).not.toHaveProperty("activityIds");
    expect(result.globalGroup).not.toHaveProperty("versionCode");
    const rule = result.globalGroup.rules[0];
    expect(rule).not.toHaveProperty("activityIds");
    expect(rule).not.toHaveProperty("versionCode");
    expect(rule).toMatchObject({
      matches: ['Button[vid="ok"][text="确定"]'],
      action: "click",
      matchAnyApp: true,
      matchLauncher: true,
      apps: [{ id: "com.demo", enable: true }],
    });
    expect(validateGlobalRuleGroup(result.globalGroup, {
      strict: true,
      validateSelectors: false,
    }).valid).toBe(true);
    const parsedGroup = JSON5.parse(result.json5) as Record<string, unknown>;
    expect(parsedGroup).toMatchObject({
      key: 0,
      name: "全局关闭弹窗",
      matchAnyApp: false,
      matchLauncher: false,
      matchSystemApp: true,
    });
    const parsedRule = (parsedGroup.rules as Array<Record<string, unknown>>)[0];
    expect(parsedRule.matches).toBe('Button[vid="ok"][text="确定"]');
    expect(parsedRule).not.toHaveProperty("activityIds");
    expect(parsedRule).not.toHaveProperty("versionCode");
    expect(JSON5.parse(stringifyGlobalRuleOutput(result.globalGroup, "rule"))).toEqual(
      JSON.parse(JSON.stringify(parsedRule)),
    );
  });

  it("does not emit extended fields when they are unset", () => {
    const snapshot = makeSnapshot();
    const step = createComposeStep(snapshot, 1, "step-1");
    expect(step).not.toBeNull();
    if (!step) return;
    const result = composeAppRuleDraft({
      snapshot,
      steps: [step],
      group: { name: "规则组" },
    });
    expect(result.draft).not.toBeNull();
    if (!result.draft) return;
    const group = result.draft.groups[0];
    const rule = group.rules[0];
    expect(group.matchDelay).toBeUndefined();
    expect(group.order).toBeUndefined();
    expect(group.versionCode).toBeUndefined();
    expect(group.scopeKeys).toBeUndefined();
    expect(rule.matchDelay).toBeUndefined();
    expect(rule.forcedTime).toBeUndefined();
    expect(rule.excludeSnapshotUrls).toBeUndefined();
  });

  it("outputs app, group and first-rule levels from the same validated draft", () => {
    const snapshot = makeSnapshot();
    const step = createComposeStep(snapshot, 1, "step-1");
    expect(step).not.toBeNull();
    if (!step) return;
    const result = composeAppRuleDraft({
      snapshot,
      steps: [step],
      group: { name: "规则组", key: 4 },
    });
    expect(result.draft).not.toBeNull();
    if (!result.draft) return;
    expect(JSON5.parse(stringifyRuleOutput(result.draft, "app"))).toMatchObject({
      id: "com.demo",
      name: "com.demo",
      groups: [{ key: 4 }],
    });
    expect(JSON5.parse(stringifyRuleOutput(result.draft, "group"))).toMatchObject({
      key: 4,
      rules: [{ matches: expect.any(String) }],
    });
    expect(JSON5.parse(stringifyRuleOutput(result.draft, "rule"))).toMatchObject({
      matches: expect.any(String),
    });
  });
});
