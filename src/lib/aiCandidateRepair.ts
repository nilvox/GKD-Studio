/** Split from aiCandidateVerification.ts — behavior preserved; public API is re-exported by ./aiCandidateVerification. */
import type { AiRuleCandidate } from "../types/aiRuleCandidate";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { RuleDraft } from "../types/ruleDraft";
import { canSelectorFastQuery } from "./selectorAdapter";
import { validateAppRuleAgainstSnapshot } from "./selectorMatcher";
import { buildVisualTargetIds, findSafeClickableAncestor } from "./visualTarget";
import { mapSelectorBrackets, rewriteBracketAttrEquals } from "./aiCandidateSelectorTools";
import { uniqueStrings } from "./aiCandidateVerificationEvaluation";
import { isGenericFrameworkId, isNodeInsideWebView } from "./aiCandidateHeuristics";

/**
 * 针对大模型高频出现的机械错误进行确定性纠偏：
 * 1. 把快照中实际只存在 id="pkg:id/xxx" 的节点误写成 vid="xxx"（且快照中全无 vid="xxx"）
 * 2. 把快照中实际只存在 vid="xxx" 的节点误写成 id="xxx"
 * 支持复合括号属性（如 `[clickable=true && vid="skip"]`）。
 */
export function repairAiCandidateSelector(
  selector: string,
  snapshot: ParsedGkdSnapshot,
  pickedNode: NormalizedSnapshotNode | null = null,
): { selector: string; repaired: boolean; note?: string } {
  let hasRepair = false;
  const notes: string[] = [];

  const expectedNode = pickedNode
    ? snapshot.nodeById.get(pickedNode.id) ?? null
    : null;
  const clickableAncestor = expectedNode
    ? findSafeClickableAncestor(snapshot, expectedNode)
    : null;
  const visualTargetIds = expectedNode
    ? buildVisualTargetIds({
        snapshot,
        pickedNode: expectedNode,
        clickableAncestor,
      })
    : null;

  const modified = mapSelectorBrackets(selector, (inner) => {
    let next = rewriteBracketAttrEquals(inner, "vid", (quote, vidValue) => {
      const hasRealVid = snapshot.nodes.some((n) => n.attr.vid === vidValue);
      if (hasRealVid) return null;

      const matchingNode = findBestMatchingIdNode(
        snapshot,
        vidValue,
        visualTargetIds,
      );
      if (matchingNode?.attr.id) {
        hasRepair = true;
        notes.push(
          `将不存在的 vid="${vidValue}" 纠正为真实存在的 id="${matchingNode.attr.id}"`,
        );
        return `id=${quote}${matchingNode.attr.id}${quote}`;
      }
      return null;
    });

    next = rewriteBracketAttrEquals(next, "id", (quote, idValue) => {
      const hasRealId = snapshot.nodes.some((n) => n.attr.id === idValue);
      if (hasRealId) return null;

      const vidMatches = snapshot.nodes.filter((n) => n.attr.vid === idValue);
      const matchingNode =
        (visualTargetIds
          ? vidMatches.find((n) => visualTargetIds.has(n.id))
          : undefined) ?? vidMatches[0];
      if (matchingNode?.attr.vid) {
        hasRepair = true;
        notes.push(
          `将不存在的 id="${idValue}" 纠正为真实存在的 vid="${matchingNode.attr.vid}"`,
        );
        return `vid=${quote}${matchingNode.attr.vid}${quote}`;
      }
      return null;
    });

    return next;
  });

  return {
    selector: modified,
    repaired: hasRepair,
    note: notes.length > 0 ? uniqueStrings(notes).join("；") : undefined,
  };
}

/**
 * 对一个 AI 候选的所有选择器与执行参数进行确定性自动纠偏：
 * - vid/id 混淆纠偏（支持复合括号）
 * - fastQuery: true 真实兼容性检查与自动关闭（含官方 fastQueryList 与 WebView 祖先链检查）
 * - 跨分支多段 matches / WebView 自动补充 matchRoot: true
 */
export function repairAiCandidate(
  candidate: AiRuleCandidate,
  snapshot: ParsedGkdSnapshot,
  pickedNode: NormalizedSnapshotNode | null = null,
): { candidate: AiRuleCandidate; repaired: boolean; changes: string[] } {
  let anyRepaired = false;
  const allChanges: string[] = [];

  const nextGroups = candidate.app.groups.map((group) => {
    const nextRules = group.rules.map((rule) => {
      let ruleRepaired = false;
      const repairList = (list: string[] | undefined): string[] | undefined => {
        if (!list) return undefined;
        return list.map((selector) => {
          const res = repairAiCandidateSelector(selector, snapshot, pickedNode);
          if (res.repaired) {
            ruleRepaired = true;
            anyRepaired = true;
            if (res.note) allChanges.push(res.note);
            return res.selector;
          }
          return selector;
        });
      };

      const nextMatches = repairList(rule.matches);
      const nextAnyMatches = repairList(rule.anyMatches);
      const nextExcludeMatches = repairList(rule.excludeMatches);
      const nextExcludeAllMatches = repairList(rule.excludeAllMatches);

      const effectiveMatches = nextMatches ?? [];
      const effectiveAnyMatches = nextAnyMatches ?? [];
      const primarySelectors = [...effectiveMatches, ...effectiveAnyMatches];
      const allFastQuerySelectors = [
        ...primarySelectors,
        ...(nextExcludeMatches ?? []),
        ...(nextExcludeAllMatches ?? []),
      ];

      // 评估该 rule 在当前快照上的真实命中节点与前置锚点（判断是否位于 WebView 下）
      let matchedNodes: NormalizedSnapshotNode[] = [];
      if (primarySelectors.length > 0) {
        const ruleValidation = validateAppRuleAgainstSnapshot(snapshot, {
          id: snapshot.appId,
          name: "repair-check",
          groups: [
            {
              key: 0,
              name: "check",
              rules: [
                {
                  key: rule.key ?? 0,
                  matches: effectiveMatches,
                  ...(effectiveAnyMatches.length > 0
                    ? { anyMatches: effectiveAnyMatches }
                    : {}),
                  ...(nextExcludeMatches
                    ? { excludeMatches: nextExcludeMatches }
                    : {}),
                  ...(nextExcludeAllMatches
                    ? { excludeAllMatches: nextExcludeAllMatches }
                    : {}),
                },
              ],
            },
          ],
        })[0];
        matchedNodes = [
          ...(ruleValidation?.clickNodes ?? []),
          ...(ruleValidation?.supportNodes ?? []),
        ];
      }

      const inWebView = matchedNodes.some((node) => isNodeInsideWebView(snapshot, node));
      let nextFastQuery = rule.fastQuery;
      let nextMatchRoot = rule.matchRoot;

      // P0-1: fastQuery: true 真实兼容性自动纠偏（含 excludeMatches/excludeAllMatches 与前置锚点 WebView）
      const effectiveFastQuery = rule.fastQuery ?? group.fastQuery;
      if (effectiveFastQuery === true && allFastQuerySelectors.length > 0) {
        const hasIncompatibleSelector = allFastQuerySelectors.some(
          (sel) => !canSelectorFastQuery(sel),
        );
        if (hasIncompatibleSelector || inWebView) {
          nextFastQuery = false;
          ruleRepaired = true;
          anyRepaired = true;
          if (inWebView && hasIncompatibleSelector) {
            allChanges.push(
              "选择器不满足 fastQuery 条件且命中节点位于 WebView 内，已将 fastQuery 纠正为 false",
            );
          } else if (inWebView) {
            allChanges.push(
              "命中节点位于 WebView 祖先链下，已将 fastQuery 纠正为 false",
            );
          } else {
            allChanges.push(
              "选择器不满足官方 fastQuery 条件（缺少右端精确 id/vid/text），已将 fastQuery 纠正为 false",
            );
          }
        }
      }

      // P1-8: 跨分支多段 matches / WebView 自动补充 matchRoot: true
      if (
        (effectiveMatches.length >= 2 || inWebView) &&
        rule.matchRoot === undefined &&
        group.matchRoot === undefined
      ) {
        nextMatchRoot = true;
        ruleRepaired = true;
        anyRepaired = true;
        if (inWebView && effectiveMatches.length >= 2) {
          allChanges.push(
            "多段 matches 且命中节点位于 WebView 内，已自动补充 matchRoot: true",
          );
        } else if (inWebView) {
          allChanges.push("命中节点位于 WebView 祖先链下，已自动补充 matchRoot: true");
        } else {
          allChanges.push("多段 matches 跨分支匹配，已自动补充 matchRoot: true");
        }
      }

      if (!ruleRepaired) return rule;

      const updatedRule: Record<string, unknown> = {
        ...rule,
        ...(nextAnyMatches ? { anyMatches: nextAnyMatches } : {}),
        ...(nextExcludeMatches ? { excludeMatches: nextExcludeMatches } : {}),
        ...(nextExcludeAllMatches
          ? { excludeAllMatches: nextExcludeAllMatches }
          : {}),
        ...(nextFastQuery !== undefined ? { fastQuery: nextFastQuery } : {}),
        ...(nextMatchRoot !== undefined ? { matchRoot: nextMatchRoot } : {}),
      };
      if (nextMatches && nextMatches.length > 0) {
        updatedRule.matches = nextMatches;
      } else if (rule.matches === undefined && effectiveAnyMatches.length > 0) {
        delete updatedRule.matches;
      } else if (nextMatches) {
        updatedRule.matches = nextMatches;
      }
      return updatedRule as unknown as RuleDraft;
    });

    if (
      group.fastQuery === true &&
      nextRules.length > 0 &&
      nextRules.every((r) => r.fastQuery === false)
    ) {
      anyRepaired = true;
      return { ...group, fastQuery: false, rules: nextRules };
    }
    return { ...group, rules: nextRules };
  });

  const uniqueChanges = uniqueStrings(allChanges);
  if (!anyRepaired) {
    return { candidate, repaired: false, changes: [] };
  }

  const repairedSummary = candidate.summary
    ? `${candidate.summary} (已自动纠偏: ${uniqueChanges.join("，")})`
    : `(已自动纠偏: ${uniqueChanges.join("，")})`;

  return {
    candidate: {
      ...candidate,
      summary: repairedSummary,
      app: {
        ...candidate.app,
        groups: nextGroups,
      },
    },
    repaired: true,
    changes: uniqueChanges,
  };
}

export function findBestMatchingIdNode(
  snapshot: ParsedGkdSnapshot,
  vidValue: string,
  visualTargetIds: Set<number> | null,
): NormalizedSnapshotNode | null {
  const candidates = snapshot.nodes.filter(
    (n) =>
      n.attr.id &&
      (n.attr.id === `${snapshot.appId}:id/${vidValue}` ||
        n.attr.id.endsWith(`:id/${vidValue}`) ||
        n.attr.id.endsWith(`/${vidValue}`)),
  );
  if (candidates.length === 0) return null;

  // 优先级 1：pickedNode 视觉摞内节点
  if (visualTargetIds) {
    const inVisualStack = candidates.find((n) => visualTargetIds.has(n.id));
    if (inVisualStack) return inVisualStack;
  }
  // 优先级 2：当前应用包名 ${appId}:id/${vidValue}
  const exactAppId = candidates.find(
    (n) => n.attr.id === `${snapshot.appId}:id/${vidValue}`,
  );
  if (exactAppId) return exactAppId;
  // 优先级 3：其他非系统框架 id
  const nonSystem = candidates.find(
    (n) => n.attr.id && !isGenericFrameworkId(n.attr.id),
  );
  if (nonSystem) return nonSystem;
  // 优先级 4：兜底
  return candidates[0] ?? null;
}
