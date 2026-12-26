/** Split from ruleComposer.ts — behavior preserved; public API is re-exported by ./ruleComposer. */
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { GlobalRuleDraft, RuleDraft } from "../types/ruleDraft";
import type { ComposeRuleScope, ComposeStep, ComposeStepBuildResult } from "../types/ruleComposer";
import { GKD_ACTION_VALUES, getGkdAction } from "../data/composeCapabilities";
import { buildComposeMatches, buildSwipeArg, centerPosition } from "./selectorForm";
import { canSelectorFastQuery, validateGkdSelectorSyntax } from "./selectorAdapter";
import { normalizeGlobalApps } from "./gkdGlobalScope";
import { BACK_TRIGGER_SELECTOR, nonNegativeInt, normalizeIntegerMatcher, normalizeStringArray, normalizeStringList, normalizeStringMatcher, positiveInt, recommendAction, safeInt } from "./ruleComposerUtils";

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
    matchDelay: null,
    forcedTime: null,
    order: null,
    priorityTime: null,
    priorityActionMaximum: null,
    actionCdKey: null,
    actionMaximumKey: null,
    versionCode: null,
    versionName: null,
    excludeSnapshotUrls: [],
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
    matchDelay: null,
    forcedTime: null,
    order: null,
    priorityTime: null,
    priorityActionMaximum: null,
    actionCdKey: null,
    actionMaximumKey: null,
    versionCode: null,
    versionName: null,
    excludeSnapshotUrls: [],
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

export function buildStepMatches(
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
  scope: ComposeRuleScope = "app",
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
  const rawExcludeMatches = normalizeStringArray(step.excludeMatches ?? undefined) ?? [];
  const rawExcludeAllMatches = normalizeStringArray(step.excludeAllMatches ?? undefined) ?? [];
  for (const match of rawExcludeMatches) {
    if (!matches.includes(match) && !excludeMatches.includes(match)) {
      excludeMatches.push(match);
    }
  }
  if (rawExcludeAllMatches.length > 0) {
    if (excludeMatches.length > 0) {
      rule.excludeMatches = excludeMatches;
    }
    rule.excludeAllMatches = [...new Set(rawExcludeAllMatches)];
  } else if (excludeMatches.length > 0) {
    if (step.excludeMode === "all") {
      rule.excludeAllMatches = excludeMatches;
    } else {
      rule.excludeMatches = excludeMatches;
    }
  }

  const ruleName = (step.ruleName ?? step.nodeLabel ?? "").trim();
  if (ruleName) rule.name = ruleName;

  rule.action = action;
  const anyMatches = normalizeStringArray(step.anyMatches ?? undefined);
  if (anyMatches) rule.anyMatches = anyMatches;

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
    // 非滑动动作保留面板里的滑动草稿，避免切换动作后丢失已调好的轨迹；
    // 装配阶段不写入 swipeArg，也不生成警告打断复制。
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
  const matchDelay = nonNegativeInt(step.matchDelay);
  if (matchDelay !== undefined) rule.matchDelay = matchDelay;
  const forcedTime = nonNegativeInt(step.forcedTime);
  if (forcedTime !== undefined) rule.forcedTime = forcedTime;
  const order = safeInt(step.order);
  if (order !== undefined) rule.order = order;
  const priorityTime = nonNegativeInt(step.priorityTime);
  if (priorityTime !== undefined) rule.priorityTime = priorityTime;
  const priorityActionMaximum = positiveInt(step.priorityActionMaximum);
  if (priorityActionMaximum !== undefined) {
    rule.priorityActionMaximum = priorityActionMaximum;
  }
  const actionCdKey = safeInt(step.actionCdKey);
  if (actionCdKey !== undefined) rule.actionCdKey = actionCdKey;
  const actionMaximumKey = safeInt(step.actionMaximumKey);
  if (actionMaximumKey !== undefined) rule.actionMaximumKey = actionMaximumKey;
  const excludeSnapshotUrls = normalizeStringArray(step.excludeSnapshotUrls);
  if (excludeSnapshotUrls) rule.excludeSnapshotUrls = excludeSnapshotUrls;
  if (scope === "app") {
    const versionCode = normalizeIntegerMatcher(step.versionCode);
    if (versionCode) rule.versionCode = versionCode;
    const versionName = normalizeStringMatcher(step.versionName);
    if (versionName) rule.versionName = versionName;
  }
  if (step.resetMatch === "app" || step.resetMatch === "activity" || step.resetMatch === "match") {
    rule.resetMatch = step.resetMatch;
  }

  if (scope === "app") {
    const activityIds = normalizeStringList(step.activityIds);
    if (activityIds) rule.activityIds = activityIds;
    const excludeActivityIds = normalizeStringList(step.excludeActivityIds);
    if (excludeActivityIds) rule.excludeActivityIds = excludeActivityIds;
  } else {
    const globalRule = rule as GlobalRuleDraft;
    if (typeof step.matchAnyApp === "boolean") globalRule.matchAnyApp = step.matchAnyApp;
    if (typeof step.matchLauncher === "boolean") globalRule.matchLauncher = step.matchLauncher;
    if (typeof step.matchSystemApp === "boolean") globalRule.matchSystemApp = step.matchSystemApp;
    // 官方 RawGlobalRuleApp 没有 enable 字段（只有 RawGlobalApp 才有），
    // 规则级 apps 去掉 enable，避免 GKD 静默忽略造成“以为已禁用”的误解。
    const globalApps = normalizeGlobalApps(step.apps)?.map(({ enable: _enable, ...rest }) => rest);
    if (globalApps) globalRule.apps = globalApps;
  }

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
