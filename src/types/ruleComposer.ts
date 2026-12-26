/**
 * 「复制即组装」面板与多节点顺序执行的共享类型。
 * 字段全部映射官方 GKD 能力，见 src/data/gkdCapabilities.ts。
 */
import type { ParsedGkdSnapshot } from "./gkdSnapshot";
import type {
  AppRuleDraft,
  GkdIntegerMatcher,
  GkdStringMatcher,
  GlobalRuleAppScope,
  GlobalRuleGroup,
  RuleDraft,
  RulePosition,
  RuleSwipeArg,
  SelectorValidation,
} from "./ruleDraft";
import type { GkdActionName, SelectorTextForm } from "./composeCapabilities";

/** 选择器上下文范围：仅目标节点 / 与一个上下文节点构成关系 / 两个选择器组成的 conditions 链。 */
export type ComposeContextMode = "target" | "relation" | "chain";

/** 组装目标：应用规则组或全局规则组。 */
export type ComposeRuleScope = "app" | "global";

/** 上下文节点与目标节点的关系（决定选择器里用 + - > < << 中的哪一种）。 */
export type ComposeRelation = "parent" | "child" | "previous" | "next";

/** 滑动方向（面板用方向+百分比表达，内部换算成官方 swipeArg）。 */
export type ComposeSwipeDirection = "up" | "down" | "left" | "right";

export interface ComposeSwipeInput {
  direction: ComposeSwipeDirection;
  /** 相对节点高度的滑动比例，0-100，默认 60。 */
  distancePercent: number;
  /** 毫秒，必填。 */
  duration: number;
}

/** 面板里的一个步骤 = 规则组里的一条 rule。nodeId 为 null 表示「返回」步骤。 */
export interface ComposeStep {
  id: string;
  /** 触发节点；null 表示无节点（返回步骤）。 */
  nodeId: number | null;
  /** 展示用节点标签，规则名兜底。 */
  nodeLabel?: string;
  action: GkdActionName;
  selectorForm: SelectorTextForm;
  contextMode: ComposeContextMode;
  /** relation/chain 模式下选中的上下文节点。 */
  contextNodeId?: number | null;
  /** 仅在 target 之外的上下文节点无法自动推断时手选。 */
  relation?: ComposeRelation;
  /** 返回步骤的根节点触发选择器；空 = 官方默认 [parent=null]。 */
  returnSelector?: string | null;
  /** 手动编辑的完整选择器；null = 自动生成，空字符串 = 清空（会提示错误）。 */
  selectorOverride?: string | null;
  /** 官方 anyMatches：任一选择器命中即可作为本规则的额外候选条件。 */
  anyMatches?: string[] | null;
  ruleName?: string;
  actionDelay?: number | null;
  actionCd?: number | null;
  actionMaximum?: number | null;
  matchTime?: number | null;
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
  resetMatch?: "app" | "activity" | "match" | "";
  activityIds?: string[];
  excludeActivityIds?: string[];
  fastQuery?: boolean | null;
  matchRoot?: boolean | null;
  position?: RulePosition | null;
  swipeArg?: ComposeSwipeInput | null;
  /** 候选自带的精确滑动轨迹；未在面板手动改滑动时原样使用，避免坐标被方向百分比覆盖。 */
  swipeArgOverride?: RuleSwipeArg | null;
  /** 空 = 自动链式（紧邻上一步 key）。 */
  preKeys?: number[] | null;
  /** 必须先存在、但不点击的约束节点；生成时放在 matches 前面，目标节点保持最后。 */
  guardNodeIds?: number[] | null;
  /** 这些节点存在时整条规则不执行，生成官方 excludeMatches / excludeAllMatches。 */
  excludeNodeIds?: number[] | null;
  /** 排除逻辑：任意一个存在就停止（默认），或全部存在才停止。 */
  excludeMode?: "any" | "all";
  /** 来自已有候选时直接沿用其 matches，不再按 node/form 重新生成。 */
  matchesOverride?: string[] | null;
  /** 候选自带的原始排除选择器（无法还原成节点时仍无损保留）。 */
  excludeMatches?: string[] | null;
  /** 候选自带的原始 excludeAllMatches。 */
  excludeAllMatches?: string[] | null;
  /** 文本匹配自定义值（startsWith/endsWith/contains/regex/full）；空 = 自动推导。 */
  textValueOverride?: string | null;
  /** 前后缀组合的自定义前缀。 */
  textPrefixOverride?: string | null;
  /** 前后缀组合的自定义后缀。 */
  textSuffixOverride?: string | null;
  /** 全局规则级作用域；应用规则忽略。 */
  matchAnyApp?: boolean | null;
  matchLauncher?: boolean | null;
  matchSystemApp?: boolean | null;
  apps?: GlobalRuleAppScope[] | null;
}

export interface ComposeGroupOptions {
  key?: number;
  name: string;
  desc?: string;
  enable?: boolean;
  actionDelay?: number;
  actionCd?: number;
  matchTime?: number;
  actionMaximum?: number;
  matchDelay?: number | null;
  forcedTime?: number | null;
  order?: number | null;
  priorityTime?: number | null;
  priorityActionMaximum?: number | null;
  actionCdKey?: number | null;
  actionMaximumKey?: number | null;
  fastQuery?: boolean;
  matchRoot?: boolean;
  resetMatch?: "app" | "activity" | "match";
  versionCode?: GkdIntegerMatcher | null;
  versionName?: GkdStringMatcher | null;
  scopeKeys?: number[];
  ignoreGlobalGroupMatch?: boolean;
  /** 匹配界面快照链接，写入每条规则的 snapshotUrls。 */
  snapshotUrls?: string[];
  excludeSnapshotUrls?: string[];
  /** 规则运行示例链接（截图/GIF），写入每条规则的 exampleUrls。 */
  exampleUrls?: string[];
  /** 全局规则组作用域字段；应用规则忽略。 */
  matchAnyApp?: boolean;
  matchLauncher?: boolean;
  matchSystemApp?: boolean;
  apps?: GlobalRuleAppScope[];
  disableIfAppGroupMatch?: string;
}

export interface ComposeInput {
  snapshot: ParsedGkdSnapshot;
  steps: ComposeStep[];
  group: ComposeGroupOptions;
  /** 省略时为 app，保持原有调用兼容。 */
  scope?: ComposeRuleScope;
}

export interface ComposeStepResult {
  stepId: string;
  /** 最终写入规则的 matches（1-2 条）。 */
  matches: string[];
  rule: RuleDraft | null;
  validation: SelectorValidation | null;
  issues: string[];
}

export interface ComposeResult {
  draft: AppRuleDraft | null;
  /** scope="global" 时的全局规则组草稿。 */
  globalGroup?: GlobalRuleGroup | null;
  steps: ComposeStepResult[];
  issues: string[];
  json5: string;
}

export interface ComposeStepBuildResult {
  rule: RuleDraft | null;
  matches: string[];
  issues: string[];
}

export type { RulePosition, RuleSwipeArg };
