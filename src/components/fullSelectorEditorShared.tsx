/** Split from FullSelectorEditor.tsx — behavior preserved; public API is re-exported by ./FullSelectorEditor. */
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { SelectorCandidate } from "../types/ruleDraft";
import { type GkdRelationOperator } from "../lib/selectorAst";

export interface FullSelectorEditorProps {
  snapshot: ParsedGkdSnapshot;
  candidate: SelectorCandidate;
  onPreview?: (candidate: SelectorCandidate | null) => void;
  onApply: (candidate: SelectorCandidate) => void;
}

export const VALUE_SHORTCUTS = [
  "text", "desc", "id", "vid", "clickable", "visibleToUser",
  "width", "height", "left", "top", "right", "bottom", "parent",
  "getChild(0)", "getChild(1)", "getPrev(1)", "getPrev(2)",
  "getPrev(1).text", "getChild(0).text",
];

export const RELATION_OPTIONS: Array<{ value: GkdRelationOperator; label: string }> = [
  { value: "+", label: "+ 前置兄弟" },
  { value: "-", label: "- 后置兄弟" },
  { value: ">", label: "> 祖先" },
  { value: "<", label: "< 直接子节点" },
  { value: "<<", label: "<< 子孙" },
  { value: "->", label: "-> 之前已查询节点" },
];

export const RANGE_PRESETS = [
  { value: "", label: "相邻 / 无偏移" },
  { value: "1", label: "距离 1" },
  { value: "2", label: "距离 2" },
  { value: "n", label: "任意 n" },
  { value: "2n-1", label: "奇数 2n-1" },
  { value: "(1,3,5)", label: "元组 (1,3,5)" },
];
