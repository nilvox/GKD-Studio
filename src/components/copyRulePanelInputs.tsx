/** Split from CopyRulePanel.tsx — behavior preserved; public API is re-exported by ./CopyRulePanel. */
import { useEffect, useState } from "react";
import type { GkdIntegerMatcher, GkdStringMatcher } from "../types/ruleDraft";
import type { ComposeRuleScope } from "../types/ruleComposer";
import { listText, parseIdList, parseLines, parseNumberList } from "../lib/composePanelText";
import { AdvancedControlValues, fieldDescription, fieldLabel } from "./copyRulePanelShared";

/** 数字输入：内部保留输入态，避免「清空 / 输入小数点」被父组件回写打断。 */
export function NumberTextInput({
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

export function MultilineListInput({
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

export function NumberListInput({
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

export function AdvancedControlFields({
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
export function SecondsField({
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
export function ActivityIdsField({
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
