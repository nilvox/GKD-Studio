/** Split from ruleComposer.ts — behavior preserved; public API is re-exported by ./ruleComposer. */
import JSON5 from "json5";
import type { AppRuleDraft, AppRuleGroup, GlobalRuleDraft, GlobalRuleGroup, RuleDraft, SelectorValidation } from "../types/ruleDraft";
import type { ComposeInput, ComposeGroupOptions, ComposeResult, ComposeStep, ComposeStepBuildResult, ComposeStepResult } from "../types/ruleComposer";
import { validateAppRuleDraft, validateGlobalRuleGroup } from "./gkdRuleValidation";
import { validateAppRuleAgainstSnapshot } from "./selectorMatcher";
import { compactSingletonMatches } from "./ruleDraft";
import { normalizeGlobalApps } from "./gkdGlobalScope";
import { nonNegativeInt, normalizeIntegerMatcher, normalizeStringArray, normalizeStringMatcher, positiveInt, safeInt } from "./ruleComposerUtils";
import { buildComposeStepRule } from "./ruleComposerSteps";
import { validateComposePreKeys } from "./ruleComposerOutput";

export function buildGroupFields(group: ComposeGroupOptions): Partial<AppRuleGroup> {
  const fields: Partial<AppRuleGroup> = {};
  const assign = <K extends keyof AppRuleGroup>(
    key: K,
    value: AppRuleGroup[K] | undefined,
  ) => {
    if (value !== undefined) fields[key] = value;
  };
  assign("actionDelay", nonNegativeInt(group.actionDelay));
  assign("actionCd", nonNegativeInt(group.actionCd));
  assign("matchTime", nonNegativeInt(group.matchTime));
  assign("actionMaximum", positiveInt(group.actionMaximum));
  assign("matchDelay", nonNegativeInt(group.matchDelay));
  assign("forcedTime", nonNegativeInt(group.forcedTime));
  assign("order", safeInt(group.order));
  assign("priorityTime", nonNegativeInt(group.priorityTime));
  assign("priorityActionMaximum", positiveInt(group.priorityActionMaximum));
  assign("actionCdKey", safeInt(group.actionCdKey));
  assign("actionMaximumKey", safeInt(group.actionMaximumKey));
  assign("fastQuery", group.fastQuery);
  assign("matchRoot", group.matchRoot);
  assign("resetMatch", group.resetMatch);
  assign("versionCode", normalizeIntegerMatcher(group.versionCode));
  assign("versionName", normalizeStringMatcher(group.versionName));
  assign("scopeKeys", group.scopeKeys);
  assign("ignoreGlobalGroupMatch", group.ignoreGlobalGroupMatch);
  return fields;
}

export function buildGlobalGroupFields(group: ComposeGroupOptions): Partial<GlobalRuleGroup> {
  const fields: Partial<GlobalRuleGroup> = {};
  const assign = <K extends keyof GlobalRuleGroup>(
    key: K,
    value: GlobalRuleGroup[K] | undefined,
  ) => {
    if (value !== undefined) fields[key] = value;
  };
  assign("actionDelay", nonNegativeInt(group.actionDelay));
  assign("actionCd", nonNegativeInt(group.actionCd));
  assign("matchTime", nonNegativeInt(group.matchTime));
  assign("actionMaximum", positiveInt(group.actionMaximum));
  assign("matchDelay", nonNegativeInt(group.matchDelay));
  assign("forcedTime", nonNegativeInt(group.forcedTime));
  assign("order", safeInt(group.order));
  assign("priorityTime", nonNegativeInt(group.priorityTime));
  assign("priorityActionMaximum", positiveInt(group.priorityActionMaximum));
  assign("actionCdKey", safeInt(group.actionCdKey));
  assign("actionMaximumKey", safeInt(group.actionMaximumKey));
  assign("fastQuery", group.fastQuery);
  assign("matchRoot", group.matchRoot);
  assign("resetMatch", group.resetMatch);
  assign("scopeKeys", group.scopeKeys);
  assign("matchAnyApp", group.matchAnyApp);
  assign("matchLauncher", group.matchLauncher);
  assign("matchSystemApp", group.matchSystemApp);
  assign("apps", normalizeGlobalApps(group.apps));
  assign("disableIfAppGroupMatch", group.disableIfAppGroupMatch);
  return fields;
}

/** 多步骤 + 组选项 → AppRuleDraft，并返回逐步骤验证与问题。 */
export function composeAppRuleDraft(input: ComposeInput): ComposeResult {
  return composeRuleGroupDraft({ ...input, scope: "app" });
}

/** 从同一套步骤编辑器组装全局规则组；规则不含应用作用域的 Activity / 版本字段。 */
export function composeGlobalRuleGroup(input: ComposeInput): ComposeResult {
  return composeRuleGroupDraft({ ...input, scope: "global" });
}

export function composeRuleGroupDraft(input: ComposeInput): ComposeResult {
  const scope = input.scope ?? "app";
  const { snapshot, steps, group } = input;
  const issues: string[] = [];

  const builtEntries = steps.map((step, stepIndex) => ({
    step,
    stepIndex,
    built: buildComposeStepRule(snapshot, step, stepIndex, scope),
  }));
  const successfulEntries = builtEntries.filter(
    (entry) => entry.built.rule !== null,
  ) as Array<{
    step: ComposeStep;
    stepIndex: number;
    built: ComposeStepBuildResult & { rule: RuleDraft };
  }>;

  // key 只按成功步骤连续编号，避免失败步骤导致 key / preKeys 悬空。
  successfulEntries.forEach((entry, order) => {
    const rule = entry.built.rule;
    // 只有一条动作时省略 rule key：组 key 已经能唯一定位，GKD 的 rule key 是可选字段。
    // 但 actionCdKey / actionMaximumKey 要引用真实存在的规则 key，此时必须保留 key。
    if (successfulEntries.length === 1) {
      const sharesKey = rule.actionCdKey !== undefined || rule.actionMaximumKey !== undefined ||
        group.actionCdKey !== undefined || group.actionMaximumKey !== undefined;
      if (!sharesKey) delete (rule as Partial<RuleDraft>).key;
      delete rule.preKeys;
      return;
    }
    rule.key = order + 1;
    if (order === 0) {
      delete rule.preKeys;
    } else if (!entry.step.preKeys?.length) {
      rule.preKeys = [order];
    }
  });

  const rules = successfulEntries.map((entry) => entry.built.rule);
  const snapshotUrls = (group.snapshotUrls ?? []).map((url) => url.trim()).filter(Boolean);
  const exampleUrls = (group.exampleUrls ?? []).map((url) => url.trim()).filter(Boolean);
  const excludeSnapshotUrls = normalizeStringArray(group.excludeSnapshotUrls);
  if (snapshotUrls.length > 0 || exampleUrls.length > 0 || excludeSnapshotUrls) {
    for (const rule of rules) {
      if (snapshotUrls.length > 0) rule.snapshotUrls = [...snapshotUrls];
      if (exampleUrls.length > 0) rule.exampleUrls = [...exampleUrls];
      if (excludeSnapshotUrls) {
        rule.excludeSnapshotUrls = [
          ...new Set([...(rule.excludeSnapshotUrls ?? []), ...excludeSnapshotUrls]),
        ];
      }
    }
  }
  const stepResults: ComposeStepResult[] = builtEntries.map((entry) => ({
    stepId: entry.step.id,
    matches: entry.built.matches,
    rule: entry.built.rule,
    validation: null,
    issues: [...entry.built.issues],
  }));

  builtEntries.forEach((entry) => {
    if (entry.built.rule) return;
    const label = entry.step.nodeLabel ?? entry.step.id;
    issues.push(
      `步骤 ${entry.stepIndex + 1}（${label}）无法生成规则：`
        + (entry.built.issues.join("；") || "选择器未命中"),
    );
  });

  if (rules.length === 0) {
    return {
      draft: null,
      globalGroup: null,
      steps: stepResults,
      issues: issues.length > 0 ? issues : ["至少需要一条可用步骤才能生成规则"],
      json5: "",
    };
  }

  if (scope === "global") {
    const globalRules = rules as GlobalRuleDraft[];
    const globalGroup: GlobalRuleGroup = {
      key: group.key ?? 0,
      name: group.name.trim() || "自动生成",
      ...(group.desc?.trim() ? { desc: group.desc.trim() } : {}),
      ...(group.enable === false ? { enable: false } : {}),
      ...buildGlobalGroupFields(group),
      rules: globalRules,
    };
    const fieldCheck = validateGlobalRuleGroup(globalGroup, {
      strict: true,
      validateSelectors: true,
    });
    if (!fieldCheck.valid) {
      issues.push(...fieldCheck.issues.map((issue) => `${issue.path}: ${issue.message}`));
    }
    // 全局规则仍可用当前快照做选择器静态验靶；应用作用域字段单独由 GKD 执行时判断。
    const snapshotDraft = {
      id: snapshot.appId,
      name: snapshot.appInfo?.name ?? snapshot.appId,
      groups: [{ ...globalGroup, rules: globalRules }],
    } as unknown as AppRuleDraft;
    const validations: SelectorValidation[] = validateAppRuleAgainstSnapshot(
      snapshot,
      snapshotDraft,
    );
    successfulEntries.forEach((entry, order) => {
      const stepResult = stepResults[entry.stepIndex];
      if (!stepResult) return;
      const validation = validations[order] ?? null;
      stepResult.validation = validation;
      if (validation && validation.status && validation.status !== "satisfied") {
        stepResult.issues.push(
          ...(validation.diagnostics ?? [`规则静态验证未满足（${validation.status}）`]),
        );
      }
    });
    issues.push(...validateComposePreKeys(snapshotDraft));
    const json5 = fieldCheck.valid
      ? JSON5.stringify(compactSingletonMatches(globalGroup), null, 2)
      : "";
    return { draft: null, globalGroup, steps: stepResults, issues, json5 };
  }

  const draft: AppRuleDraft = {
    id: snapshot.appId,
    name: snapshot.appInfo?.name ?? snapshot.appId,
    groups: [
      {
        key: group.key ?? 0,
        name: group.name.trim() || "自动生成",
        ...(group.desc?.trim() ? { desc: group.desc.trim() } : {}),
        ...(group.enable === false ? { enable: false } : {}),
        ...buildGroupFields(group),
        rules,
      },
    ],
  };

  const fieldCheck = validateAppRuleDraft(draft, {
    strict: true,
    validateSelectors: true,
  });
  if (!fieldCheck.valid) {
    issues.push(...fieldCheck.issues.map((issue) => `${issue.path}: ${issue.message}`));
  }

  const validations: SelectorValidation[] = validateAppRuleAgainstSnapshot(snapshot, draft);
  successfulEntries.forEach((entry, order) => {
    const stepResult = stepResults[entry.stepIndex];
    if (!stepResult) return;
    const validation = validations[order] ?? null;
    stepResult.validation = validation;
    if (validation && validation.status && validation.status !== "satisfied") {
      stepResult.issues.push(
        ...(validation.diagnostics ?? [`规则静态验证未满足（${validation.status}）`]),
      );
    }
  });

  issues.push(...validateComposePreKeys(draft));

  const json5 = fieldCheck.valid
    ? JSON5.stringify(compactSingletonMatches(draft), null, 2)
    : "";

  return { draft, steps: stepResults, issues, json5 };
}
