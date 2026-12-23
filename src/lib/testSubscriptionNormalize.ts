/** Split from testSubscription.ts — behavior preserved; public API is re-exported by ./testSubscription. */
import type { AppRuleDraft, RuleDraft } from "../types/ruleDraft";
import { AppIdentity } from "./testSubscriptionTypes";
import { isRecord, removeUndefinedDeep } from "./testSubscriptionHelpers";

export function normalizeImportValue(
  value: unknown,
  fallbackApp?: AppIdentity,
): AppRuleDraft[] {
  if (!isRecord(value)) {
    throw new Error("AI 返回内容必须是对象形式");
  }

  if (Array.isArray(value.apps)) {
    return value.apps.map(normalizeAppDraft);
  }

  if (typeof value.id === "string" && Array.isArray(value.groups)) {
    return [normalizeAppDraft(value)];
  }

  if (Array.isArray(value.rules)) {
    if (!fallbackApp) {
      throw new Error("导入单个 group 时需要当前快照 app 信息");
    }
    return [
      normalizeAppDraft({
        id: fallbackApp.id,
        name: fallbackApp.name,
        groups: [value],
      }),
    ];
  }

  throw new Error("无法识别 JSON5：请粘贴完整订阅、应用规则或单个 group");
}

export function normalizeAppDraft(value: unknown): AppRuleDraft {
  if (!isRecord(value) || typeof value.id !== "string") {
    throw new Error("应用规则缺少 id");
  }
  if (!Array.isArray(value.groups)) {
    throw new Error("应用规则缺少 groups");
  }

  return {
    id: value.id,
    name: typeof value.name === "string" ? value.name : value.id,
    groups: value.groups.map(normalizeGroupDraft),
  };
}

export function normalizeGroupDraft(
  value: unknown,
): AppRuleDraft["groups"][number] {
  if (!isRecord(value) || !Array.isArray(value.rules)) {
    throw new Error("规则组缺少 rules");
  }

  const key = typeof value.key === "number" ? value.key : 0;
  const name = typeof value.name === "string" ? value.name : "测试规则";

  return removeUndefinedDeep({
    ...value,
    key,
    name,
    rules: value.rules.map(normalizeRuleDraft),
  }) as AppRuleDraft["groups"][number];
}

export function normalizeRuleDraft(value: unknown): RuleDraft {
  if (!isRecord(value)) {
    throw new Error("规则必须是对象");
  }

  const key = typeof value.key === "number" ? value.key : 0;
  return normalizeRuleForStorage(value, key);
}

export function normalizeRuleForStorage(
  value: Record<string, unknown> | RuleDraft,
  key: number,
): RuleDraft {
  const record = value as Record<string, unknown>;
  const normalizedMatches = normalizeMatches(record.matches, record.anyMatches);
  const normalizedAnyMatches = readOptionalSelectorArray(record.anyMatches);
  const cleaned = removeUndefinedDeep({
    ...record,
    key,
  }) as Record<string, unknown>;

  if (normalizedMatches && normalizedMatches.length > 0) {
    cleaned.matches = normalizedMatches;
  } else {
    delete cleaned.matches;
  }

  if (normalizedAnyMatches && normalizedAnyMatches.length > 0) {
    cleaned.anyMatches = normalizedAnyMatches;
  }

  return cleaned as unknown as RuleDraft;
}

export function readOptionalSelectorArray(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string") return [value];
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return [...value];
  }
  return undefined;
}

export function normalizeMatches(
  value: unknown,
  anyMatches?: unknown,
): string[] | undefined {
  const parsedMatches = readOptionalSelectorArray(value);
  if (parsedMatches && parsedMatches.length > 0) {
    return parsedMatches;
  }
  const parsedAnyMatches = readOptionalSelectorArray(anyMatches);
  if (
    (value === undefined || value === null || (parsedMatches && parsedMatches.length === 0)) &&
    parsedAnyMatches &&
    parsedAnyMatches.length > 0
  ) {
    return undefined;
  }
  if (parsedMatches && parsedMatches.length === 0) {
    throw new Error("规则缺少 matches 或 anyMatches");
  }
  throw new Error("规则缺少 matches");
}
