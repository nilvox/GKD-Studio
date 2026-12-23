import { CUSTOM_SCENARIO_OPTION_ID } from "../../lib/androidLite/uiConstants";
import {
  Check,
  ClipboardCopy,
  Plus,
  Trash2,
  } from "lucide-react";




import {
  getRuleSettingsPresetsForMode,
} from "../../data/ruleSettings";
import {
  type CustomScenario,
} from "../../lib/customScenario";





































import type {
  RuleSettings,
  } from "../../types/ruleDraft";
























import { RuntimeSummary } from "../android/RuntimeSummary";











export function AndroidScenePanel({
  scenarioId,
  customScenarios,
  customScenarioEditorOpen,
  ruleSettings,
  actionMode,
  copied,
  customScenarioName,
  customScenarioText,
  onScenarioChange,
  onCopyScenePrompt,
  onCustomScenarioNameChange,
  onCustomScenarioTextChange,
  onImportCustomScenario,
  onDeleteCustomScenario,
}: {
  scenarioId: string;
  customScenarios: CustomScenario[];
  customScenarioEditorOpen: boolean;
  ruleSettings: RuleSettings;
  actionMode: "click" | "swipe";
  copied: "scene" | "rule" | "draft" | "flowDraft" | "flowPrompt" | null;
  customScenarioName: string;
  customScenarioText: string;
  onScenarioChange: (scenarioId: string) => void;
  onCopyScenePrompt: () => void;
  onCustomScenarioNameChange: (value: string) => void;
  onCustomScenarioTextChange: (value: string) => void;
  onImportCustomScenario: () => void;
  onDeleteCustomScenario: (scenarioId: string) => void;
}) {
  const modePresets = getRuleSettingsPresetsForMode(actionMode);
  const modeCustomScenarios = customScenarios.filter(
    (scenario) => (scenario.settings.action === "swipe") === (actionMode === "swipe"),
  );
  const selectedCustomScenario = customScenarios.find((item) => item.id === scenarioId);
  const deletedScenarioSelected = !customScenarioEditorOpen && !selectedCustomScenario &&
    !modePresets.some((item) => item.id === scenarioId);

  return (
    <div className="android-tab-content">
      <div className="android-section-title">
        <h2>运行场景</h2>
      </div>
      <select
        aria-label="运行场景"
        className="android-select"
        value={scenarioId}
        onChange={(event) => onScenarioChange(event.target.value)}
      >
        {deletedScenarioSelected && (
          <option value={scenarioId} disabled>原场景已删除（保留当前参数）</option>
        )}
        {modePresets.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.label}
          </option>
        ))}
        {modeCustomScenarios.length > 0 && (
          <optgroup label="自定义场景">
            {modeCustomScenarios.map((scenario) => (
              <option key={scenario.id} value={scenario.id}>
                {scenario.name}
              </option>
            ))}
          </optgroup>
        )}
        <option value={CUSTOM_SCENARIO_OPTION_ID}>添加自定义场景...</option>
      </select>
      {selectedCustomScenario && (
        <button
          className="android-button android-button-danger"
          type="button"
          onClick={() => onDeleteCustomScenario(selectedCustomScenario.id)}
        >
          <Trash2 size={16} />
          删除当前自定义场景
        </button>
      )}
      <RuntimeSummary settings={ruleSettings} />
      {customScenarioEditorOpen && (
        <div className="android-custom-scenario-box">
          <div className="android-section-title">
            <h2>自定义场景</h2>
            <span>复制 prompt 给 AI，粘贴 JSON5 回来后会加入场景列表。</span>
          </div>
          <button
            className="android-button"
            type="button"
            onClick={onCopyScenePrompt}
          >
            {copied === "scene" ? <Check size={16} /> : <ClipboardCopy size={16} />}
            {copied === "scene" ? "已复制场景 prompt" : "复制场景 prompt"}
          </button>
          <input
            className="android-input"
            placeholder="场景名称，可留空使用 AI 返回的 name"
            value={customScenarioName}
            onChange={(event) => onCustomScenarioNameChange(event.target.value)}
          />
          <textarea
            className="android-textarea"
            placeholder="粘贴 AI 返回的 JSON5 场景代码块"
            rows={6}
            value={customScenarioText}
            onChange={(event) => onCustomScenarioTextChange(event.target.value)}
          />
          <button
            className="android-button android-button-primary"
            disabled={!customScenarioText.trim()}
            type="button"
            onClick={onImportCustomScenario}
          >
            <Plus size={16} />
            导入为场景
          </button>
        </div>
      )}
    </div>
  );
}
