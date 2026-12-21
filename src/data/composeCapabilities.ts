/**
 * GKD 官方能力清单（唯一数据源）。
 *
 * 只允许写官方文档/类型里真实存在的能力；UI 的选项、校验白名单、组装器都从这里取。
 * 依据：https://gkd.li/api/interfaces/RawRuleProps 、RawCommonProps、RawGroupProps、
 * RawAppRuleProps、RawGlobalRuleProps、https://gkd.li/guide/selector 、/guide/node 、
 * https://github.com/gkd-kit/gkd (v1.13.2 ActionPerformer.kt)。
 */

/* ------------------------------------------------------------------ */
/* 动作 action（官方 9 种，规则级单值）                                  */
/* ------------------------------------------------------------------ */

export type GkdActionName =
  | "click"
  | "clickNode"
  | "clickCenter"
  | "longClick"
  | "longClickNode"
  | "longClickCenter"
  | "back"
  | "swipe"
  | "none";

export interface GkdActionCapability {
  value: GkdActionName;
  label: string;
  short: string;
  description: string;
  /** 可写 position 自定义坐标（clickCenter/longClickCenter）。 */
  supportsPosition: boolean;
  /** 必须提供 swipeArg。 */
  requiresSwipeArg: boolean;
  docUrl: string;
}

export const GKD_ACTIONS: GkdActionCapability[] = [
  {
    value: "click",
    label: "点击",
    short: "点击",
    description:
      "默认动作：节点 clickable 时点击节点，否则点击节点中心；节点点击未被应用接收时回退坐标点击。",
    supportsPosition: false,
    requiresSwipeArg: false,
    docUrl: "https://gkd.li/api/interfaces/RawRuleProps#action",
  },
  {
    value: "clickNode",
    label: "点击节点",
    short: "点节点",
    description: "发送无障碍节点点击事件，节点在屏外或被遮挡也能触发；节点必须 clickable 才有效。",
    supportsPosition: false,
    requiresSwipeArg: false,
    docUrl: "https://gkd.li/api/interfaces/RawRuleProps#action",
  },
  {
    value: "clickCenter",
    label: "点击中心坐标",
    short: "点坐标",
    description: "计算节点中心并点击屏幕坐标；坐标不在屏内视为未匹配，被遮挡会点到最上层节点。",
    supportsPosition: true,
    requiresSwipeArg: false,
    docUrl: "https://gkd.li/api/interfaces/RawRuleProps#action",
  },
  {
    value: "longClick",
    label: "长按",
    short: "长按",
    description: "节点 longClickable 时长按节点，否则长按节点中心；节点事件未被接收时回退坐标长按。",
    supportsPosition: false,
    requiresSwipeArg: false,
    docUrl: "https://gkd.li/api/interfaces/RawRuleProps#action",
  },
  {
    value: "longClickNode",
    label: "长按节点",
    short: "长按节点",
    description: "发送无障碍节点长按事件。",
    supportsPosition: false,
    requiresSwipeArg: false,
    docUrl: "https://gkd.li/api/interfaces/RawRuleProps#action",
  },
  {
    value: "longClickCenter",
    label: "长按中心坐标",
    short: "长按坐标",
    description: "坐标长按。官方文档写 400ms，GKD 1.13.2 源码 LONG_DURATION=500ms。",
    supportsPosition: true,
    requiresSwipeArg: false,
    docUrl: "https://gkd.li/api/interfaces/RawRuleProps#action",
  },
  {
    value: "back",
    label: "返回",
    short: "返回",
    description: "向系统发送返回事件，相当于按返回键。",
    supportsPosition: false,
    requiresSwipeArg: false,
    docUrl: "https://gkd.li/api/interfaces/RawRuleProps#action",
  },
  {
    value: "swipe",
    label: "滑动",
    short: "滑动",
    description: "发送滑动事件，必须提供 swipeArg（起点、终点、时长）。",
    supportsPosition: false,
    requiresSwipeArg: true,
    docUrl: "https://gkd.li/api/interfaces/RawRuleProps#action",
  },
  {
    value: "none",
    label: "仅匹配（不动作）",
    short: "不动作",
    description: "不执行任何动作，只作为匹配标记使用。",
    supportsPosition: false,
    requiresSwipeArg: false,
    docUrl: "https://gkd.li/api/interfaces/RawRuleProps#action",
  },
];

export const GKD_ACTION_VALUES: ReadonlySet<string> = new Set(
  GKD_ACTIONS.map((action) => action.value),
);

export function getGkdAction(value: string): GkdActionCapability | undefined {
  return GKD_ACTIONS.find((action) => action.value === value);
}

/* ------------------------------------------------------------------ */
/* 选择器文本匹配形式（完整/开头/结尾/包含/正则）                        */
/* ------------------------------------------------------------------ */

export type SelectorTextForm =
  | "full"
  | "startsWith"
  | "endsWith"
  | "prefixSuffix"
  | "contains"
  | "regex";

export interface SelectorTextFormCapability {
  value: SelectorTextForm;
  label: string;
  operator: string;
  description: string;
  docUrl: string;
  advanced?: boolean;
}

export const GKD_TEXT_FORMS: SelectorTextFormCapability[] = [
  {
    value: "full",
    label: "完整",
    operator: "=",
    description: "文本完全相等：[text=\"跳过 3s\"]",
    docUrl: "https://gkd.li/guide/selector#attr-operator",
  },
  {
    value: "startsWith",
    label: "仅开头",
    operator: "^=",
    description: "文本以某段开头：[text^=\"跳过\"]（自动去掉尾部动态数字/单位）",
    docUrl: "https://gkd.li/guide/selector#attr-operator",
  },
  {
    value: "endsWith",
    label: "仅结尾",
    operator: "$=",
    description: "文本以某段结尾：[text$=\"3s\"]（自动去掉开头动态部分）",
    docUrl: "https://gkd.li/guide/selector#attr-operator",
  },
  {
    value: "prefixSuffix",
    label: "前后缀组合",
    operator: "^= + $=",
    description:
      "变量在文字中间时最稳：[text^=\"前缀\"][text$=\"后缀\"]，两个条件同时满足，不依赖中间数字/时间格式。",
    docUrl: "https://gkd.li/guide/selector#attr-operator",
  },
  {
    value: "contains",
    label: "包含",
    operator: "*=",
    description: "文本包含某段：[text*=\"跳过\"]",
    docUrl: "https://gkd.li/guide/selector#attr-operator",
  },
  {
    value: "regex",
    label: "正则",
    operator: "~=",
    description: "Kotlin 正则匹配：[text~=\"^跳过\\\\s*\\\\d+s$\"]（高级）",
    docUrl: "https://gkd.li/guide/selector#attr-operator",
    advanced: true,
  },
];

export const SELECTOR_FORM_OPERATOR: Record<SelectorTextForm, string> = {
  full: "=",
  startsWith: "^=",
  endsWith: "$=",
  prefixSuffix: "^= + $=",
  contains: "*=",
  regex: "~=",
};

/* ------------------------------------------------------------------ */
/* 选择器操作符与关系                                                   */
/* ------------------------------------------------------------------ */

export const GKD_ATTR_OPERATORS = [
  { value: "=", label: "等于", types: "null/boolean/int/string" },
  { value: "!=", label: "不等于", types: "null/boolean/int/string" },
  { value: ">", label: "大于", types: "int" },
  { value: ">=", label: "大于或等于", types: "int" },
  { value: "<", label: "小于", types: "int" },
  { value: "<=", label: "小于或等于", types: "int" },
  { value: "^=", label: "以…开头", types: "string" },
  { value: "!^=", label: "不以…开头", types: "string" },
  { value: "*=", label: "包含…", types: "string" },
  { value: "!*=", label: "不包含…", types: "string" },
  { value: "$=", label: "以…结尾", types: "string" },
  { value: "!$=", label: "不以…结尾", types: "string" },
  { value: "~=", label: "正则匹配", types: "string（右侧必须字符串字面量）" },
  { value: "!~=", label: "正则不匹配", types: "string（右侧必须字符串字面量）" },
] as const;

export const GKD_CONNECT_OPERATORS = [
  { value: "+", label: "前置兄弟节点", note: "A 是 B 的前一个兄弟" },
  { value: "-", label: "后置兄弟节点", note: "A 是 B 的后一个兄弟" },
  { value: ">", label: "祖先节点", note: "A 是 B 的祖先（默认直接父）" },
  { value: "<", label: "直接子节点", note: "A 是 B 的直接子节点" },
  { value: "<<", label: "子孙节点（深度先序）", note: "A 是 B 的子孙" },
  { value: "->", label: "之前（右侧）已查询节点", note: "依赖 context 已查询节点链" },
] as const;

/** 真机可用的节点属性（官方 node.md 的 22 个）。_id/_pid 仅网页审查工具可用。 */
export const GKD_NODE_ATTRIBUTES = [
  "id",
  "vid",
  "name",
  "text",
  "desc",
  "clickable",
  "focusable",
  "checkable",
  "checked",
  "editable",
  "longClickable",
  "visibleToUser",
  "left",
  "top",
  "right",
  "bottom",
  "width",
  "height",
  "childCount",
  "index",
  "depth",
  "parent",
] as const;

export const GKD_WEB_ONLY_ATTRIBUTES = ["_id", "_pid"] as const;

/** 文档里不存在、不得生成的选择器属性（compile 可能通过但恒不匹配）。 */
export const GKD_FORBIDDEN_SELECTOR_ATTRIBUTES = [
  "centerX",
  "centerY",
  "bounds",
  "selected",
  "enabled",
  "focused",
  "visible",
  "class",
  "textStarts",
  "textEnds",
  "textContains",
  "textMatches",
  "size",
] as const;

/* ------------------------------------------------------------------ */
/* 规则 / 组字段（供弹窗渲染与校验）                                     */
/* ------------------------------------------------------------------ */

export type GkdFieldScope = "rule" | "ruleGroup" | "app" | "group" | "global";

export interface GkdFieldCapability {
  key: string;
  label: string;
  type: string;
  unit?: string;
  defaultValue?: string;
  scope: GkdFieldScope;
  group: "timing" | "frequency" | "page" | "matching" | "priority" | "version" | "meta";
  advanced?: boolean;
  description: string;
  docUrl: string;
}

const API = "https://gkd.li/api/interfaces";

export const GKD_RULE_FIELDS: GkdFieldCapability[] = [
  {
    key: "actionDelay",
    label: "延时执行",
    type: "integer",
    unit: "ms",
    scope: "ruleGroup",
    group: "timing",
    description: "查询到节点后先等待，再次查询到同一节点才执行 action。",
    docUrl: `${API}/RawCommonProps#actiondelay`,
  },
  {
    key: "matchTime",
    label: "匹配窗口",
    type: "integer",
    unit: "ms",
    scope: "ruleGroup",
    group: "timing",
    description: "规则参与匹配的时长，超过后休眠本规则（防开屏类误触）。",
    docUrl: `${API}/RawCommonProps#matchtime`,
  },
  {
    key: "matchDelay",
    label: "匹配延迟",
    type: "integer",
    unit: "ms",
    scope: "ruleGroup",
    group: "timing",
    advanced: true,
    description: "规则被唤醒后等待一段时间再参与查询。",
    docUrl: `${API}/RawCommonProps#matchdelay`,
  },
  {
    key: "forcedTime",
    label: "强制查询窗口",
    type: "integer",
    unit: "ms",
    scope: "ruleGroup",
    group: "timing",
    advanced: true,
    description: "开始匹配后一段时间内主动查询屏幕节点（应对 Flutter/WebView 不通知事件）。",
    docUrl: `${API}/RawCommonProps#forcedtime`,
  },
  {
    key: "actionCd",
    label: "动作间隔/冷却",
    type: "integer",
    unit: "ms",
    defaultValue: "1000",
    scope: "ruleGroup",
    group: "frequency",
    description: "本规则两次 action 的最小间隔。",
    docUrl: `${API}/RawCommonProps#actioncd`,
  },
  {
    key: "actionMaximum",
    label: "最多执行次数",
    type: "integer",
    scope: "ruleGroup",
    group: "frequency",
    description: "action 被执行的最大次数，达到后休眠（唤醒时重新计数）。",
    docUrl: `${API}/RawCommonProps#actionmaximum`,
  },
  {
    key: "resetMatch",
    label: "重置方式",
    type: "'app' | 'activity' | 'match'",
    defaultValue: "activity",
    scope: "ruleGroup",
    group: "frequency",
    description: "如何重置 matchTime/actionMaximum：app/activity/match。",
    docUrl: `${API}/RawCommonProps#resetmatch`,
  },
  {
    key: "activityIds",
    label: "适用界面",
    type: "string | string[]",
    scope: "app",
    group: "page",
    description: "界面 Id 前缀匹配；'.' 开头等价 appId+'.'；空=所有界面。",
    docUrl: `${API}/RawAppRuleProps#activityids`,
  },
  {
    key: "excludeActivityIds",
    label: "排除界面",
    type: "string | string[]",
    scope: "app",
    group: "page",
    description: "命中则排除，优先级高于 activityIds。",
    docUrl: `${API}/RawAppRuleProps#excludeactivityids`,
  },
  {
    key: "fastQuery",
    label: "快速查询",
    type: "boolean",
    defaultValue: "false",
    scope: "ruleGroup",
    group: "matching",
    description: "仅当选择器末尾首个属性表达式是 id/vid/text(= ^= *= $=) 或其 || 组合时生效。",
    docUrl: `${API}/RawCommonProps#fastquery`,
  },
  {
    key: "matchRoot",
    label: "从根节点匹配",
    type: "boolean",
    defaultValue: "false",
    scope: "ruleGroup",
    group: "matching",
    description: "每次匹配从根节点开始，解决事件节点查询范围问题。",
    docUrl: `${API}/RawCommonProps#matchroot`,
  },
  {
    key: "order",
    label: "匹配顺序",
    type: "integer",
    defaultValue: "0",
    scope: "ruleGroup",
    group: "priority",
    advanced: true,
    description: "数字越小越先匹配；同值按数组顺序。",
    docUrl: `${API}/RawCommonProps#order`,
  },
  {
    key: "priorityTime",
    label: "优先级时间窗",
    type: "integer",
    unit: "ms",
    scope: "ruleGroup",
    group: "priority",
    advanced: true,
    description: "窗口内本规则为优先级规则，可中断普通规则匹配。",
    docUrl: `${API}/RawCommonProps#prioritytime`,
  },
  {
    key: "priorityActionMaximum",
    label: "优先级执行次数",
    type: "integer",
    defaultValue: "1",
    scope: "ruleGroup",
    group: "priority",
    advanced: true,
    description: "触发多少次后降为普通规则。",
    docUrl: `${API}/RawCommonProps#priorityactionmaximum`,
  },
  {
    key: "actionCdKey",
    label: "共享冷却的 key",
    type: "integer",
    scope: "ruleGroup",
    group: "frequency",
    advanced: true,
    description: "与指定 key 的规则共享冷却。",
    docUrl: `${API}/RawCommonProps#actioncdkey`,
  },
  {
    key: "actionMaximumKey",
    label: "共享次数的 key",
    type: "integer",
    scope: "ruleGroup",
    group: "frequency",
    advanced: true,
    description: "与指定 key 的规则共享执行次数。",
    docUrl: `${API}/RawCommonProps#actionmaximumkey`,
  },
  {
    key: "versionCode",
    label: "版本代码限制",
    type: "IntegerMatcher",
    scope: "app",
    group: "version",
    advanced: true,
    description: "{exclude, include, minimum, maximum}，优先级 exclude > include > min/max。",
    docUrl: `${API}/RawAppRuleProps#versioncode`,
  },
  {
    key: "versionName",
    label: "版本名限制",
    type: "StringMatcher",
    scope: "app",
    group: "version",
    advanced: true,
    description: "{exclude, include, pattern}，优先级 exclude > include > pattern。",
    docUrl: `${API}/RawAppRuleProps#versionname`,
  },
  {
    key: "snapshotUrls",
    label: "快照链接",
    type: "string | string[]",
    scope: "ruleGroup",
    group: "meta",
    advanced: true,
    description: "规则/组对应的快照链接，增强可维护性。",
    docUrl: `${API}/RawCommonProps#snapshoturls`,
  },
  {
    key: "exampleUrls",
    label: "运行示例链接",
    type: "string | string[]",
    scope: "ruleGroup",
    group: "meta",
    advanced: true,
    description: "规则在手机上的运行示例（jpg/png/webp/gif）。",
    docUrl: `${API}/RawCommonProps#exampleurls`,
  },
];

/** 弹窗里可编辑的规则字段分组（按 UI 区块归类）。 */
export const GKD_RULE_FIELD_GROUPS: Array<{ id: GkdFieldCapability["group"]; label: string }> = [
  { id: "timing", label: "触发与延时" },
  { id: "frequency", label: "频次与冷却" },
  { id: "page", label: "作用页面" },
  { id: "matching", label: "匹配方式" },
  { id: "priority", label: "优先级（高级）" },
  { id: "version", label: "版本限制（高级）" },
  { id: "meta", label: "备注与快照（高级）" },
];

/** 官方文档明确不存在、禁止生成的规则字段。校验端与 Prompt 共用。 */
export const GKD_FORBIDDEN_RULE_FIELDS = [
  "input",
  "textInput",
  "doubleClick",
  "scroll",
  "drag",
  "actions",
  "steps",
  "selectorMode",
  "priority",
  "validUntil",
  "expires",
  "delaySeconds",
  "interval",
  "quickFind",
  "deprecatedKeys",
] as const;

export const GKD_DOC_LINKS = {
  guideSelector: "https://gkd.li/guide/selector",
  guideNode: "https://gkd.li/guide/node",
  guideExample: "https://gkd.li/guide/example",
  guideOptimize: "https://gkd.li/guide/optimize#fast-query",
  apiRawRuleProps: `${API}/RawRuleProps`,
  apiRawCommonProps: `${API}/RawCommonProps`,
  apiRawGroupProps: `${API}/RawGroupProps`,
  apiPosition: "https://gkd.li/api/type-aliases/Position",
  apiSwipeArg: "https://gkd.li/api/type-aliases/SwipeArg",
  actionsSource:
    "https://github.com/gkd-kit/gkd/blob/v1.13.2/gkd-app/src/androidMain/kotlin/li/gkd/app/matching/action/ActionPerformer.kt",
} as const;
