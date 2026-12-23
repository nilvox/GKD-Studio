/** Split from CopyRulePanel.tsx — behavior preserved; public API is re-exported by ./CopyRulePanel. */
import type { ReactNode } from "react";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { AppRuleDraft } from "../types/ruleDraft";
import type { GkdIntegerMatcher, GkdStringMatcher } from "../types/ruleDraft";
import type { ComposeContextMode, ComposeStep, ComposeSwipeDirection } from "../types/ruleComposer";
import { GKD_RULE_FIELDS } from "../data/composeCapabilities";
import { readMirroredPref, writeMirroredPref } from "../lib/nativePrefs";
import type { ComposeRuleScope } from "../types/ruleComposer";

export interface CopyRulePanelProps {
  snapshot: ParsedGkdSnapshot;
  initialSteps: ComposeStep[];
  groupName: string;
  /** 例如「来自候选：稳定资源语义」，显示在顶部。 */
  baseNote?: string;
  onClose: () => void;
  onCopy: (json5: string) => Promise<boolean>;
  /** 可选：把当前草稿推入测试。 */
  onStartTest?: (draft: AppRuleDraft) => void;
}

export const NODE_LIST_LIMIT = 120;

export const GUARD_OPTION_LIMIT = 120;

export const SWIPE_DIRECTIONS: Array<{ value: ComposeSwipeDirection; label: string }> = [
  { value: "up", label: "上滑" },
  { value: "down", label: "下滑" },
  { value: "left", label: "左滑" },
  { value: "right", label: "右滑" },
];

export const CONTEXT_MODE_OPTIONS: Array<{
  value: ComposeContextMode;
  label: string;
  hint: string;
}> = [
  { value: "target", label: "仅目标", hint: "只生成目标节点自己的选择器。" },
  {
    value: "relation",
    label: "与一个节点构成关系",
    hint: "按树上的实际关系，用 + - > < << 把上下文节点和目标连成一条选择器。",
  },
  {
    value: "chain",
    label: "两个选择器链",
    hint: "上下文选择器在前、目标选择器在后，两条都命中才触发。",
  },
];

export const SCENARIOS: Array<{
  key: string;
  label: string;
  matchTime: number | null;
  actionMaximum: number | null;
  resetMatch: "app" | "activity" | "match" | "";
}> = [
  { key: "splash", label: "开屏 30 秒（只执行 1 次）", matchTime: 30000, actionMaximum: 1, resetMatch: "activity" },
  { key: "enter", label: "入页 10 秒（只执行 1 次）", matchTime: 10000, actionMaximum: 1, resetMatch: "activity" },
  { key: "persistent", label: "持续生效（不设窗口）", matchTime: null, actionMaximum: null, resetMatch: "" },
];

export const VALIDATION_LABELS: Record<string, string> = {
  satisfied: "满足",
  unsatisfied: "不满足",
  invalid: "非法",
  partial: "部分可验证",
};

export const EXEC_FIELD_GROUPS = new Set(["timing", "frequency", "page", "matching"]);

export const EXEC_FIELD_KEYS = new Set([
  "actionDelay",
  "matchTime",
  "actionCd",
  "actionMaximum",
  "resetMatch",
  "activityIds",
  "fastQuery",
  "matchRoot",
]);

export const EXEC_FIELD_BY_KEY = new Map(
  GKD_RULE_FIELDS.filter(
    (field) =>
      EXEC_FIELD_KEYS.has(field.key) &&
      (field.scope === "ruleGroup" || field.scope === "app") &&
      EXEC_FIELD_GROUPS.has(field.group),
  ).map((field) => [field.key, field] as const),
);

export const COMPOSE_SNAPSHOT_URLS_KEY = "gkd-studio-compose-snapshot-urls";

export const COMPOSE_EXAMPLE_URLS_KEY = "gkd-studio-compose-example-urls";

export function readComposeText(key: string): string {
  try {
    return readMirroredPref(key) ?? "";
  } catch {
    return "";
  }
}

export function writeComposeText(key: string, value: string): void {
  try {
    writeMirroredPref(key, value);
  } catch {
    // 本地存储不可用时只影响记忆，不影响本次生成。
  }
}

export function nodeLabelText(node: NormalizedSnapshotNode): string {
  return (
    node.attr.text ||
    node.attr.desc ||
    node.attr.vid ||
    node.attr.id ||
    node.attr.name.split(".").slice(-1)[0] ||
    "#" + node.id
  );
}

export function nodeSearchText(node: NormalizedSnapshotNode): string {
  return [node.attr.text, node.attr.desc, node.attr.vid, node.attr.id, node.attr.name]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function fieldLabel(key: string): string {
  return EXEC_FIELD_BY_KEY.get(key)?.label ?? key;
}

export function fieldDescription(key: string): string {
  return EXEC_FIELD_BY_KEY.get(key)?.description ?? "";
}

export type AdvancedControlValues = {
  matchDelay?: number | null;
  forcedTime?: number | null;
  order?: number | null;
  priorityTime?: number | null;
  priorityActionMaximum?: number | null;
  actionCdKey?: number | null;
  actionMaximumKey?: number | null;
  versionCode?: GkdIntegerMatcher | null;
  versionName?: GkdStringMatcher | null;
  excludeSnapshotUrls?: string[];
  scopeKeys?: number[];
  ignoreGlobalGroupMatch?: boolean;
};

export interface NodeSearchEntry {
  node: NormalizedSnapshotNode;
  search: string;
  idText: string;
}

export function buildNodeSearchEntries(snapshot: ParsedGkdSnapshot): NodeSearchEntry[] {
  return snapshot.nodes.map((node) => ({
    node,
    search: nodeSearchText(node),
    idText: "#" + node.id,
  }));
}

export function filterNodeEntries(
  entries: NodeSearchEntry[],
  query: string,
  selectedIds: number[],
): { total: number; nodes: NormalizedSnapshotNode[] } {
  const keyword = query.trim().toLowerCase();
  const selected = new Set(selectedIds);
  const matched = entries.filter((entry) => {
    if (selected.has(entry.node.id)) return false;
    return !keyword || entry.search.includes(keyword) || entry.idText.includes(keyword);
  });
  return {
    total: matched.length,
    nodes: matched.slice(0, GUARD_OPTION_LIMIT).map((entry) => entry.node),
  };
}

export interface NodeConstraintFieldProps {
  title: string;
  snapshot: ParsedGkdSnapshot;
  entries: NodeSearchEntry[];
  selectedIds: number[];
  query: string;
  onQueryChange: (value: string) => void;
  searchLabel: string;
  addLabel: string;
  removeLabelPrefix: string;
  hint: ReactNode;
  leadingControl?: ReactNode;
  onAdd: (id: number) => void;
  onRemove: (id: number) => void;
}

export interface StepEditorProps {
  step: ComposeStep;
  index: number;
  snapshot: ParsedGkdSnapshot;
  issues: string[];
  onChange: (patch: Partial<ComposeStep>) => void;
  scope: ComposeRuleScope;
  onScopeValidityChange?: (valid: boolean) => void;
}
