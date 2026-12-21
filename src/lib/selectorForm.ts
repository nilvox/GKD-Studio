/**
 * 选择器「文本形式」与「上下文结构」的生成器。
 *
 * 只生成官方选择器语法：
 * - 文本形式：= / ^= / $= / *= / ~=（见 GKD_TEXT_FORMS）
 * - 上下文：关系选择器 + - > < <<，或用两个独立选择器组成 matches 链
 * 不发明任何属性或字段。
 */
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { SimpleSelector, SelectorCondition, RuleSwipeArg, RulePosition } from "../types/ruleDraft";
import type { ComposeContextMode, ComposeRelation, ComposeSwipeInput } from "../types/ruleComposer";
import type { SelectorTextForm } from "../data/composeCapabilities";
import { SELECTOR_FORM_OPERATOR } from "../data/composeCapabilities";
import { formatSimpleSelector } from "./selectorSerialize";

const FORM_OP: Record<
  SelectorTextForm,
  "eq" | "startsWith" | "endsWith" | "contains" | "matches"
> = {
  full: "eq",
  startsWith: "startsWith",
  endsWith: "endsWith",
  // prefixSuffix 会生成两个条件，不经过 FORM_OP，这里仅满足类型。
  prefixSuffix: "eq",
  contains: "contains",
  regex: "matches",
};

/** 面板里可选的「文本类」属性；id/vid 只做完整匹配。 */
export type ComposePrimaryAttr = "text" | "desc" | "vid" | "id" | "className";

export interface SimpleSelectorBuild {
  selector: SimpleSelector | null;
  attr: ComposePrimaryAttr | null;
  /** 实际参与匹配的原始值。 */
  rawValue: string | null;
  issue?: string;
}

export interface SelectorBuildResult {
  matches: string[];
  issues: string[];
  primaryAttr: ComposePrimaryAttr | null;
  relation: ComposeRelation | null;
}

const DYNAMIC_TAIL = /(?:\s*\d+(?:\.\d+)?\s*(?:s|秒|sec|ms|毫秒)?\s*)+$/i;
const DYNAMIC_HEAD = /^(?:\s*\d+(?:\.\d+)?\s*(?:s|秒|sec|ms|毫秒)?\s*)+/i;
const CLOSE_KEYWORDS = [
  "跳过",
  "关闭",
  "取消",
  "不感兴趣",
  "以后再说",
  "暂不",
  "忽略",
  "我知道了",
  "同意",
  "进入",
  "继续",
  "下载",
  "打开",
];

function shortTypeName(name: string): string {
  return name.split(".").pop() ?? name;
}

export function pickPrimaryAttr(node: NormalizedSnapshotNode): {
  attr: ComposePrimaryAttr;
  value: string;
} | null {
  const attr = node.attr;
  if (attr.text && attr.text.trim()) return { attr: "text", value: attr.text };
  if (attr.desc && attr.desc.trim()) return { attr: "desc", value: attr.desc };
  if (attr.vid && attr.vid.trim()) return { attr: "vid", value: attr.vid };
  if (attr.id && attr.id.trim()) return { attr: "id", value: attr.id };
  const typeName = shortTypeName(attr.name);
  return typeName ? { attr: "className", value: typeName } : null;
}

/** 正则元字符转义（用于把 stable 文本片段拼进 GKD 的 ~= 正则）。 */
function escapeRegexSource(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 文本中“变量段”的识别规则：数字、时间/倒计时、百分比、带单位数字。 */
const TEXT_VARIABLE_PATTERN =
  /\d+(?:[.,:：]\d+)*\s*(?:TB|GB|MB|KB|B|T|G|M|K|%|％|s|S|sec|ms|秒|毫秒|分钟|分|小时|天|次|人|元|块|万|亿|km|cm|mm|m|℃|°C|折)?/g;

export interface TextTemplate {
  /** 第一个变量之前的稳定前缀。 */
  prefix: string | null;
  /** 最后一个变量之后的稳定后缀。 */
  suffix: string | null;
  /** 最长的一段稳定中间文本（>=2 字才有意义）。 */
  middle: string | null;
  /** 用 \d+ 替换变量段后的 Kotlin 正则源码。 */
  regex: string | null;
  hasVariable: boolean;
  variableCount: number;
  /** 去掉变量后的稳定片段。 */
  stableSegments: string[];
}

/**
 * 分析「文本中间有变量」的情况，给出前缀/后缀/正则模板，用于生成更耐用的选择器。
 * 例：距离活动结束 03:12:45 还有奖品
 *   prefix=距离活动结束，suffix=还有奖品，regex=^距离活动结束\s*\d+\s*还有奖品$
 */
/** 把一段动态数字/时间转换成容错正则：小数、时间分隔符、单位大小写都能匹配。 */
function variableToRegexSource(value: string): string {
  const match = value.match(/^([\d.,:：]+)\s*(.*)$/);
  if (!match) return escapeRegexSource(value);
  const numberPart = match[1];
  const unit = (match[2] ?? "").trim();
  const numberPattern = /[:：]/.test(numberPart)
    ? "\\d+(?:[:：]\\d+)+"
    : "\\d+(?:\\.\\d+)?";
  const body = unit ? numberPattern + "\\s*" + escapeRegexSource(unit) : numberPattern;
  return /\s$/.test(value) ? body + "\\s*" : body;
}

export function analyzeTextTemplate(raw: string): TextTemplate {
  const text = raw.trim();
  TEXT_VARIABLE_PATTERN.lastIndex = 0;
  const matches = Array.from(text.matchAll(TEXT_VARIABLE_PATTERN)).filter(
    (match) => match.index !== undefined && match[0].length > 0,
  );
  const stableSegments: string[] = [];
  if (matches.length === 0) {
    return {
      prefix: null,
      suffix: null,
      middle: text.length >= 2 ? text : null,
      // 没有数字/时间变量时不生成正则：正则里括号、点号等需要转义，
      // 交给调用方决定是否走完整匹配，避免 analyzeTextTemplate 误当变量文本。
      regex: null,
      hasVariable: false,
      variableCount: 0,
      stableSegments: text ? [text] : [],
    };
  }

  let cursor = 0;
  for (const match of matches) {
    const start = match.index ?? 0;
    const segment = text.slice(cursor, start).trim();
    if (segment) stableSegments.push(segment);
    cursor = start + match[0].length;
  }
  const tail = text.slice(cursor).trim();
  if (tail) stableSegments.push(tail);

  const first = matches[0];
  const last = matches[matches.length - 1];
  const firstStart = first.index ?? 0;
  const lastEnd = (last.index ?? 0) + last[0].length;
  const prefix = text.slice(0, firstStart).trim();
  const suffix = text.slice(lastEnd).trim();
  const middle = [...stableSegments].sort((a, b) => b.length - a.length)[0] ?? null;

  // 正则按“变量段”生成：数字支持小数，单位忽略大小写，空白用 \s*。
  // 例：使用 37.82MB 流量下载
  // → ^(?i)使用\s*\d+(?:\.\d+)?\s*MB\s*流量下载$
  let regex: string | null = null;
  {
    const segments: string[] = [];
    let cursor = 0;
    const variableRe = new RegExp(TEXT_VARIABLE_PATTERN.source, "g");
    for (const match of text.matchAll(variableRe)) {
      const index = match.index ?? 0;
      const stable = escapeRegexSource(text.slice(cursor, index)).replace(/\s+/g, "\\s*");
      segments.push(stable);
      segments.push(variableToRegexSource(match[0]));
      cursor = index + match[0].length;
    }
    if (segments.length > 0) {
      const tail = escapeRegexSource(text.slice(cursor)).replace(/\s+/g, "\\s*");
      segments.push(tail);
      regex = "^(?i)" + segments.join("") + "$";
    }
  }

  return {
    prefix: prefix.length >= 2 ? prefix : null,
    suffix: suffix.length >= 2 ? suffix : null,
    middle: middle && middle.length >= 2 ? middle : null,
    regex: regex !== null && regex.length > 4 ? regex : null,
    hasVariable: true,
    variableCount: matches.length,
    stableSegments,
  };
}

/** 文本 → 正则源码（Kotlin Regex）。数字段转 \d+、空白转 \s*、其余字面量转义。 */
export function textToRegexSource(raw: string): string {
  return analyzeTextTemplate(raw).regex ?? `^${escapeRegexSource(raw.trim())}$`;
}

/** 根据匹配形式推导该属性的值；无法安全推导时返回 null（UI 会提示改用完整匹配）。 */
export function deriveFormValue(raw: string, form: SelectorTextForm): string | null {
  const value = raw.trim();
  if (!value) return null;
  switch (form) {
    case "full":
      return value;
    case "startsWith": {
      const template = analyzeTextTemplate(value);
      if (template.hasVariable) return template.prefix;
      const rest = value.replace(DYNAMIC_TAIL, "").trim();
      return rest.length >= 2 && rest !== value ? rest : null;
    }
    case "endsWith": {
      const template = analyzeTextTemplate(value);
      if (template.hasVariable) return template.suffix;
      const rest = value.replace(DYNAMIC_HEAD, "").trim();
      return rest.length >= 2 && rest !== value ? rest : null;
    }
    case "contains": {
      const keyword = CLOSE_KEYWORDS.find((word) => value.includes(word));
      if (keyword) return keyword;
      const template = analyzeTextTemplate(value);
      if (template.hasVariable && template.middle) return template.middle;
      const rest = value.replace(/[\d\s.]+/g, "").trim();
      return rest.length >= 2 && rest !== value ? rest : null;
    }
    case "prefixSuffix":
      // 组合形式需要同时拿到 prefix/suffix，由 buildNodeSimpleSelector 处理。
      return null;
    case "regex":
      return textToRegexSource(value);
    default:
      return null;
  }
}

export interface TextValueOverrides {
  /** startsWith/endsWith/contains/regex/full 的自定义值（留空用自动推导）。 */
  value?: string | null;
  /** 前后缀组合的自定义前缀。 */
  prefix?: string | null;
  /** 前后缀组合的自定义后缀。 */
  suffix?: string | null;
}

export function buildNodeSimpleSelector(
  node: NormalizedSnapshotNode,
  form: SelectorTextForm,
  overrides?: TextValueOverrides,
): SimpleSelectorBuild {
  const primary = pickPrimaryAttr(node);
  if (!primary) {
    return { selector: null, attr: null, rawValue: null, issue: "节点没有任何可用属性（text/desc/vid/id/类名）" };
  }

  if (primary.attr === "className") {
    if (form !== "full") {
      return {
        selector: null,
        attr: primary.attr,
        rawValue: primary.value,
        issue: "该节点无 text/desc/vid/id，无法使用开头/结尾/包含/正则匹配",
      };
    }
    return {
      selector: { typeName: primary.value, conditions: [] },
      attr: primary.attr,
      rawValue: primary.value,
    };
  }

  // 目标节点自身有 id/vid 时保留下来，与文本条件组合，避免"用了 text 就丢掉 id/vid"。
  const baseConditions: SelectorCondition[] = [];
  if (primary.attr === "text" || primary.attr === "desc") {
    if (node.attr.vid) {
      baseConditions.push({ attr: "vid", op: "eq", value: node.attr.vid });
    } else if (node.attr.id) {
      baseConditions.push({ attr: "id", op: "eq", value: node.attr.id });
    }
  }

  if (form === "prefixSuffix") {
    const template = analyzeTextTemplate(primary.value);
    const prefix = overrides?.prefix?.trim() || template.prefix;
    const suffix = overrides?.suffix?.trim() || template.suffix;
    if (!prefix || !suffix) {
      return {
        selector: null,
        attr: primary.attr,
        rawValue: primary.value,
        issue: "该文本没有稳定的开头+结尾（变量可能贴在两端），请改用「变量正则」或包含",
      };
    }
    return {
      selector: {
        typeName: shortTypeName(node.attr.name),
        conditions: [
          ...baseConditions,
          { attr: primary.attr, op: "startsWith", value: prefix },
          { attr: primary.attr, op: "endsWith", value: suffix },
        ],
      },
      attr: primary.attr,
      rawValue: primary.value,
    };
  }

  const overrideValue = overrides?.value?.trim();
  const value =
    overrideValue && overrideValue.length > 0
      ? overrideValue
      : deriveFormValue(primary.value, form);
  if (value === null) {
    return {
      selector: null,
      attr: primary.attr,
      rawValue: primary.value,
      issue:
        form === "full"
          ? "属性值为空"
          : `「${form}」无法从「${primary.value}」推导出稳定文本，请改用完整匹配`,
    };
  }

  return {
    selector: {
      typeName: shortTypeName(node.attr.name),
      conditions: [
        ...baseConditions,
        { attr: primary.attr, op: FORM_OP[form], value },
      ],
    },
    attr: primary.attr,
    rawValue: primary.value,
  };
}

/** 上下文节点只用「完整匹配」的最稳定属性，避免上下文过于宽泛。 */
export function buildContextSimpleSelector(node: NormalizedSnapshotNode): SimpleSelector | null {
  const attr = node.attr;
  const candidates: Array<{ attr: "vid" | "id" | "text" | "desc"; value: string | null }> = [
    { attr: "vid", value: attr.vid },
    { attr: "id", value: attr.id },
    { attr: "text", value: attr.text },
    { attr: "desc", value: attr.desc },
  ];
  const picked = candidates.find((item) => Boolean(item.value && item.value.trim()));
  if (!picked || !picked.value) return null;
  return {
    typeName: shortTypeName(attr.name),
    conditions: [{ attr: picked.attr, op: "eq", value: picked.value.trim() }],
  };
}

/** 推断两个节点在树上的关系（无法形成合法关系时返回 null）。 */
export function inferRelation(
  target: NormalizedSnapshotNode,
  context: NormalizedSnapshotNode,
): ComposeRelation | null {
  if (context.id === target.id) return null;
  if (target.pid === context.id) return "parent";
  if (context.pid === target.id) return "child";

  if (context.pid === target.pid && context.pid >= 0) {
    if (context.attr.index < target.attr.index) return "previous";
    if (context.attr.index > target.attr.index) return "next";
  }
  return null;
}

function findAncestorDepth(
  snapshot: ParsedGkdSnapshot,
  target: NormalizedSnapshotNode,
  context: NormalizedSnapshotNode,
): number | null {
  let cursor: NormalizedSnapshotNode | undefined = target;
  let depth = 0;
  while (cursor && cursor.pid >= 0) {
    cursor = snapshot.nodeById.get(cursor.pid);
    depth += 1;
    if (!cursor) return null;
    if (cursor.id === context.id) return depth;
  }
  return null;
}

function relationStrings(
  snapshot: ParsedGkdSnapshot,
  target: NormalizedSnapshotNode,
  context: NormalizedSnapshotNode,
  contextSelector: string,
  targetSelector: string,
): { matches: string[]; relation: ComposeRelation | null; issue?: string } {
  const ancestorDepth = findAncestorDepth(snapshot, target, context);
  if (ancestorDepth !== null) {
    const op = ancestorDepth === 1 ? ">" : `>${ancestorDepth}`;
    return { matches: [`${contextSelector} ${op} ${targetSelector}`], relation: "parent" };
  }

  // context 是否为目标的后代
  let cursor: NormalizedSnapshotNode | undefined = context;
  let childDepth = 0;
  while (cursor && cursor.pid >= 0) {
    cursor = snapshot.nodeById.get(cursor.pid);
    childDepth += 1;
    if (!cursor) break;
    if (cursor.id === target.id) {
      const op = childDepth === 1 ? "<" : "<<n";
      return {
        matches: [`${contextSelector} ${op} ${targetSelector}`],
        relation: "child",
        issue: childDepth === 1 ? undefined : "嵌套层级超过 1，使用 <<n 表达任意深度后代",
      };
    }
  }

  if (context.pid === target.pid && context.pid >= 0) {
    if (context.attr.index < target.attr.index) {
      const distance = target.attr.index - context.attr.index;
      const op = distance === 1 ? "+" : "+n";
      return { matches: [`${contextSelector} ${op} ${targetSelector}`], relation: "previous" };
    }
    const distance = context.attr.index - target.attr.index;
    const op = distance === 1 ? "-" : "-n";
    return { matches: [`${contextSelector} ${op} ${targetSelector}`], relation: "next" };
  }

  return {
    matches: [contextSelector, targetSelector],
    relation: null,
    issue: "上下文节点与目标不在同一父级、也不构成祖先/后代，已降级为 matches 链（两个选择器都必须命中）",
  };
}

/** 按面板选项生成最终 matches 字符串列表。 */
export function buildComposeMatches(input: {
  snapshot: ParsedGkdSnapshot;
  node: NormalizedSnapshotNode;
  form: SelectorTextForm;
  contextMode: ComposeContextMode;
  contextNodeId?: number | null;
  textValueOverrides?: TextValueOverrides;
}): SelectorBuildResult {
  const issues: string[] = [];
  const built = buildNodeSimpleSelector(input.node, input.form, input.textValueOverrides);
  if (!built.selector) {
    return {
      matches: [],
      issues: [built.issue ?? "无法为该节点生成选择器"],
      primaryAttr: built.attr,
      relation: null,
    };
  }
  const targetSelector = formatSimpleSelector(built.selector);
  if (input.contextMode === "target") {
    return { matches: [targetSelector], issues, primaryAttr: built.attr, relation: null };
  }

  const contextNode =
    input.contextNodeId != null ? input.snapshot.nodeById.get(input.contextNodeId) : undefined;
  if (!contextNode) {
    issues.push("未选择上下文节点，已按「仅目标节点」生成");
    return { matches: [targetSelector], issues, primaryAttr: built.attr, relation: null };
  }

  const contextSelector = buildContextSimpleSelector(contextNode);
  if (!contextSelector) {
    issues.push("上下文节点没有 vid/id/text/desc，已按「仅目标节点」生成");
    return { matches: [targetSelector], issues, primaryAttr: built.attr, relation: null };
  }
  const contextText = formatSimpleSelector(contextSelector);

  if (input.contextMode === "chain") {
    return {
      matches: [contextText, targetSelector],
      issues,
      primaryAttr: built.attr,
      relation: null,
    };
  }

  const related = relationStrings(input.snapshot, input.node, contextNode, contextText, targetSelector);
  if (related.issue) issues.push(related.issue);
  return {
    matches: related.matches,
    issues,
    primaryAttr: built.attr,
    relation: related.relation,
  };
}

/** 面板的方向/比例 → 官方 swipeArg。 */
export function buildSwipeArg(input: ComposeSwipeInput): RuleSwipeArg {
  const ratio = Math.min(100, Math.max(5, input.distancePercent)) / 100;
  const duration = Math.max(1, Math.round(input.duration));
  const clamp = (value: number) => Math.min(0.98, Math.max(0.02, value)).toFixed(2);
  switch (input.direction) {
    case "up":
      return {
        start: { left: "width/2", top: "height*0.9" },
        end: { left: "width/2", top: `height*${clamp(0.9 - ratio)}` },
        duration,
      };
    case "down":
      return {
        start: { left: "width/2", top: "height*0.1" },
        end: { left: "width/2", top: `height*${clamp(0.1 + ratio)}` },
        duration,
      };
    case "left":
      return {
        start: { left: "width*0.9", top: "height/2" },
        end: { left: `width*${clamp(0.9 - ratio)}`, top: "height/2" },
        duration,
      };
    case "right":
    default:
      return {
        start: { left: "width*0.1", top: "height/2" },
        end: { left: `width*${clamp(0.1 + ratio)}`, top: "height/2" },
        duration,
      };
  }
}

export function centerPosition(): RulePosition {
  return { left: "width/2", top: "height/2" };
}

export { SELECTOR_FORM_OPERATOR };
