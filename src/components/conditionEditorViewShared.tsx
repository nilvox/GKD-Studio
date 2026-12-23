/** Split from ConditionEditor.tsx — behavior preserved; public API is re-exported by ./ConditionEditor. */
import type { ParsedGkdSnapshot, NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { SelectorCandidate } from "../types/ruleDraft";
import { createJsRegexToMatches } from "../lib/regexFallback";
import { analyzeTextTemplate } from "../lib/textVariableSelector";
import { selectorFromSnapshotNode, type ConditionEditorCondition, type ConditionEditorDraft, type ConditionEditorSelector } from "../lib/conditionEditor";

export interface ConditionEditorProps {
  snapshot: ParsedGkdSnapshot;
  candidate: SelectorCandidate;
  onPreview?: (candidate: SelectorCandidate | null) => void;
  onApply: (candidate: SelectorCandidate) => void;
  onCancel?: () => void;
}

export const ATTR_LABELS = {
  text: "文字",
  desc: "描述",
  id: "资源 ID",
  vid: "VID",
} as const;

export const OP_LABELS = {
  eq: "等于",
  contains: "包含",
  startsWith: "开头是",
  endsWith: "结尾是",
  matches: "正则 (~=)",
} as const;

export const EXECUTION_LABELS: Record<string, string> = {
  activityIds: "适用页面", fastQuery: "快速查询", action: "动作",
  actionDelay: "动作延迟（毫秒）", matchTime: "匹配窗口（毫秒）",
  actionMaximum: "最多执行次数", actionCd: "动作间隔（毫秒）",
  forcedTime: "强制查询时间（毫秒）", matchRoot: "从根节点查询", resetMatch: "重置条件",
  swipeArg: "滑动轨迹（只读）", position: "自定义坐标（只读）",
};

export function conditionMatchesVariableForm(
  condition: ConditionEditorCondition,
  template: ReturnType<typeof analyzeTextTemplate>,
): boolean {
  switch (condition.op) {
    case "matches":
      return condition.value === template.regex;
    case "startsWith":
      return condition.value === template.prefix;
    case "endsWith":
      return condition.value === template.suffix;
    default:
      return false;
  }
}

export function remapVariableSourcesAfterRemove(
  current: Record<number, string>,
  removedIndex: number,
): Record<number, string> {
  const next: Record<number, string> = {};
  for (const [key, source] of Object.entries(current)) {
    const idx = Number(key);
    if (idx < removedIndex) {
      next[idx] = source;
    } else if (idx > removedIndex) {
      next[idx - 1] = source;
    }
  }
  return next;
}

export function suggestedContext(
  snapshot: ParsedGkdSnapshot,
  target: ConditionEditorSelector,
  kind: string,
): ConditionEditorDraft["relation"] {
  const matching = snapshot.nodes.find((node) => nodeMatches(node, target));
  if (kind === "parentChild" && matching) {
    const parent = snapshot.nodeById.get(matching.pid);
    if (parent) {
      return {
        kind: "parentChild",
        contextRole: "parent",
        context: selectorFromSnapshotNode(parent),
      };
    }
  }
  if (kind === "adjacent" && matching && matching.pid >= 0) {
    const siblings = snapshot.nodes.filter(
      (node) => node.pid === matching.pid && node.id !== matching.id,
    );
    if (siblings.length > 0) {
      return {
        kind: "adjacent",
        contextPosition: "before",
        context: selectorFromSnapshotNode(siblings[0]),
      };
    }
  }
  return { kind: "none" };
}

export function nodeMatches(node: NormalizedSnapshotNode, selector: ConditionEditorSelector): boolean {
  const type = node.attr.name.slice(node.attr.name.lastIndexOf(".") + 1);
  if (selector.typeName && selector.typeName !== type) return false;
  return selector.conditions.every((condition) => {
    const value = node.attr[condition.attr];
    if (typeof value !== "string") return false;
    switch (condition.op) {
      case "eq":
        return value === condition.value;
      case "contains":
        return value.includes(condition.value);
      case "startsWith":
        return value.startsWith(condition.value);
      case "endsWith":
        return value.endsWith(condition.value);
      case "matches":
        try {
          return createJsRegexToMatches(condition.value)(value);
        } catch {
          return false;
        }
    }
  });
}

export function nodeOptionLabel(node: NormalizedSnapshotNode): string {
  const label =
    node.attr.text ||
    node.attr.desc ||
    node.attr.vid ||
    node.attr.id ||
    node.attr.name.slice(node.attr.name.lastIndexOf(".") + 1) ||
    String(node.id);
  return `#${node.id} ${label}`;
}
