import { useEffect, useMemo, useRef, useState } from "react";
import { ModalLayer } from "./ModalLayer";
import { PositionEditor } from "./PositionEditor";
import { GlobalScopeFields, type GlobalScopeValues } from "./GlobalScopeFields";
import type { MouseEvent, ReactNode } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bug,
  Check,
  ChevronLeft,
  Copy,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { AppRuleDraft } from "../types/ruleDraft";
import type { GkdIntegerMatcher, GkdStringMatcher } from "../types/ruleDraft";
import type {
  ComposeContextMode,
  ComposeStep,
  ComposeSwipeDirection,
  ComposeSwipeInput,
} from "../types/ruleComposer";
import type { GkdActionName, SelectorTextForm } from "../data/composeCapabilities";
import {
  GKD_ACTIONS,
  GKD_RULE_FIELDS,
  GKD_TEXT_FORMS,
  getGkdAction,
} from "../data/composeCapabilities";
import { applyComposeDefaults, saveComposeDefaults } from "../lib/composeDefaults";
import { readMirroredPref, writeMirroredPref } from "../lib/nativePrefs";
import { useSheetResize } from "./hooks/useSheetResize";
import {
  composeAppRuleDraft,
  composeGlobalRuleGroup,
  composeStepHitCount,
  createBackStep,
  createComposeStep,
  stringifyRuleOutput,
  stringifyGlobalRuleOutput,
  type RuleOutputDepth,
} from "../lib/ruleComposer";
import type { ComposeRuleScope } from "../types/ruleComposer";
import { pickNodeAtPoint } from "../lib/nodePicker";
import { APP_PACKAGE_NAME } from "../data/appMeta";
import {
  listText,
  parseIdList,
  parseLines,
  parseNumberList,
  parseUrlText,
} from "../lib/composePanelText";
import {
  analyzeTextTemplate,
  buildComposeMatches,
  deriveFormValue,
  pickPrimaryAttr,
} from "../lib/selectorForm";
import "./CopyRulePanel.css";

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

const NODE_LIST_LIMIT = 120;
const GUARD_OPTION_LIMIT = 120;

const SWIPE_DIRECTIONS: Array<{ value: ComposeSwipeDirection; label: string }> = [
  { value: "up", label: "上滑" },
  { value: "down", label: "下滑" },
  { value: "left", label: "左滑" },
  { value: "right", label: "右滑" },
];

const CONTEXT_MODE_OPTIONS: Array<{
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

const SCENARIOS: Array<{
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

const VALIDATION_LABELS: Record<string, string> = {
  satisfied: "满足",
  unsatisfied: "不满足",
  invalid: "非法",
  partial: "部分可验证",
};

const EXEC_FIELD_GROUPS = new Set(["timing", "frequency", "page", "matching"]);
const EXEC_FIELD_KEYS = new Set([
  "actionDelay",
  "matchTime",
  "actionCd",
  "actionMaximum",
  "resetMatch",
  "activityIds",
  "fastQuery",
  "matchRoot",
]);
const EXEC_FIELD_BY_KEY = new Map(
  GKD_RULE_FIELDS.filter(
    (field) =>
      EXEC_FIELD_KEYS.has(field.key) &&
      (field.scope === "ruleGroup" || field.scope === "app") &&
      EXEC_FIELD_GROUPS.has(field.group),
  ).map((field) => [field.key, field] as const),
);
const COMPOSE_SNAPSHOT_URLS_KEY = "gkd-studio-compose-snapshot-urls";
const COMPOSE_EXAMPLE_URLS_KEY = "gkd-studio-compose-example-urls";

function readComposeText(key: string): string {
  try {
    return readMirroredPref(key) ?? "";
  } catch {
    return "";
  }
}

function writeComposeText(key: string, value: string): void {
  try {
    writeMirroredPref(key, value);
  } catch {
    // 本地存储不可用时只影响记忆，不影响本次生成。
  }
}

function nodeLabelText(node: NormalizedSnapshotNode): string {
  return (
    node.attr.text ||
    node.attr.desc ||
    node.attr.vid ||
    node.attr.id ||
    node.attr.name.split(".").slice(-1)[0] ||
    "#" + node.id
  );
}

function nodeSearchText(node: NormalizedSnapshotNode): string {
  return [node.attr.text, node.attr.desc, node.attr.vid, node.attr.id, node.attr.name]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function fieldLabel(key: string): string {
  return EXEC_FIELD_BY_KEY.get(key)?.label ?? key;
}

function fieldDescription(key: string): string {
  return EXEC_FIELD_BY_KEY.get(key)?.description ?? "";
}

/** 数字输入：内部保留输入态，避免「清空 / 输入小数点」被父组件回写打断。 */
function NumberTextInput({
  value,
  onChange,
  placeholder,
  min,
  max,
  step,
  inputMode = "decimal",
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  inputMode?: "decimal" | "numeric";
}) {
  const [text, setText] = useState(() => (value === null ? "" : String(value)));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(value === null ? "" : String(value));
  }, [focused, value]);

  return (
    <input
      type="number"
      inputMode={inputMode}
      min={min}
      max={max}
      step={step}
      value={text}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setText(value === null ? "" : String(value));
      }}
      onChange={(event) => {
        const raw = event.target.value;
        setText(raw);
        const trimmed = raw.trim();
        if (!trimmed) {
          onChange(null);
          return;
        }
        const parsed = Number(trimmed);
        onChange(Number.isFinite(parsed) ? parsed : null);
      }}
    />
  );
}

type AdvancedControlValues = {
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

function MultilineListInput({
  value,
  onChange,
  placeholder,
}: {
  value: string[] | undefined;
  onChange: (value: string[] | undefined) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState(() => listText(value));
  const [focused, setFocused] = useState(false);
  const valueKey = listText(value);
  useEffect(() => {
    if (!focused) setText(valueKey);
  }, [focused, valueKey]);
  return (
    <textarea
      rows={2}
      value={text}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setText(valueKey);
      }}
      onChange={(event) => {
        setText(event.target.value);
        onChange(parseLines(event.target.value));
      }}
    />
  );
}

function NumberListInput({
  value,
  onChange,
  placeholder,
}: {
  value: number[] | undefined;
  onChange: (value: number[] | undefined) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState(() => (value ?? []).join(","));
  const [focused, setFocused] = useState(false);
  const valueKey = (value ?? []).join(",");
  useEffect(() => {
    if (!focused) setText(valueKey);
  }, [focused, valueKey]);
  return (
    <input
      type="text"
      inputMode="numeric"
      value={text}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setText(valueKey);
      }}
      onChange={(event) => {
        setText(event.target.value);
        onChange(parseNumberList(event.target.value));
      }}
    />
  );
}

function AdvancedControlFields({
  value,
  onChange,
  idPrefix,
  showGroupOnly = false,
  scope = "app",
}: {
  value: AdvancedControlValues;
  onChange: (patch: Partial<AdvancedControlValues>) => void;
  idPrefix: string;
  showGroupOnly?: boolean;
  scope?: ComposeRuleScope;
}) {
  const numberField = (
    key: "matchDelay" | "forcedTime" | "order" | "priorityTime"
      | "priorityActionMaximum" | "actionCdKey" | "actionMaximumKey",
    label: string,
    hint: string,
    min?: number,
  ) => (
    <label className="copy-rule-panel-field" key={key} htmlFor={`${idPrefix}-${key}`}>
      <span>{label} <code>{key}</code></span>
      <NumberTextInput
        value={value[key] ?? null}
        min={min}
        step={1}
        inputMode="numeric"
        onChange={(next) => onChange({ [key]: next })}
      />
      <small>{hint}</small>
    </label>
  );
  const versionCode = value.versionCode ?? {};
  const versionName = value.versionName ?? {};
  const patchVersionCode = (patch: Partial<GkdIntegerMatcher>) => {
    const next: GkdIntegerMatcher = { ...versionCode, ...patch };
    if (next.include && next.include.length === 0) delete next.include;
    if (next.exclude && next.exclude.length === 0) delete next.exclude;
    onChange({ versionCode: Object.keys(next).length > 0 ? next : undefined });
  };
  const patchVersionName = (patch: Partial<GkdStringMatcher>) => {
    const next: GkdStringMatcher = { ...versionName, ...patch };
    if (next.include && next.include.length === 0) delete next.include;
    if (next.exclude && next.exclude.length === 0) delete next.exclude;
    if (!next.pattern?.trim()) delete next.pattern;
    onChange({ versionName: Object.keys(next).length > 0 ? next : undefined });
  };
  return (
    <div className="copy-rule-panel-advanced-grid">
      <div className="copy-rule-panel-field-grid">
        {numberField("matchDelay", "匹配延迟", "毫秒；规则被唤醒后等待再查询，空 = 不写", 0)}
        {numberField("forcedTime", "强制查询窗口", "毫秒；主动查询以兼容 Flutter/WebView，空 = 不写", 0)}
        {numberField("order", "匹配顺序", "整数；数字越小越先匹配，空 = 不写")}
        {numberField("priorityTime", "优先级时间窗", "毫秒；窗口内优先匹配，空 = 不写", 0)}
        {numberField("priorityActionMaximum", "优先级执行次数", "正整数；达到后降为普通规则，空 = 不写", 1)}
        {numberField("actionCdKey", "共享冷却 key", "整数；引用同作用域内规则 key，空 = 不写")}
        {numberField("actionMaximumKey", "共享次数 key", "整数；引用同作用域内规则 key，空 = 不写")}
      </div>
      <label className="copy-rule-panel-field">
        <span>排除快照 excludeSnapshotUrls</span>
        <MultilineListInput
          value={value.excludeSnapshotUrls}
          placeholder="每行一个排除快照链接"
          onChange={(next) => onChange({ excludeSnapshotUrls: next })}
        />
      </label>
      {scope === "app" ? (
      <details className="copy-rule-panel-advanced-sub">
        <summary>版本限制（versionCode / versionName）</summary>
        <div className="copy-rule-panel-field-grid">
          <label className="copy-rule-panel-field">
            <span>versionCode.include（版本代码列表）</span>
            <NumberListInput
              value={versionCode.include}
              placeholder="例如 100,101"
              onChange={(next) => patchVersionCode({ include: next })}
            />
          </label>
          <label className="copy-rule-panel-field">
            <span>versionCode.exclude（排除版本代码）</span>
            <NumberListInput
              value={versionCode.exclude}
              placeholder="例如 99"
              onChange={(next) => patchVersionCode({ exclude: next })}
            />
          </label>
          <label className="copy-rule-panel-field">
            <span>versionCode.minimum / maximum</span>
            <div className="copy-rule-panel-inline-fields">
              <NumberTextInput
                value={versionCode.minimum ?? null}
                placeholder="最小版本代码"
                onChange={(next) => patchVersionCode({ minimum: next ?? undefined })}
              />
              <NumberTextInput
                value={versionCode.maximum ?? null}
                placeholder="最大版本代码"
                onChange={(next) => patchVersionCode({ maximum: next ?? undefined })}
              />
            </div>
          </label>
          <label className="copy-rule-panel-field">
            <span>versionName.include / exclude（版本名列表）</span>
            <MultilineListInput
              value={versionName.include}
              placeholder="include：每行一个版本名"
              onChange={(next) => patchVersionName({ include: next })}
            />
            <MultilineListInput
              value={versionName.exclude}
              placeholder="exclude：每行一个版本名"
              onChange={(next) => patchVersionName({ exclude: next })}
            />
          </label>
          <label className="copy-rule-panel-field">
            <span>versionName.pattern（正则）</span>
            <input
              type="text"
              value={versionName.pattern ?? ""}
              placeholder="例如 ^8\\."
              onChange={(event) => patchVersionName({ pattern: event.target.value })}
            />
          </label>
        </div>
      </details>
      ) : null}
      {showGroupOnly ? (
        <div className="copy-rule-panel-field-grid">
          <label className="copy-rule-panel-field">
            <span>作用域引用 scopeKeys</span>
            <NumberListInput
              value={value.scopeKeys}
              placeholder="引用其它规则组的 key，逗号分隔"
              onChange={(next) => onChange({ scopeKeys: next })}
            />
            <small>将目标规则组的所有规则加入当前组作用域；空 = 不写。独立应用草稿若引用不存在的组会阻止复制。</small>
          </label>
          {scope === "app" ? (
          <label className="copy-rule-panel-field">
            <span>忽略全局匹配 ignoreGlobalGroupMatch</span>
            <select
              value={value.ignoreGlobalGroupMatch === true ? "on" : ""}
              onChange={(event) =>
                onChange({
                  ignoreGlobalGroupMatch: event.target.value === "on" ? true : undefined,
                })
              }
            >
              <option value="">不设置</option>
              <option value="on">true（阻止匹配同名全局规则组）</option>
            </select>
          </label>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** 毫秒字段：界面按「秒」输入，写回 ×1000；空 / 0 / 非法值 = 不写。 */
function SecondsField({
  fieldKey,
  hint,
  ms,
  onChangeMs,
}: {
  fieldKey: string;
  hint: string;
  ms: number | null;
  onChangeMs: (ms: number | null) => void;
}) {
  const seconds = ms === null ? null : ms / 1000;
  return (
    <label className="copy-rule-panel-field" title={fieldDescription(fieldKey)}>
      <span>
        {fieldLabel(fieldKey)} {fieldKey}（秒）
      </span>
      <div className="copy-rule-panel-field-inline">
        <NumberTextInput
          value={seconds}
          min={0}
          step={0.5}
          placeholder="不写"
          onChange={(value) => {
            if (value === null || !Number.isFinite(value) || value <= 0) {
              onChangeMs(null);
              return;
            }
            onChangeMs(Math.round(value * 1000));
          }}
        />
        <span className="copy-rule-panel-unit">秒</span>
      </div>
      <small>{hint}</small>
    </label>
  );
}

/** activityIds：逗号 / 换行分隔的文本 → 字符串数组；空 = 不写。 */
function ActivityIdsField({
  value,
  onChange,
}: {
  value: string[] | undefined;
  onChange: (ids: string[]) => void;
}) {
  const joined = (value ?? []).join(", ");
  const [text, setText] = useState(joined);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(joined);
  }, [focused, joined]);

  return (
    <textarea
      rows={2}
      value={text}
      placeholder="com.example/.MainActivity, .SettingActivity"
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setText(joined);
      }}
      onChange={(event) => {
        const raw = event.target.value;
        setText(raw);
        onChange(parseIdList(raw));
      }}
    />
  );
}

interface NodeSearchEntry {
  node: NormalizedSnapshotNode;
  search: string;
  idText: string;
}

function buildNodeSearchEntries(snapshot: ParsedGkdSnapshot): NodeSearchEntry[] {
  return snapshot.nodes.map((node) => ({
    node,
    search: nodeSearchText(node),
    idText: "#" + node.id,
  }));
}

function filterNodeEntries(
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

interface NodeConstraintFieldProps {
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

function NodeConstraintField({
  title,
  snapshot,
  entries,
  selectedIds,
  query,
  onQueryChange,
  searchLabel,
  addLabel,
  removeLabelPrefix,
  hint,
  leadingControl,
  onAdd,
  onRemove,
}: NodeConstraintFieldProps) {
  const matches = filterNodeEntries(entries, query, selectedIds);
  return (
    <div className="copy-rule-panel-field copy-rule-panel-guard">
      <span>{title}</span>
      {leadingControl}
      <input
        aria-label={searchLabel}
        className="copy-rule-panel-guard-search"
        placeholder="搜索 ID / vid / text / 类名"
        type="search"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
      />
      <select
        value=""
        onChange={(event) => {
          const id = Number(event.target.value);
          if (!Number.isInteger(id) || selectedIds.includes(id)) return;
          onAdd(id);
        }}
      >
        <option value="">{addLabel}</option>
        {matches.nodes.map((node) => (
          <option key={node.id} value={node.id} data-search={nodeSearchText(node)}>
            {"#" + node.id + " " + nodeLabelText(node)}
          </option>
        ))}
      </select>
      {matches.total > GUARD_OPTION_LIMIT ? (
        <small>
          匹配 {matches.total} 个节点，仅显示前 {GUARD_OPTION_LIMIT} 个；继续输入关键词缩小范围。
        </small>
      ) : null}
      {selectedIds.length > 0 ? (
        <div className="copy-rule-panel-guard-list">
          {selectedIds.map((nodeId) => {
            const node = snapshot.nodeById.get(nodeId);
            return (
              <span className="copy-rule-panel-guard-chip" key={nodeId}>
                {"#" + nodeId + " " + (node ? nodeLabelText(node) : "节点不存在")}
                <button
                  type="button"
                  aria-label={removeLabelPrefix + " #" + nodeId}
                  onClick={() => onRemove(nodeId)}
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      ) : null}
      <small>{hint}</small>
    </div>
  );
}

interface StepEditorProps {
  step: ComposeStep;
  index: number;
  snapshot: ParsedGkdSnapshot;
  issues: string[];
  onChange: (patch: Partial<ComposeStep>) => void;
  scope: ComposeRuleScope;
  onScopeValidityChange?: (valid: boolean) => void;
}

function StepEditor({
  step, index, snapshot, issues, onChange, scope, onScopeValidityChange,
}: StepEditorProps) {
  const [guardQuery, setGuardQuery] = useState("");
  const [excludeQuery, setExcludeQuery] = useState("");
  const nodeSearchEntries = useMemo(
    () => buildNodeSearchEntries(snapshot),
    [snapshot],
  );
  const actionCapability = getGkdAction(step.action);
  const formCapability = GKD_TEXT_FORMS.find((item) => item.value === step.selectorForm);
  const contextOption = CONTEXT_MODE_OPTIONS.find((item) => item.value === step.contextMode);
  const swipe: ComposeSwipeInput =
    step.swipeArg ?? { direction: "up", distancePercent: 60, duration: 300 };
  const pickedNode = step.nodeId !== null ? snapshot.nodeById.get(step.nodeId) ?? null : null;
  const pickedPrimary = pickedNode ? pickPrimaryAttr(pickedNode) : null;
  const textTemplate =
    pickedPrimary && (pickedPrimary.attr === "text" || pickedPrimary.attr === "desc")
      ? analyzeTextTemplate(pickedPrimary.value)
      : null;
  const autoTextValue =
    pickedPrimary && (pickedPrimary.attr === "text" || pickedPrimary.attr === "desc")
      ? deriveFormValue(pickedPrimary.value, step.selectorForm)
      : null;
  const hasTextAttr = Boolean(
    pickedPrimary && (pickedPrimary.attr === "text" || pickedPrimary.attr === "desc"),
  );
  const selectorPreview = pickedNode
    ? buildComposeMatches({
        snapshot,
        node: pickedNode,
        form: step.selectorForm,
        contextMode: step.contextMode,
        contextNodeId: step.contextNodeId ?? null,
        textValueOverrides: {
          value: step.textValueOverride ?? null,
          prefix: step.textPrefixOverride ?? null,
          suffix: step.textSuffixOverride ?? null,
        },
      })
    : null;
  const guardNodeIds = step.guardNodeIds ?? [];
  const excludeNodeIds = step.excludeNodeIds ?? [];
  const guardPreviewMatches = guardNodeIds.flatMap((guardId) => {
    const guardNode = snapshot.nodeById.get(guardId);
    if (!guardNode) return [];
    return buildComposeMatches({
      snapshot,
      node: guardNode,
      form: "full",
      contextMode: "target",
    }).matches;
  });
  const previewMatches = [...guardPreviewMatches, ...(selectorPreview?.matches ?? [])];

  function updateSwipe(patch: Partial<ComposeSwipeInput>) {
    onChange({ swipeArg: { ...swipe, ...patch }, swipeArgOverride: null });
  }

  function changeAction(nextAction: GkdActionName) {
    if (nextAction === "swipe") {
      if (step.swipeArg || step.swipeArgOverride) {
        onChange({ action: nextAction });
      } else {
        onChange({
          action: nextAction,
          swipeArg: { direction: "up", distancePercent: 60, duration: 300 },
        });
      }
      return;
    }
    // 保留滑动草稿，切回 swipe 时可继续使用；非滑动装配时会忽略它。
    onChange({ action: nextAction });
  }

  const fastQueryValue =
    step.fastQuery === null || step.fastQuery === undefined ? "" : step.fastQuery ? "on" : "off";
  const matchRootValue = step.matchRoot === true ? "on" : "";

  return (
    <div className="copy-rule-panel-editor">
      <div className="copy-rule-panel-field-grid">
        <label className="copy-rule-panel-field">
          <span>步骤名称 name</span>
          <input
            value={step.ruleName ?? ""}
            placeholder={step.nodeLabel ?? "步骤 " + (index + 1)}
            onChange={(event) => onChange({ ruleName: event.target.value })}
          />
        </label>
        <label className="copy-rule-panel-field">
          <span>动作 action</span>
          <select
            value={step.action}
            onChange={(event) => changeAction(event.target.value as GkdActionName)}
          >
            {GKD_ACTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}（{item.value}）
              </option>
            ))}
          </select>
        </label>
      </div>
      {actionCapability ? <p className="copy-rule-panel-note">{actionCapability.description}</p> : null}

      {step.nodeId === null ? (
        <label className="copy-rule-panel-field">
          <span>根节点选择器（返回步骤，可编辑）</span>
          <input
            value={step.returnSelector ?? ""}
            placeholder="[parent=null]（自动匹配根节点）"
            onChange={(event) => onChange({ returnSelector: event.target.value })}
          />
          <small>
            根节点 = 快照节点树最顶层的节点（通常是 #0）。默认已自动用官方 [parent=null]，
            不需要手动找；高级用户可改成具体根节点选择器。
          </small>
        </label>
      ) : null}

      {step.nodeId !== null ? (
        <label className="copy-rule-panel-field copy-rule-panel-selector-edit">
          <span className="copy-rule-panel-field-title">
            当前步骤选择器（可编辑）
            <button
              type="button"
              className="copy-rule-panel-link"
              onClick={() => onChange({ selectorOverride: null, matchesOverride: null })}
            >
              恢复自动
            </button>
          </span>
          <textarea
            rows={2}
            value={step.selectorOverride ?? selectorPreview?.matches.join("\n") ?? ""}
            placeholder={'官方选择器，例如 Button[text="确定"]；多行表示多个条件'}
            onChange={(event) =>
              onChange({
                selectorOverride: event.target.value,
                matchesOverride: null,
              })
            }
          />
          <small>
            选定节点后会自动填入当前选择器，可直接改或粘贴；留空会提示错误，点「恢复自动」按上方表单重新生成。
          </small>
        </label>
      ) : null}

      {step.action === "swipe" ? (
        <div className="copy-rule-panel-field-grid">
          <label className="copy-rule-panel-field">
            <span>滑动方向</span>
            <select
              value={swipe.direction}
              onChange={(event) =>
                updateSwipe({ direction: event.target.value as ComposeSwipeDirection })
              }
            >
              {SWIPE_DIRECTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="copy-rule-panel-field">
            <span>滑动距离 {swipe.distancePercent}%</span>
            <input
              type="range"
              min={5}
              max={100}
              step={5}
              value={swipe.distancePercent}
              onChange={(event) => updateSwipe({ distancePercent: Number(event.target.value) })}
            />
            <small>相对节点高度 / 宽度的比例</small>
          </label>
          <label className="copy-rule-panel-field">
            <span>滑动时长 duration（毫秒）</span>
            <NumberTextInput
              value={swipe.duration}
              min={1}
              max={5000}
              step={50}
              inputMode="numeric"
              onChange={(value) =>
                updateSwipe({ duration: value === null ? 300 : Math.max(1, Math.round(value)) })
              }
            />
            <small>必填，写进 step.swipeArg.duration</small>
          </label>
        </div>
      ) : null}

      <label className="copy-rule-panel-field copy-rule-panel-field-wide">
        <span>额外任一命中 anyMatches（每行一个官方选择器）</span>
        <MultilineListInput
          value={step.anyMatches ?? undefined}
          placeholder="可选；留空不写，任一选择器命中即可参与本规则"
          onChange={(next) => onChange({ anyMatches: next ?? null })}
        />
        <small>与 matches 同时存在时，matches 仍决定点击目标；语法错误会在下方校验中阻止复制。</small>
      </label>

      {actionCapability?.supportsPosition ? (
        <PositionEditor
          snapshot={snapshot}
          node={pickedNode}
          value={step.position}
          onChange={(position) => onChange({ position })}
        />
      ) : null}

      {textTemplate?.hasVariable ? (
        <div className="copy-rule-panel-text-template">
          <p className="copy-rule-panel-note">
            检测到动态数字/时间（{textTemplate.variableCount} 处）。建议用「仅开头 / 仅结尾 / 变量正则 / 前后缀组合」，避免把倒计时写死。
          </p>
          <div className="copy-rule-panel-text-template-actions">
            {textTemplate.prefix ? (
              <button type="button" onClick={() => onChange({ selectorForm: "startsWith", matchesOverride: null })}>
                用前缀「{textTemplate.prefix.slice(0, 8)}」
              </button>
            ) : null}
            {textTemplate.suffix ? (
              <button type="button" onClick={() => onChange({ selectorForm: "endsWith", matchesOverride: null })}>
                用后缀「{textTemplate.suffix.slice(0, 8)}」
              </button>
            ) : null}
            {textTemplate.prefix && textTemplate.suffix ? (
              <button type="button" onClick={() => onChange({ selectorForm: "prefixSuffix", matchesOverride: null })}>
                用前后缀组合
              </button>
            ) : null}
            {textTemplate.regex ? (
              <button type="button" onClick={() => onChange({ selectorForm: "regex", matchesOverride: null })}>
                用变量正则
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="copy-rule-panel-field-grid">
        <label className="copy-rule-panel-field">
          <span>文本匹配</span>
          <select
            value={step.selectorForm}
            onChange={(event) =>
              onChange({
                selectorForm: event.target.value as SelectorTextForm,
                matchesOverride: null,
                textValueOverride: null,
                textPrefixOverride: null,
                textSuffixOverride: null,
              })
            }
          >
            {GKD_TEXT_FORMS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}（{item.operator}）{item.advanced ? " · 高级" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="copy-rule-panel-field">
          <span>上下文</span>
          <select
            value={step.contextMode}
            onChange={(event) =>
              onChange({
                contextMode: event.target.value as ComposeContextMode,
                matchesOverride: null,
              })
            }
          >
            {CONTEXT_MODE_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {formCapability ? <p className="copy-rule-panel-note">{formCapability.description}</p> : null}
      {hasTextAttr ? (
        step.selectorForm === "prefixSuffix" ? (
          <div className="copy-rule-panel-field-grid">
            <label className="copy-rule-panel-field">
              <span>自定义前缀（可删减）</span>
              <input
                value={step.textPrefixOverride ?? ""}
                placeholder={`自动：${textTemplate?.prefix ?? "无稳定前缀"}`}
                onChange={(event) => onChange({ textPrefixOverride: event.target.value, matchesOverride: null })}
              />
            </label>
            <label className="copy-rule-panel-field">
              <span>自定义后缀（可删减）</span>
              <input
                value={step.textSuffixOverride ?? ""}
                placeholder={`自动：${textTemplate?.suffix ?? "无稳定后缀"}`}
                onChange={(event) => onChange({ textSuffixOverride: event.target.value, matchesOverride: null })}
              />
            </label>
          </div>
        ) : (
          <label className="copy-rule-panel-field copy-rule-panel-text-value">
            <span>{formCapability?.label ?? "文本"}值（可编辑）</span>
            <input
              value={step.textValueOverride ?? ""}
              placeholder={`自动：${autoTextValue ?? "无，请手动输入"}`}
              onChange={(event) => onChange({ textValueOverride: event.target.value, matchesOverride: null })}
            />
            <small>
              留空 = 自动推导为「{autoTextValue ?? "无"}」；可手动删减成更短、更稳定的文本或正则。
            </small>
          </label>
        )
      ) : null}
      {previewMatches.length > 0 ? (
        <div className="copy-rule-panel-selector-preview">
          <span>将生成（约束在前，点击目标在最后）</span>
          <code>{previewMatches.join(" / ") || "—"}</code>
        </div>
      ) : null}


      {contextOption ? <p className="copy-rule-panel-note">{contextOption.hint}</p> : null}

      {step.contextMode !== "target" ? (
        <label className="copy-rule-panel-field">
          <span>上下文节点 contextNodeId</span>
          <select
            value={step.contextNodeId ?? ""}
            onChange={(event) =>
              onChange({
                contextNodeId: event.target.value === "" ? null : Number(event.target.value),
                matchesOverride: null,
              })
            }
          >
            <option value="">选择上下文节点…</option>
            {snapshot.nodes.map((node) => (
              <option key={node.id} value={node.id} data-search={nodeSearchText(node)}>
                {"#" + node.id + " " + nodeLabelText(node)}
              </option>
            ))}
          </select>
          <small>非「仅目标」时才生效；无法形成合法关系时会降级成 matches 链并给出提示。</small>
        </label>
      ) : null}

      <NodeConstraintField
        title="节点约束（必须同时存在才执行）"
        snapshot={snapshot}
        entries={nodeSearchEntries}
        selectedIds={guardNodeIds}
        query={guardQuery}
        onQueryChange={setGuardQuery}
        searchLabel="搜索约束节点"
        addLabel="添加条件节点…"
        removeLabelPrefix="移除约束节点"
        hint={
          <>
            例：选「取消」作为约束，再点「确定」作为目标，就只有取消存在时才会点击确定；
            GKD 的 matches 要求所有选择器都匹配，点击最后一条的目标节点。
          </>
        }
        onAdd={(id) =>
          onChange({
            guardNodeIds: [...guardNodeIds, id],
            matchesOverride: null,
            fastQuery: null,
          })
        }
        onRemove={(id) =>
          onChange({
            guardNodeIds: guardNodeIds.filter((item) => item !== id),
            matchesOverride: null,
          })
        }
      />

      <NodeConstraintField
        title="排除节点（存在则不执行）"
        snapshot={snapshot}
        entries={nodeSearchEntries}
        selectedIds={excludeNodeIds}
        query={excludeQuery}
        onQueryChange={setExcludeQuery}
        searchLabel="搜索排除节点"
        addLabel="添加排除节点…"
        removeLabelPrefix="移除排除节点"
        leadingControl={
          <select
            value={step.excludeMode ?? "any"}
            onChange={(event) =>
              onChange({
                excludeMode: event.target.value as "any" | "all",
                matchesOverride: null,
              })
            }
          >
            <option value="any">任意一个存在就停止（excludeMatches）</option>
            <option value="all">全部存在才停止（excludeAllMatches）</option>
          </select>
        }
        hint={
          <>
            官方 excludeMatches：选中的节点任意一个存在，整条规则都不执行。
            例：选「取消」作为排除节点，就变成“取消存在时不要点确定”。
          </>
        }
        onAdd={(id) =>
          onChange({
            excludeNodeIds: [...excludeNodeIds, id],
            matchesOverride: null,
            fastQuery: null,
          })
        }
        onRemove={(id) =>
          onChange({
            excludeNodeIds: excludeNodeIds.filter((item) => item !== id),
            matchesOverride: null,
          })
        }
      />

      {issues.length > 0 ? (
        <div className="copy-rule-panel-step-issues" role="status">
          <AlertTriangle size={14} aria-hidden="true" />
          <ul>
            {issues.map((issue, issueIndex) => (
              <li key={issueIndex}>{issue}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <fieldset className="copy-rule-panel-exec">
        <legend>执行参数（第 {index + 1} 步）</legend>
        <div className="copy-rule-panel-field-grid">
          <SecondsField
            fieldKey="actionDelay"
            ms={step.actionDelay ?? null}
            onChangeMs={(value) => onChange({ actionDelay: value })}
            hint="秒；0 或留空不写"
          />
          <SecondsField
            fieldKey="matchTime"
            ms={step.matchTime ?? null}
            onChangeMs={(value) => onChange({ matchTime: value })}
            hint="秒；超过后本规则休眠"
          />
          <SecondsField
            fieldKey="actionCd"
            ms={step.actionCd ?? null}
            onChangeMs={(value) => onChange({ actionCd: value })}
            hint="秒；留空使用默认 1000ms"
          />
          <label className="copy-rule-panel-field" title={fieldDescription("actionMaximum")}>
            <span>
              {fieldLabel("actionMaximum")} actionMaximum
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="不写"
              value={step.actionMaximum ?? ""}
              onChange={(event) => {
                const raw = event.target.value;
                if (!raw.trim()) {
                  onChange({ actionMaximum: null });
                  return;
                }
                const value = Number(raw);
                onChange({
                  actionMaximum: Number.isFinite(value) && value >= 1 ? Math.round(value) : null,
                });
              }}
            />
            <small>正整数；留空 = 不写</small>
          </label>
          <label className="copy-rule-panel-field" title={fieldDescription("resetMatch")}>
            <span>
              {fieldLabel("resetMatch")} resetMatch
            </span>
            <select
              value={step.resetMatch ?? ""}
              onChange={(event) =>
                onChange({ resetMatch: event.target.value as ComposeStep["resetMatch"] })
              }
            >
              <option value="">不设置（GKD 默认 activity）</option>
              <option value="app">app（重新进入应用时重置）</option>
              <option value="activity">activity（Activity 刷新时重置）</option>
              <option value="match">match（从“不匹配”切到“匹配”时重置）</option>
            </select>
            <small>
              官方 resetMatch 只有 app / activity / match 三种；“不设置”等于默认 activity。
              actionMaximum / matchTime 达到上限后，只有 resetMatch 条件满足才会唤醒规则。
            </small>
          </label>
          {scope === "app" ? (
            <>
              <label
                className="copy-rule-panel-field copy-rule-panel-field-wide"
                title={fieldDescription("activityIds")}
              >
                <span>
                  {fieldLabel("activityIds")} activityIds
                </span>
                <ActivityIdsField
                  value={step.activityIds}
                  onChange={(ids) => onChange({ activityIds: ids })}
                />
                <small>逗号或换行分隔；以 . 开头等价 appId + '.'；留空 = 所有界面</small>
              </label>
              <label className="copy-rule-panel-field copy-rule-panel-field-wide">
                <span>排除界面 excludeActivityIds</span>
                <ActivityIdsField
                  value={step.excludeActivityIds}
                  onChange={(ids) => onChange({ excludeActivityIds: ids })}
                />
                <small>命中任一前缀时排除本规则；优先级高于 activityIds，留空 = 不排除</small>
              </label>
            </>
          ) : null}
          <label className="copy-rule-panel-field" title={fieldDescription("fastQuery")}>
            <span>
              {fieldLabel("fastQuery")} fastQuery
            </span>
            <select
              value={fastQueryValue}
              onChange={(event) => {
                const value = event.target.value;
                onChange({ fastQuery: value === "" ? null : value === "on" });
              }}
            >
              <option value="">自动（满足格式时开启）</option>
              <option value="on">开</option>
              <option value="off">关</option>
            </select>
          </label>
          <label className="copy-rule-panel-field" title={fieldDescription("matchRoot")}>
            <span>
              {fieldLabel("matchRoot")} matchRoot
            </span>
            <select
              value={matchRootValue}
              onChange={(event) =>
                onChange({ matchRoot: event.target.value === "on" ? true : null })
              }
            >
              <option value="">自动（不写入）</option>
              <option value="on">开</option>
            </select>
          </label>
        </div>

        {scope === "global" ? (
          <div className="copy-rule-panel-global-rule-scope">
            <div className="copy-rule-panel-field-title">全局规则级作用域（留空继承全局组）</div>
            <GlobalScopeFields
              idPrefix={`step-${step.id}`}
              value={{
                matchAnyApp: step.matchAnyApp ?? undefined,
                matchLauncher: step.matchLauncher ?? undefined,
                matchSystemApp: step.matchSystemApp ?? undefined,
                apps: step.apps ?? undefined,
              }}
              onChange={(patch) => onChange(patch)}
              onValidityChange={onScopeValidityChange}
            />
          </div>
        ) : null}
        <details className="copy-rule-panel-advanced">
          <summary>高级控制字段（优先级 / 版本 / 排除快照，折叠）</summary>
          <p>这些字段直接写入当前步骤规则；留空不会生成对应 JSON 键。</p>
          <AdvancedControlFields
            value={step}
            onChange={onChange}
            idPrefix={`step-${step.id}`}
            scope={scope}
          />
        </details>
      </fieldset>
    </div>
  );
}

export function CopyRulePanel({
  snapshot,
  initialSteps,
  groupName,
  baseNote,
  onClose,
  onCopy,
  onStartTest,
}: CopyRulePanelProps) {
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const headerDragYRef = useRef<number | null>(null);
  const { panelRef, panelStyle, dragging, handleProps } = useSheetResize<HTMLDivElement>(
    true,
    80,
    { initialRatio: 0.92, collapseBelow: 150, onCollapse: onClose },
  );
  const [entered, setEntered] = useState(true);
  const [steps, setSteps] = useState<ComposeStep[]>(() => initialSteps.map((step) => ({ ...step })));

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setEntered(true));
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  // 背景滚动锁统一由 ModalLayer 管理，避免多层弹窗各自保存/还原造成死锁。
  const [expandedId, setExpandedId] = useState<string | null>(() => initialSteps[0]?.id ?? null);
  const [pickerMode, setPickerMode] = useState<"list" | "canvas">("list");
  const [query, setQuery] = useState("");
  const [scenario, setScenario] = useState("");
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [groupNameEdited, setGroupNameEdited] = useState(false);
  const [groupDesc, setGroupDesc] = useState("");
  const [groupDescEdited, setGroupDescEdited] = useState(false);
  const [groupAdvanced, setGroupAdvanced] = useState<AdvancedControlValues>({});
  const [ruleScope, setRuleScope] = useState<ComposeRuleScope>("app");
  const [globalScope, setGlobalScope] = useState<GlobalScopeValues>({});
  const [globalDisableIfAppGroupMatch, setGlobalDisableIfAppGroupMatch] = useState("");
  const [scopeValidity, setScopeValidity] = useState<Record<string, boolean>>({});
  const [snapshotUrlsText, setSnapshotUrlsText] = useState(() =>
    readComposeText(COMPOSE_SNAPSHOT_URLS_KEY),
  );
  const [exampleUrlsText, setExampleUrlsText] = useState(() =>
    readComposeText(COMPOSE_EXAMPLE_URLS_KEY),
  );
  const [addStatus, setAddStatus] = useState("");
  const [triggerPickerOpen, setTriggerPickerOpen] = useState(false);
  const [triggerQuery, setTriggerQuery] = useState("");
  const [triggerNodeId, setTriggerNodeId] = useState<number | null>(null);
  const [triggerActivityText, setTriggerActivityText] = useState("");
  const [triggerSelectorText, setTriggerSelectorText] = useState("");
  const [pickStatus, setPickStatus] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copying" | "ok" | "fail">("idle");
  const [outputDepth, setOutputDepth] = useState<RuleOutputDepth>("app");
  const lastCopyPointerRef = useRef(0);
  const [showJson, setShowJson] = useState(false);
  const idCounter = useRef(0);

  const autoNaming = useMemo(() => {
    const base = groupName.trim() || "规则组";
    const step = steps[0];
    if (!step) {
      return { name: `${base} 自动规则`, desc: "自动规则" };
    }
    const action = step.action ?? "click";
    const verb =
      action === "back"
        ? "自动返回"
        : action === "swipe"
          ? "自动滑动"
          : action === "none"
            ? "仅匹配"
            : action.startsWith("longClick")
              ? "自动长按"
              : "自动点击";
    // 名称/描述跟着“选中的节点/选择器目标”走；没有文本时退回候选名。
    const rawTarget = (step.nodeLabel ?? "").split("\n")[0].trim();
    const target =
      rawTarget && !rawTarget.startsWith("#") ? rawTarget : (step.ruleName ?? "").trim();
    const shortTarget = target.length > 16 ? target.slice(0, 16) + "…" : target;
    const formLabel = GKD_TEXT_FORMS.find((item) => item.value === step.selectorForm)?.label;
    const selectorHint = formLabel && formLabel !== "完整" ? `（${formLabel}）` : "";
    // 名称只放分类（如「开屏广告」「功能类」），后面的行为描述全部放 desc。
    return {
      name: base,
      desc: `${verb}${shortTarget ? `[${shortTarget}]` : ""}${selectorHint}`,
    };
  }, [groupName, steps]);
  const autoGroupName = autoNaming.name;
  const autoGroupDesc = autoNaming.desc;

  useEffect(() => {
    if (!groupNameEdited) setGroupNameDraft(autoGroupName);
  }, [autoGroupName, groupNameEdited]);

  useEffect(() => {
    if (!groupDescEdited) setGroupDesc(autoGroupDesc);
  }, [autoGroupDesc, groupDescEdited]);

  const effectiveGroupName = groupNameEdited ? groupNameDraft : autoGroupName;

  const result = useMemo(
    () =>
      (ruleScope === "global" ? composeGlobalRuleGroup : composeAppRuleDraft)({
        snapshot,
        steps,
        scope: ruleScope,
        group: {
          name: effectiveGroupName,
          desc: groupDesc,
          ...groupAdvanced,
          ...(ruleScope === "global"
            ? {
                ...globalScope,
                ...(globalDisableIfAppGroupMatch.trim()
                  ? { disableIfAppGroupMatch: globalDisableIfAppGroupMatch.trim() }
                  : {}),
              }
            : {}),
          snapshotUrls: parseUrlText(snapshotUrlsText),
          exampleUrls: parseUrlText(exampleUrlsText),
        },
      }),
    [
      snapshot, steps, effectiveGroupName, groupDesc, groupAdvanced,
      snapshotUrlsText, exampleUrlsText, ruleScope, globalScope, globalDisableIfAppGroupMatch,
    ],
  );
  const outputText = useMemo(
    () => {
      if (!result.json5) return "";
      if (ruleScope === "global" && result.globalGroup) {
        return stringifyGlobalRuleOutput(result.globalGroup, outputDepth);
      }
      return result.draft ? stringifyRuleOutput(result.draft, outputDepth) : "";
    },
    [result.draft, result.globalGroup, result.json5, outputDepth, ruleScope],
  );

  const stepResultById = useMemo(
    () => new Map(result.steps.map((stepResult) => [stepResult.stepId, stepResult])),
    [result],
  );

  const visibleNodes = useMemo(
    () =>
      snapshot.nodes.filter(
        (node) => node.attr.visibleToUser && node.attr.width > 0 && node.attr.height > 0,
      ),
    [snapshot],
  );

  const triggerCandidates = useMemo(() => {
    const keyword = triggerQuery.trim().toLowerCase();
    return snapshot.nodes
      .filter((node) => {
        if (!node.attr.clickable) return false;
        if (!node.attr.visibleToUser || node.attr.width <= 0 || node.attr.height <= 0) return false;
        if (!keyword) return true;
        return [node.attr.text, node.attr.desc, node.attr.vid, node.attr.id, node.attr.name]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(keyword));
      })
      .slice(0, 200);
  }, [snapshot, triggerQuery]);

  const filteredNodes = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return visibleNodes;
    return visibleNodes.filter((node) => nodeSearchText(node).includes(keyword));
  }, [visibleNodes, query]);

  const shownNodes = filteredNodes.slice(0, NODE_LIST_LIMIT);

  const selectedNodeIds = useMemo(
    () => new Set(steps.map((step) => step.nodeId).filter((id): id is number => id !== null)),
    [steps],
  );

  const previewIssues = useMemo(() => {
    const issues = [...result.issues];
    result.steps.forEach((stepResult, index) => {
      stepResult.issues.forEach((issue) => issues.push("第 " + (index + 1) + " 步：" + issue));
    });
    return [...new Set(issues)];
  }, [result]);

  const hasEmptyRule = result.steps.some((stepResult) => !stepResult.rule);
  const hasUnsatisfied = result.steps.some(
    (stepResult) =>
      Boolean(stepResult.validation?.status) && stepResult.validation?.status !== "satisfied",
  );
  const hasDraft = ruleScope === "global"
    ? Boolean(result.globalGroup)
    : Boolean(result.draft);
  const globalScopeValid = ruleScope !== "global" ||
    Object.values(scopeValidity).every(Boolean);
  const copyDisabled =
    !hasDraft ||
    !outputText.trim() ||
    !globalScopeValid ||
    steps.length === 0 ||
    hasEmptyRule ||
    hasUnsatisfied ||
    copyState === "copying";
  const copyBlockReason = !hasDraft
    ? "没有可用步骤，无法生成规则"
    : !globalScopeValid
      ? "全局 apps 文本有错误，请先修正或恢复"
    : !outputText.trim()
      ? "规则未通过字段校验，暂时不能复制"
      : hasEmptyRule
        ? "有步骤无法生成选择器，请先修正"
        : hasUnsatisfied
          ? "有步骤在当前快照未满足验证，请先修正"
          : "";
  const draftForTest = ruleScope === "app" && result.json5 ? result.draft : null;

  useEffect(() => {
    setCopyState("idle");
  }, [outputText]);

  function nextStepId(): string {
    idCounter.current += 1;
    return "crp-step-" + idCounter.current + "-" + Math.random().toString(36).slice(2, 6);
  }

  function patchStep(id: string, patch: Partial<ComposeStep>) {
    setSteps((prev) => {
      const next = prev.map((step) => (step.id === id ? { ...step, ...patch } : step));
      const target = next.find((step) => step.id === id);
      if (target) saveComposeDefaults(target);
      return next;
    });
  }

  function scrollStepIntoView(stepId: string): void {
    window.setTimeout(() => {
      document
        .querySelector(`[data-step-id="${stepId}"]`)
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 0);
  }

  function openTriggerPicker(): void {
    setTriggerPickerOpen(true);
    setTriggerQuery("");
    setTriggerNodeId(null);
    setTriggerActivityText(snapshot.activityId ?? "");
    setTriggerSelectorText("");
  }

  function parseActivityIds(text: string): string[] {
    return [...new Set(
      text
        .split(/[\s,，]+/g)
        .map((item) => item.trim())
        .filter(Boolean),
    )];
  }

  function addTriggerFromPicker(): void {
    if (triggerNodeId === null) return;
    const created = createComposeStep(snapshot, triggerNodeId, nextStepId());
    if (!created) {
      setAddStatus("该节点已不在快照里，无法添加触发");
      return;
    }
    const step = applyComposeDefaults(created);
    const ids = parseActivityIds(triggerActivityText);
    step.activityIds = ids.length > 0 ? ids : snapshot.activityId ? [snapshot.activityId] : [];
    const customSelector = triggerSelectorText.trim();
    if (customSelector) step.selectorOverride = customSelector;
    setSteps((prev) => [...prev, step]);
    setExpandedId(step.id);
    setTriggerPickerOpen(false);
    setAddStatus("已添加第 " + (steps.length + 1) + " 步：" + (step.nodeLabel ?? "#" + step.nodeId));
    scrollStepIntoView(step.id);
  }

  function addNodeStep(node: NormalizedSnapshotNode) {
    const created = createComposeStep(snapshot, node.id, nextStepId());
    const step = created ? applyComposeDefaults(created) : null;
    if (!step) {
      setAddStatus("该节点已不在快照里，无法生成步骤");
      return;
    }
    setSteps((prev) => [...prev, step]);
    setExpandedId(step.id);
    setAddStatus("已添加第 " + (steps.length + 1) + " 步：" + (step.nodeLabel ?? "#" + node.id));
    scrollStepIntoView(step.id);
  }

  function addBackStep() {
    const step = createBackStep(nextStepId());
    if (snapshot.activityId) step.activityIds = [snapshot.activityId];
    setSteps((prev) => [...prev, step]);
    setExpandedId(step.id);
    setAddStatus("已添加第 " + (steps.length + 1) + " 步：返回（根节点触发）");
  }

  function removeStep(id: string) {
    const index = steps.findIndex((step) => step.id === id);
    const next = steps.filter((step) => step.id !== id);
    setSteps(next);
    if (expandedId === id) {
      const fallback = next[Math.min(Math.max(index, 0), next.length - 1)];
      setExpandedId(fallback ? fallback.id : null);
    }
  }

  function moveStep(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setSteps(next);
  }

  function clearStepLimits(): void {
    setSteps((prev) =>
      prev.map((step) => ({
        ...step,
        matchTime: null,
        actionMaximum: null,
        resetMatch: "",
      })),
    );
  }

  function applyScenario(key: string) {
    const preset = SCENARIOS.find((item) => item.key === key);
    setScenario(preset ? preset.key : "");
    if (!preset) return;
    setSteps((prev) =>
      prev.map((step) => ({
        ...step,
        matchTime: preset.matchTime,
        actionMaximum: preset.actionMaximum,
        resetMatch: preset.resetMatch,
      })),
    );
    setAddStatus("已套用「" + preset.label + "」到 " + steps.length + " 个步骤");
  }

  function handleCanvasClick(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const point = {
      x: ((event.clientX - rect.left) / rect.width) * snapshot.screenWidth,
      y: ((event.clientY - rect.top) / rect.height) * snapshot.screenHeight,
    };
    const picked = pickNodeAtPoint(snapshot, point);
    if (!picked) {
      setPickStatus("该位置没有可命中的可见节点，试试点文字、图标或按钮中心");
      return;
    }
    addNodeStep(picked.pickedNode);
    setPickStatus(
      "命中 (" +
        Math.round(point.x) +
        ", " +
        Math.round(point.y) +
        ") → #" +
        picked.pickedNode.id +
        " " +
        nodeLabelText(picked.pickedNode),
    );
  }

  async function handleCopy() {
    if (copyDisabled) return;
    setCopyState("copying");
    try {
      const copied = await onCopy(outputText);
      setCopyState(copied ? "ok" : "fail");
      if (copied) {
        window.setTimeout(() => setCopyState("idle"), 1200);
      }
    } catch {
      setCopyState("fail");
      window.setTimeout(() => setCopyState("idle"), 2200);
    }
  }

  const widthBase = snapshot.screenWidth || 1;
  const heightBase = snapshot.screenHeight || 1;

  function renderStepItem(step: ComposeStep, index: number) {
    const expanded = expandedId === step.id;
    const stepResult = stepResultById.get(step.id);
    const hit = stepResult ? composeStepHitCount(stepResult) : null;
    const status = stepResult?.validation?.status;
    const action = getGkdAction(step.action);
    const label = step.nodeLabel ?? (step.nodeId === null ? "返回步骤" : "#" + step.nodeId);

    return (
      <li
        key={step.id}
        data-step-id={step.id}
        className={"copy-rule-panel-step" + (expanded ? " expanded" : "")}
      >
        <div className="copy-rule-panel-step-head">
          <button
            type="button"
            className="copy-rule-panel-step-toggle"
            aria-expanded={expanded}
            onClick={() => setExpandedId(expanded ? null : step.id)}
          >
            <span className="copy-rule-panel-step-index">{index + 1}</span>
            <span className="copy-rule-panel-step-main">
              <span className="copy-rule-panel-step-label">{label}</span>
              <span className="copy-rule-panel-step-meta">
                <span>{steps.length > 1 ? `key ${index + 1}` : "单条动作 · 无 rule key"}</span>
                <span>{action ? action.label + "（" + action.value + "）" : step.action}</span>
                <span>{hit === null ? "命中数未知" : "命中 " + hit}</span>
                {status ? (
                  <span className={"copy-rule-panel-status status-" + status}>
                    {VALIDATION_LABELS[status] ?? status}
                  </span>
                ) : null}
              </span>
            </span>
          </button>
          <div className="copy-rule-panel-step-tools">
            <button
              type="button"
              className="copy-rule-panel-icon-button"
              aria-label={"上移第 " + (index + 1) + " 步"}
              disabled={index === 0}
              onClick={() => moveStep(index, -1)}
            >
              <ArrowUp size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="copy-rule-panel-icon-button"
              aria-label={"下移第 " + (index + 1) + " 步"}
              disabled={index === steps.length - 1}
              onClick={() => moveStep(index, 1)}
            >
              <ArrowDown size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="copy-rule-panel-icon-button danger"
              aria-label={"删除第 " + (index + 1) + " 步"}
              onClick={() => removeStep(step.id)}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
        {expanded ? (
          <StepEditor
            step={step}
            index={index}
            snapshot={snapshot}
            issues={stepResult?.issues ?? []}
            onChange={(patch) => patchStep(step.id, patch)}
            scope={ruleScope}
            onScopeValidityChange={(valid) =>
              setScopeValidity((current) =>
                current[step.id] === valid ? current : { ...current, [step.id]: valid },
              )
            }
          />
        ) : null}
      </li>
    );
  }

  const footerStatus =
    copyState === "copying"
      ? "正在复制…"
      : copyState === "ok"
        ? "已复制到剪贴板"
        : copyState === "fail"
          ? "复制失败，请重试或展开 JSON5 手动复制"
          : copyBlockReason;

  return (
    <ModalLayer>
    <div className={"copy-rule-panel-backdrop" + (entered ? " is-open" : "")}>
      <div
        ref={panelRef}
        className={
          "copy-rule-panel" +
          (entered ? " is-open" : "") +
          (dragging ? " is-dragging" : "")
        }
        style={panelStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-rule-panel-title"
      >
        <div
          className="copy-rule-panel-handle"
          {...handleProps}
        />
        <header
          className="copy-rule-panel-head"
          onTouchStart={(event) => {
            headerDragYRef.current = event.touches[0]?.clientY ?? null;
          }}
          onTouchMove={(event) => {
            const start = headerDragYRef.current;
            const body = bodyScrollRef.current;
            const y = event.touches[0]?.clientY;
            if (start === null || y === undefined || !body) return;
            const delta = y - start;
            if (Math.abs(delta) > 1) body.scrollTop -= delta;
            headerDragYRef.current = y;
            event.preventDefault();
          }}
          onTouchEnd={() => {
            headerDragYRef.current = null;
          }}
        >
          <button
            type="button"
            className="copy-rule-panel-back"
            aria-label="返回"
            onClick={onClose}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <div className="copy-rule-panel-head-main">
            <h2 id="copy-rule-panel-title">
              {ruleScope === "global" ? "组装并复制全局规则" : "组装并复制规则"}
            </h2>
            <div className="copy-rule-panel-head-meta">
              <span className="copy-rule-panel-app">
                {snapshot.appInfo?.name ?? snapshot.appId}
              </span>
              <span className="copy-rule-panel-group">
                {ruleScope === "global" ? "全局规则组" : "规则组"}：{effectiveGroupName}（组 key 0）
              </span>
            </div>
            {baseNote ? <p className="copy-rule-panel-base-note">{baseNote}</p> : null}
            {snapshot.appId === APP_PACKAGE_NAME ? (
              <p className="copy-rule-panel-self-warning">
                当前快照是本应用自身（{APP_PACKAGE_NAME}），规则只会对本应用生效；
                要测试目标 App，请在目标页面抓快照。
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="copy-rule-panel-close"
            aria-label="关闭组装面板"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="copy-rule-panel-scenario">
          <label>
            <span>套用场景</span>
            <select
              value={scenario}
              aria-label="套用场景预设"
              onChange={(event) => applyScenario(event.target.value)}
            >
              <option value="">自定义（不套用）</option>
              {SCENARIOS.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <span className="copy-rule-panel-hint">
            只填匹配窗口 / 最多执行次数 / 重置方式，作用于全部 {steps.length} 步
          </span>
          <button
            type="button"
            className="copy-rule-panel-link"
            title="清空匹配窗口、最多执行次数和重置方式，让规则每次出现都能执行"
            onClick={clearStepLimits}
          >
            清空限制
          </button>
        </div>


        <div className="copy-rule-panel-body" ref={bodyScrollRef}>
        <section className="copy-rule-panel-section copy-rule-panel-scope" aria-label="规则类型">
          <div className="copy-rule-panel-section-head">
            <h3>规则类型</h3>
            <span className="copy-rule-panel-hint">
              {ruleScope === "global"
                ? "全局规则组：输出不带应用包名"
                : "应用规则：输出当前快照应用包名"}
            </span>
          </div>
          <div className="copy-rule-panel-tabs" role="tablist" aria-label="选择规则类型">
            <button
              type="button"
              role="tab"
              aria-selected={ruleScope === "app"}
              className={"copy-rule-panel-tab" + (ruleScope === "app" ? " active" : "")}
              onClick={() => {
                setRuleScope("app");
                setOutputDepth("app");
              }}
            >
              应用规则
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={ruleScope === "global"}
              className={"copy-rule-panel-tab" + (ruleScope === "global" ? " active" : "")}
              onClick={() => {
                setRuleScope("global");
                setOutputDepth("app");
              }}
            >
              全局规则
            </button>
          </div>
          {ruleScope === "global" ? (
            <>
              <p className="copy-rule-panel-hint">
                全局规则不含 activityIds / 版本过滤；选择器仍用当前快照静态验靶。
              </p>
              <div className="copy-rule-panel-field-title">全局组默认作用域</div>
              <GlobalScopeFields
                value={globalScope}
                onChange={(patch) =>
                  setGlobalScope((current) => ({ ...current, ...patch }))
                }
                idPrefix="global-group"
                onValidityChange={(valid) =>
                  setScopeValidity((current) =>
                    current.__group === valid ? current : { ...current, __group: valid },
                  )
                }
              />
              <label className="copy-rule-panel-field">
                <span><code>disableIfAppGroupMatch</code>（可选）</span>
                <input
                  type="text"
                  value={globalDisableIfAppGroupMatch}
                  placeholder="例如：应用内规则"
                  onChange={(event) => setGlobalDisableIfAppGroupMatch(event.target.value)}
                />
                <small>应用里存在以此开头且未忽略全局匹配的规则组时，本全局组不匹配该应用。</small>
              </label>
            </>
          ) : null}
        </section>
        <section className="copy-rule-panel-section copy-rule-panel-meta" aria-label="规则组信息">
          <div className="copy-rule-panel-section-head">
            <h3>规则组信息</h3>
            <span className="copy-rule-panel-hint">写入 desc / snapshotUrls</span>
          </div>
          <label className="copy-rule-panel-field">
            <span className="copy-rule-panel-field-title">
              规则组名称 name
              <button
                type="button"
                className="copy-rule-panel-link"
                onClick={() => {
                  setGroupNameEdited(false);
                  setGroupNameDraft(autoGroupName);
                }}
              >
                自动生成
              </button>
            </span>
            <input
              value={groupNameDraft}
              placeholder={autoGroupName}
              onChange={(event) => {
                // 用户一旦开始编辑（包括把内容删空），就不再自动回填。
                setGroupNameEdited(true);
                setGroupNameDraft(event.target.value);
              }}
            />
            <small>默认用分类名；可改成更具体的名称。</small>
          </label>
          <label className="copy-rule-panel-field">
            <span className="copy-rule-panel-field-title">
              规则组描述 desc
              <button
                type="button"
                className="copy-rule-panel-link"
                onClick={() => {
                  setGroupDescEdited(false);
                  setGroupDesc(autoGroupDesc);
                }}
              >
                自动生成
              </button>
            </span>
            <input
              value={groupDesc}
              placeholder={autoGroupDesc}
              onChange={(event) => {
                // 删到空也不能再被自动值覆盖，否则会出现“永远删不掉最后一个字”。
                setGroupDescEdited(true);
                setGroupDesc(event.target.value);
              }}
            />
            <small>默认自动生成；不喜欢可以直接改，改过之后不再自动覆盖。</small>
          </label>
          <label className="copy-rule-panel-field">
            <span>快照链接 snapshotUrls</span>
            <textarea
              rows={2}
              value={snapshotUrlsText}
              placeholder={"https://i.gkd.li/i/12345678\n每行一个链接"}
              onChange={(event) => {
                setSnapshotUrlsText(event.target.value);
                writeComposeText(COMPOSE_SNAPSHOT_URLS_KEY, event.target.value);
              }}
            />
            <small>填入后每条规则都会带 snapshotUrls，GKD 里可显示对应快照图片。</small>
          </label>
          <label className="copy-rule-panel-field">
            <span>运行示例 exampleUrls（可选）</span>
            <textarea
              rows={2}
              value={exampleUrlsText}
              placeholder={"https://.../demo.gif\n支持 jpg/png/webp/gif"}
              onChange={(event) => {
                setExampleUrlsText(event.target.value);
                writeComposeText(COMPOSE_EXAMPLE_URLS_KEY, event.target.value);
              }}
            />
          </label>
          <details className="copy-rule-panel-advanced">
            <summary>规则组级高级控制（优先级 / 版本 / 作用域，折叠）</summary>
            <p>这些字段写入规则组本身；留空不会生成对应 JSON 键。</p>
            <AdvancedControlFields
              value={groupAdvanced}
              onChange={(patch) =>
                setGroupAdvanced((current) => ({ ...current, ...patch }))
              }
              idPrefix="group"
              showGroupOnly
              scope={ruleScope}
            />
          </details>
        </section>

          <section className="copy-rule-panel-section" aria-label="步骤列表">
            <div className="copy-rule-panel-section-head">
              <h3>
                {steps.length > 1
                  ? `动作（规则 key 1–${steps.length}）`
                  : "动作（单条规则，自动省略 rule key）"}
                <span className="copy-rule-panel-count">{steps.length}</span>
              </h3>
              <span className="copy-rule-panel-hint">
                同一规则组里的多条 rule，按顺序执行；点击展开编辑
              </span>
            </div>
            {steps.length === 0 ? (
              <p className="copy-rule-panel-empty" role="status">
                当前 0 步：至少需要 1 步才能组装规则。请从下方添加节点或返回步骤。
              </p>
            ) : (
              <ol className="copy-rule-panel-steps">
                {steps.map((step, index) => renderStepItem(step, index))}
              </ol>
            )}
          </section>

          <section className="copy-rule-panel-section" aria-label="添加节点">
            <div className="copy-rule-panel-section-head">
              <h3>多触发（按顺序添加）</h3>
              <button
                type="button"
                className="copy-rule-panel-button primary"
                onClick={openTriggerPicker}
              >
                <Plus size={14} aria-hidden="true" />
                添加触发
              </button>
            </div>
            <p className="copy-rule-panel-hint">
              点「添加触发」搜索并选择可点击节点，新触发会按顺序追加到列表**最下面**；
              每条规则的 activityId 默认当前界面，可单独改。
            </p>
            <button
              type="button"
              className="copy-rule-panel-link"
              onClick={addBackStep}
            >
              高级：添加返回步骤（自动使用根节点 [parent=null]）
            </button>
            <div className="copy-rule-panel-tabs" role="tablist" aria-label="选择节点的方式">
              <button
                type="button"
                role="tab"
                aria-selected={pickerMode === "list"}
                className={"copy-rule-panel-tab" + (pickerMode === "list" ? " active" : "")}
                onClick={() => setPickerMode("list")}
              >
                节点列表
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pickerMode === "canvas"}
                className={"copy-rule-panel-tab" + (pickerMode === "canvas" ? " active" : "")}
                onClick={() => setPickerMode("canvas")}
              >
                点选截图
              </button>
            </div>

            {pickerMode === "list" ? (
              <>
                <label className="copy-rule-panel-search">
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    placeholder="搜索 text / desc / vid / id / 类名"
                    aria-label="搜索可见节点"
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </label>
                <div className="copy-rule-panel-node-list">
                  {shownNodes.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      className="copy-rule-panel-node"
                      onClick={() => addNodeStep(node)}
                    >
                      <span className="copy-rule-panel-node-main">
                        <span className="copy-rule-panel-node-title">{nodeLabelText(node)}</span>
                        <span className="copy-rule-panel-node-attrs">
                          {node.attr.text && node.attr.desc ? (
                            <span>desc: {node.attr.desc}</span>
                          ) : null}
                          {node.attr.vid ? <span>vid: {node.attr.vid}</span> : null}
                          {node.attr.id ? <span>id: {node.attr.id}</span> : null}
                          <span>{"#" + node.id}</span>
                        </span>
                      </span>
                      <span className="copy-rule-panel-node-badges">
                        <span className="copy-rule-panel-node-add">
                          <Plus size={12} aria-hidden="true" />
                          加触发
                        </span>
                        {node.attr.clickable ? (
                          <span className="copy-rule-panel-badge clickable">可点击</span>
                        ) : null}
                        {node.attr.longClickable ? (
                          <span className="copy-rule-panel-badge">可长按</span>
                        ) : null}
                        {selectedNodeIds.has(node.id) ? (
                          <span className="copy-rule-panel-badge selected">已选</span>
                        ) : null}
                      </span>
                    </button>
                  ))}
                  {shownNodes.length === 0 ? (
                    <p className="copy-rule-panel-empty">没有匹配的可见节点。</p>
                  ) : null}
                </div>
                <p className="copy-rule-panel-hint">
                  可见节点 {filteredNodes.length} 个
                  {filteredNodes.length > NODE_LIST_LIMIT
                    ? "，仅列出前 " + NODE_LIST_LIMIT + " 个，输入关键词可缩小范围"
                    : ""}
                </p>
              </>
            ) : (
              <>
                {snapshot.screenshotUrl ? (
                  <div className="copy-rule-panel-canvas-scroll">
                    <div
                      className="copy-rule-panel-canvas"
                      role="presentation"
                      onClick={handleCanvasClick}
                    >
                      <img
                        className="copy-rule-panel-canvas-img"
                        src={snapshot.screenshotUrl}
                        alt={(snapshot.appInfo?.name ?? snapshot.appId) + " 快照截图"}
                        draggable={false}
                      />
                      {steps.map((step, index) => {
                        if (step.nodeId === null) return null;
                        const node = snapshot.nodeById.get(step.nodeId);
                        if (!node) return null;
                        const left = Math.min(node.attr.left, node.attr.right);
                        const right = Math.max(node.attr.left, node.attr.right);
                        const top = Math.min(node.attr.top, node.attr.bottom);
                        const bottom = Math.max(node.attr.top, node.attr.bottom);
                        return (
                          <div
                            key={"box-" + step.id}
                            className="copy-rule-panel-canvas-box"
                            style={{
                              left: (left / widthBase) * 100 + "%",
                              top: (top / heightBase) * 100 + "%",
                              width: (Math.max(0, right - left) / widthBase) * 100 + "%",
                              height: (Math.max(0, bottom - top) / heightBase) * 100 + "%",
                            }}
                          >
                            <span>{index + 1}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="copy-rule-panel-empty">当前快照没有截图，请改用节点列表添加。</p>
                )}
                <p className="copy-rule-panel-hint">
                  点击截图任意位置 → 按快照坐标 {snapshot.screenWidth}×{snapshot.screenHeight}{" "}
                  命中节点后加入步骤。
                </p>
                {pickStatus ? (
                  <p className="copy-rule-panel-hint" role="status">
                    {pickStatus}
                  </p>
                ) : null}
              </>
            )}
            <p className="copy-rule-panel-status-line" role="status">
              {addStatus}
            </p>
          </section>

          <section className="copy-rule-panel-section" aria-label="预览">
            <div className="copy-rule-panel-section-head">
              <h3>预览</h3>
              <div className="copy-rule-panel-preview-actions">
                <label className="copy-rule-panel-output-depth">
                  <span>输出层级</span>
                  <select
                    aria-label="复制输出的规则层级"
                    value={outputDepth}
                    onChange={(event) => setOutputDepth(event.target.value as RuleOutputDepth)}
                  >
                    <option value="app">
                      {ruleScope === "global" ? "完整全局规则组" : "应用规则（含包名）"}
                    </option>
                    {ruleScope === "app" ? <option value="group">规则组</option> : null}
                    <option value="rule">单条规则（首条）</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="copy-rule-panel-button"
                  onClick={() => setShowJson((value) => !value)}
                >
                  {showJson ? "收起 JSON5" : "展开 JSON5"}
                </button>
              </div>
            </div>
            <ul className="copy-rule-panel-preview-steps">
              {steps.map((step, index) => {
                const stepResult = stepResultById.get(step.id);
                const hit = stepResult ? composeStepHitCount(stepResult) : null;
                const status = stepResult?.validation?.status;
                return (
                  <li key={step.id} className="copy-rule-panel-preview-step">
                    <span className="copy-rule-panel-preview-index">{index + 1}</span>
                    <span className="copy-rule-panel-preview-label">
                      {step.nodeLabel ?? (step.nodeId === null ? "返回步骤" : "#" + step.nodeId)}
                    </span>
                    <span>命中 {hit === null ? "—" : hit}</span>
                    <span
                      className={"copy-rule-panel-status status-" + (status ?? "unknown")}
                    >
                      {status ? VALIDATION_LABELS[status] ?? status : "未验证"}
                    </span>
                    {stepResult && !stepResult.rule ? (
                      <span className="copy-rule-panel-status status-invalid">无规则</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <div className="copy-rule-panel-issues" role="status">
              <div className="copy-rule-panel-issues-head">
                <span>问题与提示</span>
                <span>{previewIssues.length}</span>
              </div>
              {previewIssues.length === 0 ? (
                <p>未发现字段或选择器问题。</p>
              ) : (
                <ul>
                  {previewIssues.map((issue, index) => (
                    <li key={index}>{issue}</li>
                  ))}
                </ul>
              )}
            </div>
            {showJson ? (
              outputText ? (
                <pre className="copy-rule-panel-json">{outputText}</pre>
              ) : (
                <p className="copy-rule-panel-empty">规则尚未通过校验，没有可复制的 JSON5。</p>
              )
            ) : null}
          </section>
        </div>

        <footer className="copy-rule-panel-footer">
          <span
            className={
              "copy-rule-panel-footer-status" +
              (copyState === "ok" ? " ok" : copyState === "fail" ? " fail" : "")
            }
            role="status"
          >
            {footerStatus}
          </span>
          <div className="copy-rule-panel-actions">
            <button type="button" className="copy-rule-panel-button" onClick={onClose}>
              取消
            </button>
            {onStartTest && draftForTest ? (
              <button
                type="button"
                className="copy-rule-panel-button"
                onClick={() => {
                  if (draftForTest) onStartTest(draftForTest);
                }}
              >
                <Bug size={14} aria-hidden="true" />
                推入测试
              </button>
            ) : null}
            <button
              type="button"
              className={"copy-rule-panel-button primary" + (copyState === "ok" ? " is-copied" : "")}
              disabled={copyDisabled}
              onPointerUp={(event) => {
                if (event.pointerType !== "touch") return;
                lastCopyPointerRef.current = Date.now();
                void handleCopy();
              }}
              onClick={() => {
                // 触摸设备上 pointerup 已经触发复制，忽略紧随其后的 click。
                if (Date.now() - lastCopyPointerRef.current < 600) return;
                void handleCopy();
              }}
            >
              {copyState === "ok" ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              {copyState === "copying" ? "复制中…" : copyState === "ok" ? "已复制" : "复制规则"}
            </button>
          </div>
        </footer>

        {triggerPickerOpen ? (
          <div
            className="copy-rule-panel-trigger-backdrop"
            role="presentation"
            onClick={() => setTriggerPickerOpen(false)}
          >
            <div
              className="copy-rule-panel-trigger"
              role="dialog"
              aria-modal="true"
              aria-label="添加触发"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="copy-rule-panel-trigger-head">
                <div>
                  <h3>添加触发</h3>
                  <p>只列出当前快照里可点击的节点；点选后会在步骤列表最下面追加。</p>
                </div>
                <button
                  type="button"
                  className="copy-rule-panel-close"
                  aria-label="关闭添加触发"
                  onClick={() => setTriggerPickerOpen(false)}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <label className="copy-rule-panel-field">
                <span>活动界面 ID activityIds（可编辑）</span>
                <input
                  value={triggerActivityText}
                  placeholder={snapshot.activityId || "例如：.ui.LauncherUI"}
                  onChange={(event) => setTriggerActivityText(event.target.value)}
                />
                <small>默认填当前界面；可改成其它界面，多个用逗号/换行分隔。</small>
              </label>

              <label className="copy-rule-panel-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={triggerQuery}
                  placeholder="搜索 text / desc / vid / id / 类名"
                  aria-label="搜索可点击节点"
                  onChange={(event) => setTriggerQuery(event.target.value)}
                />
              </label>

              {triggerNodeId !== null ? (
                <label className="copy-rule-panel-field">
                  <span>当前选择器（可编辑）</span>
                  <textarea
                    rows={2}
                    value={triggerSelectorText}
                    placeholder="选定节点后自动填入，可直接修改"
                    onChange={(event) => setTriggerSelectorText(event.target.value)}
                  />
                  <small>这里改的选择器会作为该步骤的 matches；留空则按节点自动生成。</small>
                </label>
              ) : null}

              <div className="copy-rule-panel-trigger-list">
                {triggerCandidates.length === 0 ? (
                  <p className="copy-rule-panel-empty">没有匹配的可点击节点。</p>
                ) : (
                  triggerCandidates.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      className={
                        "copy-rule-panel-trigger-node" +
                        (triggerNodeId === node.id ? " selected" : "")
                      }
                      onClick={() => {
                        setTriggerNodeId(node.id);
                        const preview = buildComposeMatches({
                          snapshot,
                          node,
                          form: "full",
                          contextMode: "target",
                        });
                        setTriggerSelectorText(preview.matches.join("\n"));
                      }}
                    >
                      <span>{nodeLabelText(node)}</span>
                      <small>
                        {"#" + node.id}
                        {node.attr.vid ? " · vid: " + node.attr.vid : ""}
                        {node.attr.id ? " · id: " + node.attr.id : ""}
                      </small>
                    </button>
                  ))
                )}
              </div>



              <div className="copy-rule-panel-trigger-actions">
                <button
                  type="button"
                  className="copy-rule-panel-button"
                  onClick={() => setTriggerPickerOpen(false)}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="copy-rule-panel-button primary"
                  disabled={triggerNodeId === null}
                  onClick={addTriggerFromPicker}
                >
                  <Plus size={14} aria-hidden="true" />
                  添加到第 {steps.length + 1} 步
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
    </ModalLayer>
  );
}
