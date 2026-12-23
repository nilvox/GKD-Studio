import { useEffect, useState } from "react";
import {
  parseGlobalAppsText,
  type GlobalScopeValues,
} from "../lib/gkdGlobalScope";

export type { GlobalScopeValues } from "../lib/gkdGlobalScope";

export interface GlobalScopeFieldsProps {
  value: GlobalScopeValues;
  onChange: (patch: Partial<GlobalScopeValues>) => void;
  idPrefix: string;
  /** 规则级字段允许继承组级默认值；全局组级字段显示“默认”。 */
  showEmptyOption?: boolean;
  onValidityChange?: (valid: boolean) => void;
}

/**
 * 全局规则作用域字段。匹配任意应用 / 桌面 / 系统应用使用三态：
 * 规则级空值表示继承全局组；组级空值表示使用 GKD 默认值。
 */
export function GlobalScopeFields({
  value,
  onChange,
  idPrefix,
  showEmptyOption = true,
  onValidityChange,
}: GlobalScopeFieldsProps) {
  const [appsText, setAppsText] = useState(() =>
    value.apps && value.apps.length > 0 ? JSON.stringify(value.apps, null, 2) : "",
  );
  const [focused, setFocused] = useState(false);
  const [appsError, setAppsError] = useState("");
  const appsKey = JSON.stringify(value.apps ?? []);

  useEffect(() => {
    if (!focused && !appsError) {
      setAppsText(value.apps && value.apps.length > 0 ? JSON.stringify(value.apps, null, 2) : "");
    }
  }, [appsError, appsKey, focused, value.apps]);

  function optionalBoolean(
    key: "matchAnyApp" | "matchLauncher" | "matchSystemApp",
    raw: string,
  ) {
    onChange({ [key]: raw === "true" ? true : raw === "false" ? false : undefined });
  }

  return (
    <div className="copy-rule-panel-scope-fields">
      <div className="copy-rule-panel-field-grid">
        <label className="copy-rule-panel-field">
          <span>
            <code>matchAnyApp</code>
          </span>
          <select
            id={`${idPrefix}-matchAnyApp`}
            value={value.matchAnyApp === undefined ? "" : String(value.matchAnyApp)}
            onChange={(event) => optionalBoolean("matchAnyApp", event.target.value)}
          >
            {showEmptyOption ? (
              <option value="">{value.matchAnyApp === undefined ? "默认（true）" : "继承默认"}</option>
            ) : null}
            <option value="true">true（任意应用）</option>
            <option value="false">false（仅 apps 列表）</option>
          </select>
        </label>
        <label className="copy-rule-panel-field">
          <span>
            <code>matchLauncher</code>
          </span>
          <select
            id={`${idPrefix}-matchLauncher`}
            value={value.matchLauncher === undefined ? "" : String(value.matchLauncher)}
            onChange={(event) => optionalBoolean("matchLauncher", event.target.value)}
          >
            {showEmptyOption ? (
              <option value="">{value.matchLauncher === undefined ? "默认（false）" : "继承默认"}</option>
            ) : null}
            <option value="true">true（包含桌面）</option>
            <option value="false">false</option>
          </select>
        </label>
        <label className="copy-rule-panel-field">
          <span>
            <code>matchSystemApp</code>
          </span>
          <select
            id={`${idPrefix}-matchSystemApp`}
            value={value.matchSystemApp === undefined ? "" : String(value.matchSystemApp)}
            onChange={(event) => optionalBoolean("matchSystemApp", event.target.value)}
          >
            {showEmptyOption ? (
              <option value="">{value.matchSystemApp === undefined ? "默认（false）" : "继承默认"}</option>
            ) : null}
            <option value="true">true（包含系统应用）</option>
            <option value="false">false</option>
          </select>
        </label>
      </div>
      <label className="copy-rule-panel-field">
        <span>
          <code>apps</code>（官方 RawGlobalApp 数组，JSON5）
        </span>
        <textarea
          rows={4}
          value={appsText}
          placeholder={'[{ id: "com.demo", enable: true }]'}
          aria-invalid={Boolean(appsError)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(event) => {
            const text = event.target.value;
            setAppsText(text);
            const parsed = parseGlobalAppsText(text);
            if (parsed.error) {
              setAppsError(parsed.error);
              onValidityChange?.(false);
              return;
            }
            setAppsError("");
            onValidityChange?.(true);
            onChange({ apps: parsed.apps });
          }}
        />
        <small>
          每项至少包含 <code>id</code>；可带 <code>enable</code>、activityIds、版本过滤。
          留空 = 不写 apps。
        </small>
        {appsError ? (
          <small className="copy-rule-panel-field-error" role="alert">
            {appsError}
          </small>
        ) : null}
      </label>
    </div>
  );
}
