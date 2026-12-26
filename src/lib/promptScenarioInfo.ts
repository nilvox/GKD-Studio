import { RULE_SETTINGS_PRESETS } from "../data/ruleSettings";
import type { PromptScenarioInfo } from "../types/ruleDraft";
import type { CustomScenario } from "./customScenario";

/** 把场景 id 解析为 prompt 用的场景信息：先查内置预设，再查自定义场景。 */
export function resolvePromptScenarioInfo(
  scenarioId: string,
  customScenarios: CustomScenario[],
): PromptScenarioInfo | undefined {
  const preset = RULE_SETTINGS_PRESETS.find((item) => item.id === scenarioId);
  if (preset) {
    return { label: preset.label, description: preset.description };
  }
  const custom = customScenarios.find((item) => item.id === scenarioId);
  if (custom) {
    return { label: custom.name, description: custom.description };
  }
  return undefined;
}
