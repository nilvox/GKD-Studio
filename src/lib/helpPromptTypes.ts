/** Split from helpPrompt.ts — behavior preserved; public API is re-exported by ./helpPrompt. */
import type { NodePickResult, NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { PromptScenarioInfo, RuleSettings } from "../types/ruleDraft";
import { type FewShotHit } from "./fewShotRetrieval";

export type PromptAudience = "external" | "builtin";

export interface ClickableTargetAnalysis {
  visualStackNodes: NormalizedSnapshotNode[];
  safeClickableTarget: NormalizedSnapshotNode | null;
  unsafeClickableCandidate: {
    node: NormalizedSnapshotNode;
    reason: string;
  } | null;
}

export interface ClickTargetHint {
  expression: string;
  usesDesc: boolean;
}

export interface PromptInput {
  snapshot: ParsedGkdSnapshot | null;
  pickResult: NodePickResult | null;
  ruleSettings: RuleSettings;
  /** external（默认）：复制给外部 AI；builtin：内置 AI，省略与 system prompt 重复的契约与外部反馈格式。 */
  audience?: PromptAudience;
  /** false 时省略内嵌节点树（复制给外部 AI 时用，节点树由导出文件携带），默认 true。 */
  includeNodeTree?: boolean;
  /** true 时输出完整节点树，不按上限截断；仅用于全树实验。 */
  includeFullTree?: boolean;
  /** 当前选择的场景（预设/自定义）名称与说明，帮助 AI 理解运行参数的来由。 */
  scenario?: PromptScenarioInfo;
  /** 从官方真值库检索到的相似案例；只教写法，不替代当前快照上下文。 */
  fewShotExamples?: FewShotHit[];
  /** 用户在截图上额外圈选的联合特征节点（AND：须与主目标同时出现，写入 matches 前置段）。 */
  extraFeatureNodes?: NormalizedSnapshotNode[];
}
