/**
 * 规则组装核心：把面板里的步骤（ComposeStep）装配成 GKD 官方的 AppRuleDraft。
 *
 * 官方语义约束：
 * - 一条 rule = 一个 matches（AND，末项为点击目标）+ 一个 action；
 * - 多节点顺序执行 = 同一 group 多条 rule + 规则级 preKeys 链；
 * - 参数默认写在 rule 级（避免 group 级 matchTime/actionMaximum 被整组共享）。
 * 只输出官方字段，未知字段由 gkdRuleValidation 拦截。
 */
import JSON5 from "json5";
import type { ParsedGkdSnapshot, NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { AppRuleDraft, RuleDraft, SelectorValidation } from "../types/ruleDraft";
import type {
  ComposeInput,
  ComposeResult,
  ComposeStep,
  ComposeStepBuildResult,
  ComposeStepResult,
} from "../types/ruleComposer";
import type { GkdActionName } from "../data/composeCapabilities";
import { GKD_ACTION_VALUES, getGkdAction } from "../data/composeCapabilities";
import { buildComposeMatches, buildSwipeArg, centerPosition } from "./selectorForm";
import { canSelectorFastQuery, validateGkdSelectorSyntax } from "./selectorAdapter";
import { validateAppRuleDraft } from "./gkdRuleValidation";
import { validateAppRuleAgainstSnapshot } from "./selectorMatcher";
import { compactSingletonMatches } from "./ruleDraft";

const BACK_TRIGGER_SELECTOR = "[parent=null]";

/** 根据节点可点击性推荐动作；与单步候选的默认一致。 */
export function recommendAction(node: NormalizedSnapshotNode | null): GkdActionName {
  if (!node) return "back";
  if (node.attr.clickable) return "click";
  if (node.attr.longClickable) return "longClick";
  return "clickCenter";
}

function nonNegativeInt(value: number | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (!Number.isFinite(value) || value < 0) return undefined;
  return Math.round(value);
}

function positiveInt(value: number | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (!Number.isFinite(value) || value < 1) return undefined;
  return Math.round(value);
}

function normalizeStringList(value: string[] | undefined): string | string[] | undefined {
  if (!value) return undefined;
  const list = value.map((item) => item.trim()).filter(Boolean);
  if (list.length === 0) return undefined;
  return list.length === 1 ? list[0] : list;
}

/** 面板新建步骤的默认值（选中节点后调用）。 */
export function createComposeStep(
  snapshot: ParsedGkdSnapshot,
  nodeId: number,
  id: string,
): ComposeStep | null {
  const node = snapshot.nodeById.get(nodeId);
  if (!node) return null;
  return {
    id,
    nodeId,
    nodeLabel: node.attr.text || node.attr.desc || node.attr.vid || node.attr.id || `#${nodeId}`,
    action: recommendAction(node),
    selectorForm: "full",
    contextMode: "target",
    contextNodeId: null,
    actionDelay: null,
    actionCd: null,
    actionMaximum: null,
    matchTime: null,
    resetMatch: "",
    activityIds: snapshot.activityId ? [snapshot.activityId] : [],
    excludeActivityIds: [],
    fastQuery: null,
    matchRoot: null,
    position: null,
    swipeArg: null,
    swipeArgOverride: null,
    preKeys: null,
    guardNodeIds: [],
    excludeNodeIds: [],
    returnSelector: null,
    selectorOverride: null,
    matchesOverride: null,
  };
}

/** 新建「返回」步骤：GKD 的 back 仍需先匹配到节点，默认用根节点，靠 preKeys 约束时机。 */
export function createBackStep(id: string): ComposeStep {
  return {
    id,
    nodeId: null,
    nodeLabel: "返回（根节点触发）",
    action: "back",
    selectorForm: "full",
    contextMode: "target",
    contextNodeId: null,
    actionDelay: null,
    actionCd: null,
    actionMaximum: 1,
    matchTime: null,
    resetMatch: "",
    activityIds: [],
    excludeActivityIds: [],
    fastQuery: null,
    matchRoot: true,
    position: null,
    swipeArg: null,
    swipeArgOverride: null,
    preKeys: null,
    guardNodeIds: [],
    excludeNodeIds: [],
    returnSelector: null,
    selectorOverride: null,
    matchesOverride: null,
  };
}

function buildStepMatches(
  snapshot: ParsedGkdSnapshot,
  step: ComposeStep,
): { matches: string[]; issues: string[] } {
  // 用户一旦改过选择器形式/上下文/文本值，就不要再沿用原候选的 matches，
  // 否则面板里选的前缀/后缀/正则会完全不生效。
  const guardNodeIds = (step.guardNodeIds ?? []).filter(
    (id): id is number => typeof id === "number",
  );
  const selectorEdited =
    step.selectorForm !== "full" ||
    step.contextMode !== "target" ||
    guardNodeIds.length > 0 ||
    Boolean(step.textValueOverride?.trim()) ||
    Boolean(step.textPrefixOverride?.trim()) ||
    Boolean(step.textSuffixOverride?.trim()) ||
    step.selectorOverride !== null && step.selectorOverride !== undefined;
  const override = (selectorEdited ? [] : (step.matchesOverride ?? []))
    .map((item) => item.trim())
    .filter(Boolean);
  if (override.length > 0) {
    const issues = override
      .map((selector) => validateGkdSelectorSyntax(selector))
      .filter((issue): issue is string => Boolean(issue))
      .map((issue) => `原候选选择器语法错误：${issue}`);
    return { matches: override, issues };
  }

  if (step.nodeId === null) {
    const returnSelector = step.returnSelector?.trim() || BACK_TRIGGER_SELECTOR;
    const issues: string[] = [];
    const syntaxIssue = validateGkdSelectorSyntax(returnSelector);
    if (syntaxIssue) issues.push(`根节点选择器语法错误：${syntaxIssue}`);
    if (returnSelector === BACK_TRIGGER_SELECTOR) {
      issues.push(
        "返回步骤自动使用根节点 [parent=null]（快照树最顶层节点，通常 #0），只靠 preKeys 约束时机；"
          + "如果前一步未执行或界面刷新导致 preKeys 状态丢失，本步可能不触发。",
      );
    }
    return { matches: [returnSelector], issues };
  }

  let built: { matches: string[]; issues: string[] };
  if (step.selectorOverride !== null && step.selectorOverride !== undefined) {
    const customSelector = step.selectorOverride.trim();
    if (!customSelector) {
      return {
        matches: [],
        issues: ["自定义选择器为空：请填写官方选择器，或点「恢复自动」按钮。"],
      };
    }
    const customSelectors = customSelector
      .split(/\n+/)
      .map((item) => item.trim())
      .filter(Boolean);
    const issues: string[] = [];
    for (const [index, selector] of customSelectors.entries()) {
      const syntaxIssue = validateGkdSelectorSyntax(selector);
      if (syntaxIssue) {
        issues.push(`自定义选择器第 ${index + 1} 行语法错误：${syntaxIssue}`);
      }
    }
    if (issues.length > 0) return { matches: [], issues };
    built = { matches: customSelectors, issues: [] };
  } else {
    const node = snapshot.nodeById.get(step.nodeId);
    if (!node) {
      return { matches: [], issues: [`快照中找不到节点 #${step.nodeId}`] };
    }
    built = buildComposeMatches({
      snapshot,
      node,
      form: step.selectorForm,
      contextMode: step.contextMode,
      contextNodeId: step.contextNodeId ?? null,
      textValueOverrides: {
        value: step.textValueOverride ?? null,
        prefix: step.textPrefixOverride ?? null,
        suffix: step.textSuffixOverride ?? null,
      },
    });
  }
  // 节点约束：要求这些节点同时存在，但不点击；目标节点必须保持在最后一条。
  const guardMatches: string[] = [];
  for (const guardId of guardNodeIds) {
    const guardNode = snapshot.nodeById.get(guardId);
    if (!guardNode) {
      built.issues.push(`快照中找不到约束节点 #${guardId}`);
      continue;
    }
    const guard = buildComposeMatches({
      snapshot,
      node: guardNode,
      form: "full",
      contextMode: "target",
    });
    if (guard.matches.length === 0) {
      built.issues.push(`约束节点 #${guardId} 缺少可用属性，无法生成条件选择器`);
      continue;
    }
    guardMatches.push(...guard.matches);
  }
  return {
    matches: [...guardMatches, ...built.matches],
    issues: built.issues,
  };
}

/** 单步 → RuleDraft。 */
export function buildComposeStepRule(
  snapshot: ParsedGkdSnapshot,
  step: ComposeStep,
  index: number,
): ComposeStepBuildResult {
  const issues: string[] = [];
  const key = index + 1;
  const { matches, issues: matchIssues } = buildStepMatches(snapshot, step);
  issues.push(...matchIssues);
  if (matches.length === 0) {
    return { rule: null, matches, issues };
  }

  const requestedAction = step.action;
  const action = GKD_ACTION_VALUES.has(requestedAction) ? requestedAction : "click";
  if (!GKD_ACTION_VALUES.has(requestedAction)) {
    issues.push(`动作 ${String(requestedAction)} 不是 GKD 官方 action，已回退 click`);
  }
  const actionCapability = getGkdAction(action);
  const rule: RuleDraft = {
    key,
    matches,
  };

  const excludeNodeIds = (step.excludeNodeIds ?? []).filter(
    (id): id is number => typeof id === "number",
  );
  const excludeMatches: string[] = [];
  for (const excludeId of excludeNodeIds) {
    const excludeNode = snapshot.nodeById.get(excludeId);
    if (!excludeNode) {
      issues.push(`快照中找不到排除节点 #${excludeId}`);
      continue;
    }
    const excluded = buildComposeMatches({
      snapshot,
      node: excludeNode,
      form: "full",
      contextMode: "target",
    });
    for (const match of excluded.matches) {
      if (!matches.includes(match) && !excludeMatches.includes(match)) {
        excludeMatches.push(match);
      }
    }
  }
  if (excludeMatches.length > 0) {
    if (step.excludeMode === "all") {
      rule.excludeAllMatches = excludeMatches;
    } else {
      rule.excludeMatches = excludeMatches;
    }
  }

  const ruleName = (step.ruleName ?? step.nodeLabel ?? "").trim();
  if (ruleName) rule.name = ruleName;

  rule.action = action;

  if (action === "swipe") {
    if (step.swipeArgOverride) {
      rule.swipeArg = step.swipeArgOverride;
    } else if (step.swipeArg) {
      rule.swipeArg = buildSwipeArg(step.swipeArg);
    } else {
      rule.swipeArg = buildSwipeArg({ direction: "up", distancePercent: 60, duration: 300 });
      issues.push("滑动动作缺少参数，已使用默认「上滑 60% / 300ms」");
    }
  } else if (step.swipeArg) {
    issues.push("当前动作不是 swipe，已忽略滑动参数");
  }

  if (actionCapability?.supportsPosition && step.position) {
    rule.position = step.position;
  } else if (actionCapability?.supportsPosition && action === "clickCenter") {
    rule.position = centerPosition();
  }

  const actionDelay = nonNegativeInt(step.actionDelay);
  if (actionDelay !== undefined) rule.actionDelay = actionDelay;
  const actionCd = nonNegativeInt(step.actionCd);
  if (actionCd !== undefined) rule.actionCd = actionCd;
  const actionMaximum = positiveInt(step.actionMaximum);
  if (actionMaximum !== undefined) rule.actionMaximum = actionMaximum;
  const matchTime = nonNegativeInt(step.matchTime);
  if (matchTime !== undefined) rule.matchTime = matchTime;
  if (step.resetMatch === "app" || step.resetMatch === "activity" || step.resetMatch === "match") {
    rule.resetMatch = step.resetMatch;
  }

  const activityIds = normalizeStringList(step.activityIds);
  if (activityIds) rule.activityIds = activityIds;
  const excludeActivityIds = normalizeStringList(step.excludeActivityIds);
  if (excludeActivityIds) rule.excludeActivityIds = excludeActivityIds;

  if (step.matchRoot === true) rule.matchRoot = true;

  // 正则选择器（~= / !~=）不自动使用 fastQuery：快速查找依赖节点被标记「可快速查找」，
  // 正则筛选与快速查找的返回顺序绑定，未标记时可能直接查不到节点。
  const hasRegexSelector = matches.some((match) => /\[[^\]]*!?~=/.test(match));
  const allFastQuery =
    matches.length > 0 &&
    !hasRegexSelector &&
    !(step.guardNodeIds && step.guardNodeIds.length > 0) &&
    !(step.excludeNodeIds && step.excludeNodeIds.length > 0) &&
    matches.every(canSelectorFastQuery);
  if (step.fastQuery === true) {
    if (allFastQuery) {
      rule.fastQuery = true;
    } else {
      issues.push("选择器不满足 fastQuery 规定格式（或含正则），已关闭快速查询");
    }
  } else if (step.fastQuery === null || step.fastQuery === undefined) {
    if (allFastQuery) rule.fastQuery = true;
  }

  if (step.preKeys && step.preKeys.length > 0) {
    rule.preKeys = [...new Set(step.preKeys)].sort((a, b) => a - b);
  }

  return { rule, matches, issues };
}

/** 多步骤 + 组选项 → AppRuleDraft，并返回逐步骤验证与问题。 */
export function composeAppRuleDraft(input: ComposeInput): ComposeResult {
  const { snapshot, steps, group } = input;
  const issues: string[] = [];

  const builtEntries = steps.map((step, stepIndex) => ({
    step,
    stepIndex,
    built: buildComposeStepRule(snapshot, step, stepIndex),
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
    // 多条动作时仍写 key 1..N，供 preKeys 顺序引用。
    if (successfulEntries.length === 1) {
      delete (rule as Partial<RuleDraft>).key;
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
  if (snapshotUrls.length > 0 || exampleUrls.length > 0) {
    for (const rule of rules) {
      if (snapshotUrls.length > 0) rule.snapshotUrls = [...snapshotUrls];
      if (exampleUrls.length > 0) rule.exampleUrls = [...exampleUrls];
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
      steps: stepResults,
      issues: issues.length > 0 ? issues : ["至少需要一条可用步骤才能生成规则"],
      json5: "",
    };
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

/** preKeys 跨规则校验：引用存在、非自引用、无环。 */
export function validateComposePreKeys(draft: AppRuleDraft): string[] {
  const issues: string[] = [];
  const rules = draft.groups.flatMap((group) => group.rules);
  const keys = rules.map((rule) => rule.key);
  const keySet = new Set(keys);
  if (keySet.size !== keys.length) {
    issues.push("规则 key 存在重复，preKeys 无法可靠引用");
  }
  if (rules.length > 0 && (rules[0].preKeys?.length ?? 0) > 0) {
    issues.push("第一条规则不应设置 preKeys（前面没有可依赖的步骤）");
  }

  const graph = new Map<number, number[]>();
  for (const rule of rules) {
    const preKeys = rule.preKeys ?? [];
    for (const preKey of preKeys) {
      if (!Number.isInteger(preKey) || !keySet.has(preKey)) {
        issues.push(`规则 key=${rule.key} 的 preKeys 引用了不存在的 key=${String(preKey)}`);
      }
      if (preKey === rule.key) {
        issues.push(`规则 key=${rule.key} 的 preKeys 不能引用自身`);
      }
    }
    graph.set(rule.key, preKeys.filter((preKey) => preKey !== rule.key && keySet.has(preKey)));
  }

  const visiting = new Set<number>();
  const visited = new Set<number>();
  const visit = (key: number): boolean => {
    if (visiting.has(key)) return true;
    if (visited.has(key)) return false;
    visiting.add(key);
    for (const next of graph.get(key) ?? []) {
      if (visit(next)) return true;
    }
    visiting.delete(key);
    visited.add(key);
    return false;
  };
  for (const key of keys) {
    if (visit(key)) {
      issues.push("preKeys 引用成环，顺序执行无法成立");
      break;
    }
  }

  return issues;
}

/** 统一 JSON5 输出（单值 matches 压缩成字符串，与单步复制保持一致）。 */
export function stringifyComposeDraft(draft: AppRuleDraft): string {
  return JSON5.stringify(compactSingletonMatches(draft), null, 2);
}

/** 面板底部摘要用：每步命中的点击目标数。 */
export function composeStepHitCount(step: ComposeStepResult): number | null {
  return step.validation?.hitCount ?? null;
}
