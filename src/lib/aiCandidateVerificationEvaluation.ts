/** Split from aiCandidateVerification.ts — behavior preserved; public API is re-exported by ./aiCandidateVerification. */
import type { AiRuleCandidate } from "../types/aiRuleCandidate";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { AppRuleDraft, GkdPosition, GkdSwipeArg, RuleDraft } from "../types/ruleDraft";
import { validateAppRuleAgainstSnapshot } from "./selectorMatcher";
import { buildVisualTargetIds, findSafeClickableAncestor } from "./visualTarget";
import { evaluateSwipeGuardrails } from "./swipeGuardrails";
import { AiCandidateVerification, AiRuleVerification, AiVerificationFailureCode, AiVerifiedNode } from "./aiCandidateVerificationTypes";

/** 规则有效动作：规则级优先，缺省时继承规则组级。 */
export function getEffectiveAction(
  group: AppRuleDraft["groups"][number],
  rule: RuleDraft,
): string | undefined {
  return rule.action !== undefined ? rule.action : group.action;
}

/** 规则有效 swipeArg：规则级优先，缺省时继承规则组级。 */
export function getEffectiveSwipeArg(
  group: AppRuleDraft["groups"][number],
  rule: RuleDraft,
): GkdSwipeArg | undefined {
  return rule.swipeArg !== undefined ? rule.swipeArg : group.swipeArg;
}

/** 规则有效 position：规则级优先，缺省时继承规则组级。 */
export function getEffectivePosition(
  group: AppRuleDraft["groups"][number],
  rule: RuleDraft,
): GkdPosition | undefined {
  return rule.position !== undefined ? rule.position : group.position;
}

/** 是否为滑动规则（显式 action: swipe 或携带 swipeArg）。 */
export function isEffectiveSwipeRule(
  group: AppRuleDraft["groups"][number],
  rule: RuleDraft,
): boolean {
  return (
    getEffectiveAction(group, rule) === "swipe" ||
    getEffectiveSwipeArg(group, rule) !== undefined
  );
}

/** 候选是否包含滑动规则（用于条件生成滑动修复提示）。 */
export function candidateHasSwipeRule(candidate: AiRuleCandidate): boolean {
  return candidate.app.groups.some((group) =>
    group.rules.some((rule) => isEffectiveSwipeRule(group, rule)),
  );
}

/**
 * 本地验证 AI 候选。命中判断只使用 selector 本身，不带 activity/version 范围；
 * 范围问题单独报告，避免 activity 不一致时把可命中的 selector 误判成 0 命中。
 */
export function verifyAiCandidates(
  snapshot: ParsedGkdSnapshot,
  candidates: AiRuleCandidate[],
  pickedNode: NormalizedSnapshotNode | null,
): AiCandidateVerification[] {
  const expectedNode = pickedNode
    ? snapshot.nodeById.get(pickedNode.id) ?? null
    : null;
  return candidates.map((candidate) =>
    verifyCandidate(snapshot, candidate, expectedNode),
  );
}

export function verifyCandidate(
  snapshot: ParsedGkdSnapshot,
  candidate: AiRuleCandidate,
  pickedNode: NormalizedSnapshotNode | null,
): AiCandidateVerification {
  const candidateCodes = new Set<AiVerificationFailureCode>();
  const candidateDiagnostics: string[] = [];
  const rules: AiRuleVerification[] = [];

  if (candidate.app.id !== snapshot.appId) {
    candidateCodes.add("app_mismatch");
    candidateDiagnostics.push(
      `规则 appId 是 ${candidate.app.id}，当前快照是 ${snapshot.appId}。`,
    );
  }
  if (!pickedNode) {
    candidateCodes.add("picked_node_missing");
    candidateDiagnostics.push("没有可对照的用户选点，只能报告命中数量，不能判断是否点对。");
  }
  // 视觉摞：文字、图标、背景容器（含小尺寸安全可点击祖先，如 skip_ll）点中任何一个都算点对。
  const clickableAncestor = pickedNode
    ? findSafeClickableAncestor(snapshot, pickedNode)
    : null;
  const targetIds = pickedNode
    ? buildVisualTargetIds({ snapshot, pickedNode, clickableAncestor })
    : null;

  for (const [groupIndex, group] of candidate.app.groups.entries()) {
    for (const [ruleIndex, rule] of group.rules.entries()) {
      const result = verifyRule({
        snapshot,
        group,
        rule,
        groupIndex,
        ruleIndex,
        pickedNode,
        targetIds,
        appIdMismatch: candidate.app.id !== snapshot.appId,
      });
      rules.push(result);
      for (const code of result.failureCodes) candidateCodes.add(code);
      for (const diagnostic of result.diagnostics) {
        if (!candidateDiagnostics.includes(diagnostic)) {
          candidateDiagnostics.push(diagnostic);
        }
      }
    }
  }

  if (rules.length === 0) {
    candidateCodes.add("missing_matches");
    candidateDiagnostics.push("候选没有任何可验证的规则。");
  }

  const matchedNodeIds = uniqueSorted(
    rules.flatMap((rule) => rule.hitNodeIds),
  );
  const hitPickedNode =
    targetIds !== null && matchedNodeIds.some((id) => targetIds.has(id));
  const extraNodeIds = targetIds === null
    ? matchedNodeIds
    : matchedNodeIds.filter((id) => !targetIds.has(id));

  const dangerousFailedRules = rules.filter(
    (rule) =>
      rule.failureCodes.includes("invalid_selector") ||
      rule.failureCodes.includes("wrong_target") ||
      (rule.failureCodes.includes("multi_hit") && rule.extraNodeIds.length > 0),
  );
  if (dangerousFailedRules.length > 0) {
    for (const badRule of dangerousFailedRules) {
      const badCodes = badRule.failureCodes.filter(
        (code) =>
          code === "invalid_selector" ||
          code === "wrong_target" ||
          code === "multi_hit",
      );
      candidateDiagnostics.push(
        `第 ${badRule.groupIndex + 1} 组第 ${badRule.ruleIndex + 1} 条规则存在高危失败（${badCodes.join("/")}），整候选判为不通过。`,
      );
    }
  }

  const allDisabled =
    rules.length > 0 &&
    rules.every(
      (rule) =>
        rule.status === "fail" &&
        rule.diagnostics.some((d) => d.includes("enable=false")),
    );

  let status: AiCandidateVerification["status"];
  if (
    candidate.app.id !== snapshot.appId ||
    rules.length === 0 ||
    dangerousFailedRules.length > 0 ||
    allDisabled
  ) {
    status = "fail";
  } else if (pickedNode === null) {
    status = "unknown";
  } else if (rules.some((rule) => rule.status === "pass")) {
    status = "pass";
  } else if (rules.some((rule) => rule.status === "unknown")) {
    status = "unknown";
  } else {
    status = "fail";
  }

  return {
    candidateId: candidate.id,
    title: candidate.title,
    status,
    allRulesPass: rules.length > 0 && rules.every((rule) => rule.status === "pass"),
    rules,
    matchedNodeIds,
    extraNodeIds,
    hitPickedNode,
    failureCodes: [...candidateCodes],
    diagnostics: uniqueStrings(candidateDiagnostics),
  };
}

export function verifyRule({
  snapshot,
  group,
  rule,
  groupIndex,
  ruleIndex,
  pickedNode,
  targetIds,
  appIdMismatch,
}: {
  snapshot: ParsedGkdSnapshot;
  group: AppRuleDraft["groups"][number];
  rule: RuleDraft;
  groupIndex: number;
  ruleIndex: number;
  pickedNode: NormalizedSnapshotNode | null;
  targetIds: Set<number> | null;
  appIdMismatch: boolean;
}): AiRuleVerification {
  const failureCodes = new Set<AiVerificationFailureCode>();
  const diagnostics: string[] = [];
  const matches = [...(rule.matches ?? [])];
  const anyMatches = [...(rule.anyMatches ?? [])];

  if (appIdMismatch) {
    failureCodes.add("app_mismatch");
  }

  if (group.enable === false || rule.enable === false) {
    failureCodes.add("unsatisfied_condition");
    diagnostics.push("规则或规则组 enable=false，已明确禁用。");
    return ruleResult({
      groupIndex,
      ruleIndex,
      matches,
      anyMatches,
      status: "fail",
      hitNodes: [],
      pickedNode,
      targetIds,
      failureCodes,
      diagnostics,
    });
  }

  const scope = describeActivityScope(snapshot, group, rule);
  if (scope.mismatch) {
    failureCodes.add("activity_mismatch");
    diagnostics.push(scope.message);
  }
  if (hasVersionScope(group, rule)) {
    failureCodes.add("partial_scope");
    diagnostics.push("规则包含版本范围条件，本地快照无法完整验证。");
  }

  if (matches.length === 0 && anyMatches.length === 0) {
    failureCodes.add("missing_matches");
    diagnostics.push("规则缺少 matches 和 anyMatches。");
    return ruleResult({
      groupIndex,
      ruleIndex,
      matches,
      anyMatches,
      status: "fail",
      hitNodes: [],
      pickedNode,
      targetIds,
      failureCodes,
      diagnostics,
    });
  }

  // 只保留选择器条件与 enable：activity/version 范围单独报告，不参与命中计算，
  // 否则 activity 不一致时会把本来能命中的 selector 误判成 0 命中。
  const validation = validateAppRuleAgainstSnapshot(snapshot, {
    id: snapshot.appId,
    name: "AI 候选验证",
    groups: [
      {
        key: 0,
        name: "verify",
        ...(group.enable !== undefined ? { enable: group.enable } : {}),
        rules: [
          {
            key: rule.key ?? 0,
            matches,
            ...(rule.enable !== undefined ? { enable: rule.enable } : {}),
            ...(anyMatches.length > 0 ? { anyMatches } : {}),
            ...(rule.excludeMatches
              ? { excludeMatches: rule.excludeMatches }
              : {}),
            ...(rule.excludeAllMatches
              ? { excludeAllMatches: rule.excludeAllMatches }
              : {}),
          },
        ],
      },
    ],
  })[0];
  const hitNodes = validation.clickNodes;
  const outsideTarget = targetIds === null
    ? hitNodes
    : hitNodes.filter((node) => !targetIds.has(node.id));

  if (validation.status === "invalid" || (validation.unparsedMatches?.length ?? 0) > 0) {
    failureCodes.add("invalid_selector");
    diagnostics.push(
      validation.diagnostics?.join("；") ||
        `无法解析 selector：${validation.unparsedMatches?.join("；") || "未知错误"}`,
    );
  } else if (validation.status === "partial") {
    failureCodes.add("partial_scope");
    diagnostics.push(
      validation.diagnostics?.join("；") || "规则包含本地无法确认的条件。",
    );
  } else if (validation.status === "unsatisfied") {
    const reason = validation.failureReason;
    if (reason === "disabled") {
      failureCodes.add("unsatisfied_condition");
      diagnostics.push(
        validation.diagnostics?.join("；") || "规则或规则组 enable=false，已明确禁用。",
      );
    } else if (
      reason === "excluded" ||
      reason === "any_matches_miss" ||
      (validation.excludedMatches?.length ?? 0) > 0
    ) {
      failureCodes.add("unsatisfied_condition");
      diagnostics.push(
        validation.diagnostics?.join("；") ||
          "规则条件不满足：被 excludeMatches 否决，或 anyMatches 全部分支未命中。",
      );
    } else if (reason === "context_miss" || reason === "target_miss") {
      failureCodes.add("zero_hit");
      diagnostics.push(
        validation.diagnostics?.join("；") ||
          "selector 在当前快照上没有命中任何节点。",
      );
    }
  }

  if (hitNodes.length === 0) {
    if (
      !failureCodes.has("invalid_selector") &&
      !failureCodes.has("partial_scope") &&
      !failureCodes.has("unsatisfied_condition") &&
      !failureCodes.has("zero_hit")
    ) {
      failureCodes.add("zero_hit");
      diagnostics.push("selector 在当前快照上没有命中任何节点。");
    }
  } else if (hitNodes.length > 1) {
    if (outsideTarget.length > 0) {
      failureCodes.add("multi_hit");
      diagnostics.push(
        `selector 命中 ${hitNodes.length} 个节点：${formatNodeList(hitNodes)}；需要收窄到唯一目标。`,
      );
    } else {
      diagnostics.push(
        `selector 命中 ${hitNodes.length} 个节点，但都属于用户所选控件的视觉摞，按同一目标处理。`,
      );
    }
  }

  if (pickedNode && outsideTarget.length > 0) {
    failureCodes.add("wrong_target");
    diagnostics.push(
      `selector 命中了 ${formatNodeList(outsideTarget)}，但用户选的是 ${formatNode(pickedNode)}。`,
    );
  }

  // 滑动规则专属静态验靶：缺 swipeArg / 混带 position / 轨迹求值失败或越界 → 硬失败；
  // 软风险（写死像素、落边缘手势区、距离过短、极端时长、缺 visibleToUser、冷却过短等）只进诊断，不强制重跑。
  if (isEffectiveSwipeRule(group, rule)) {
    const effectiveAction = getEffectiveAction(group, rule);
    const effectiveSwipeArg = getEffectiveSwipeArg(group, rule);
    const effectivePosition = getEffectivePosition(group, rule);
    if (
      effectiveAction === "swipe" &&
      (effectiveSwipeArg === undefined || effectiveSwipeArg === null)
    ) {
      failureCodes.add("swipe_invalid");
      diagnostics.push(
        "滑动规则 action: swipe 缺少 swipeArg，必须在规则级提供 start/end/duration。",
      );
    }
    if (effectivePosition !== undefined && effectivePosition !== null) {
      failureCodes.add("swipe_invalid");
      diagnostics.push("滑动规则不能同时携带 position 坐标，请移除 position。");
    }
    if (effectiveSwipeArg) {
      const report = evaluateSwipeGuardrails({
        swipeArg: effectiveSwipeArg,
        snapshot,
        triggerNode: pickedNode,
        rule,
        group,
      });
      for (const hardError of report.hardErrors) {
        failureCodes.add("swipe_invalid");
        diagnostics.push(`滑动轨迹静态校验失败：${hardError}`);
      }
      for (const warning of report.softWarnings) {
        diagnostics.push(`滑动风险：${warning.label}（${warning.reason}）`);
      }
    }
  }

  const status: AiRuleVerification["status"] =
    failureCodes.has("invalid_selector") || failureCodes.has("swipe_invalid")
      ? "fail"
      : pickedNode === null
        ? "unknown"
        : failureCodes.size === 0
          ? "pass"
          : failureCodes.has("partial_scope")
            ? "unknown"
            : "fail";

  return ruleResult({
    groupIndex,
    ruleIndex,
    matches,
    anyMatches,
    status,
    hitNodes,
    pickedNode,
    targetIds,
    failureCodes,
    diagnostics,
  });
}

export function ruleResult({
  groupIndex,
  ruleIndex,
  matches,
  anyMatches,
  status,
  hitNodes,
  pickedNode,
  targetIds,
  failureCodes,
  diagnostics,
}: {
  groupIndex: number;
  ruleIndex: number;
  matches: string[];
  anyMatches?: string[];
  status: AiRuleVerification["status"];
  hitNodes: NormalizedSnapshotNode[];
  pickedNode: NormalizedSnapshotNode | null;
  targetIds: Set<number> | null;
  failureCodes: Set<AiVerificationFailureCode>;
  diagnostics: string[];
}): AiRuleVerification {
  const hitNodeIds = uniqueSorted(hitNodes.map((node) => node.id));
  const acceptableIds =
    targetIds ?? (pickedNode ? new Set([pickedNode.id]) : null);
  return {
    groupIndex,
    ruleIndex,
    matches,
    ...(anyMatches && anyMatches.length > 0 ? { anyMatches } : {}),
    status,
    hitCount: hitNodes.length,
    hitNodes: hitNodes.map(toVerifiedNode),
    hitNodeIds,
    extraNodeIds: acceptableIds === null
      ? hitNodeIds
      : hitNodeIds.filter((id) => !acceptableIds.has(id)),
    hitPickedNode:
      acceptableIds !== null && hitNodeIds.some((id) => acceptableIds.has(id)),
    failureCodes: [...failureCodes],
    diagnostics: uniqueStrings(diagnostics),
  };
}

export function describeActivityScope(
  snapshot: ParsedGkdSnapshot,
  group: AppRuleDraft["groups"][number],
  rule: RuleDraft,
): { mismatch: boolean; message: string } {
  const excludeActivityIds =
    rule.excludeActivityIds === undefined
      ? group.excludeActivityIds
      : rule.excludeActivityIds;
  if (
    excludeActivityIds !== undefined &&
    !(Array.isArray(excludeActivityIds) && excludeActivityIds.length === 0) &&
    activityMatches(snapshot, excludeActivityIds)
  ) {
    return {
      mismatch: true,
      message: `规则排除当前 Activity：${formatScopeValue(excludeActivityIds)}，快照是 ${snapshot.activityId ?? "未知"}。`,
    };
  }

  const activityIds =
    rule.activityIds === undefined ? group.activityIds : rule.activityIds;
  if (
    activityIds !== undefined &&
    !(Array.isArray(activityIds) && activityIds.length === 0) &&
    !activityMatches(snapshot, activityIds)
  ) {
    return {
      mismatch: true,
      message: `规则限定 Activity：${formatScopeValue(activityIds)}，快照是 ${snapshot.activityId ?? "未知"}。`,
    };
  }

  return { mismatch: false, message: "" };
}

export function activityMatches(
  snapshot: ParsedGkdSnapshot,
  value: string | string[],
): boolean {
  if (!snapshot.activityId) return false;
  const activityId = snapshot.activityId;
  const rawIds = Array.isArray(value) ? value : [value];
  if (rawIds.length === 0) return false;
  return rawIds.some((rawId) => {
    const trimmed = rawId.trim();
    if (!trimmed) return false;
    const normalizedId = trimmed.startsWith(".")
      ? `${snapshot.appId}${trimmed}`
      : trimmed;
    // 与 GKD 官方 activityIds 语义一致：'.' 开头补 appId，其余按前缀 startWith 匹配。
    return activityId.startsWith(normalizedId);
  });
}

export function hasVersionScope(
  group: AppRuleDraft["groups"][number],
  rule: RuleDraft,
): boolean {
  const fields = [
    "versionCode",
    "versionName",
    "versionCodes",
    "versionNames",
    "excludeVersionCodes",
    "excludeVersionNames",
  ] as const;
  return [group, rule].some((scope) =>
    fields.some((key) => (scope as unknown as Record<string, unknown>)[key] !== undefined),
  );
}

export function formatScopeValue(value: string | string[]): string {
  return Array.isArray(value) ? value.join(" | ") : value;
}

export function formatNodeList(nodes: NormalizedSnapshotNode[]): string {
  const visible = nodes.slice(0, 5).map(formatNode);
  return nodes.length > visible.length
    ? `${visible.join("、")} 等 ${nodes.length} 个`
    : visible.join("、");
}

export function formatNode(node: NormalizedSnapshotNode): string {
  const label = node.attr.text || node.attr.desc || node.attr.vid || node.attr.id;
  const className = node.attr.name.slice(node.attr.name.lastIndexOf(".") + 1) || node.attr.name;
  return `#${node.id} ${className}${label ? ` ${JSON.stringify(label)}` : ""}`;
}

export function toVerifiedNode(node: NormalizedSnapshotNode): AiVerifiedNode {
  return {
    id: node.id,
    className: node.attr.name,
    text: node.attr.text,
    desc: node.attr.desc,
    bounds: {
      left: node.attr.left,
      top: node.attr.top,
      right: node.attr.right,
      bottom: node.attr.bottom,
    },
  };
}

export function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function uniqueSorted(values: number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b);
}

export function resolveEffectiveDelay(
  group: AppRuleDraft["groups"][number],
  rule: RuleDraft,
): number {
  const raw =
    rule.actionDelay ??
    (rule as { delay?: number }).delay ??
    (group as { actionDelay?: number }).actionDelay ??
    (group as { delay?: number }).delay;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
}
