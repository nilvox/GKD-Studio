import type { ComposeStep } from "../types/ruleComposer";
import { readMirroredPref, writeMirroredPref } from "./nativePrefs";

/**
 * 组装面板的“上次记忆”。
 *
 * 只记住跨快照/跨候选都通用的参数；节点、matches、activityIds、position 等
 * 与当前快照强相关的字段不记忆，避免把上一条规则的上下文带到新规则里。
 */
const STORAGE_KEY = "gkd-studio-compose-defaults";

export const COMPOSE_DEFAULT_KEYS = [
  "action",
  "selectorForm",
  "contextMode",
  "actionDelay",
  "matchTime",
  "actionCd",
  "actionMaximum",
  "resetMatch",
  "fastQuery",
  "matchRoot",
] as const;

export type ComposeDefaults = Pick<
  ComposeStep,
  (typeof COMPOSE_DEFAULT_KEYS)[number]
>;

export function extractComposeDefaults(step: ComposeStep): ComposeDefaults {
  return {
    action: step.action,
    selectorForm: step.selectorForm,
    contextMode: step.contextMode,
    actionDelay: step.actionDelay,
    matchTime: step.matchTime,
    actionCd: step.actionCd,
    actionMaximum: step.actionMaximum,
    resetMatch: step.resetMatch,
    fastQuery: step.fastQuery,
    matchRoot: step.matchRoot,
  };
}

export function loadComposeDefaults(): Partial<ComposeDefaults> {
  try {
    const raw = readMirroredPref(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const result: Partial<ComposeDefaults> = {};
    for (const key of COMPOSE_DEFAULT_KEYS) {
      if (Object.prototype.hasOwnProperty.call(parsed, key)) {
        (result as Record<string, unknown>)[key] = (parsed as Record<string, unknown>)[key];
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveComposeDefaults(step: ComposeStep): void {
  try {
    writeMirroredPref(STORAGE_KEY, JSON.stringify(extractComposeDefaults(step)));
  } catch {
    // localStorage 不可用时静默跳过，不影响当前编辑。
  }
}

/** 把上次记忆合并进新步骤；已记忆的值（包括 null）覆盖步骤默认值。 */
export function applyComposeDefaults(
  step: ComposeStep,
  defaults: Partial<ComposeDefaults> = loadComposeDefaults(),
): ComposeStep {
  const next: ComposeStep = { ...step };
  for (const key of COMPOSE_DEFAULT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(defaults, key)) {
      (next as unknown as Record<string, unknown>)[key] = (
        defaults as unknown as Record<string, unknown>
      )[key];
    }
  }
  return next;
}
