/** Split from testSubscription.ts — behavior preserved; public API is re-exported by ./testSubscription. */
import type { AppRuleDraft } from "../types/ruleDraft";

export function stripRules(
  group: AppRuleDraft["groups"][number],
): Omit<AppRuleDraft["groups"][number], "rules"> {
  const { rules: _rules, ...rest } = group;
  return removeUndefinedDeep(rest) as Omit<AppRuleDraft["groups"][number], "rules">;
}

export function nextGroupKey(app: AppRuleDraft): number {
  const keys = app.groups.map((group) => group.key);
  return keys.length === 0 ? 0 : Math.max(...keys) + 1;
}

export function nextRuleKey(group: AppRuleDraft["groups"][number]): number {
  const keys = group.rules.map((rule) => rule.key);
  return keys.length === 0 ? 0 : Math.max(...keys) + 1;
}

export function cloneAppDraft(app: AppRuleDraft): AppRuleDraft {
  return removeUndefinedDeep(app) as AppRuleDraft;
}

export function removeUndefinedDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(removeUndefinedDeep);
  }

  if (!value || typeof value !== "object") return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .map(([key, item]) => [key, removeUndefinedDeep(item)]),
  );
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function normalizeOptionalStringList(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string");
  }
  return [];
}

export function normalizeOptionalNumberList(value: unknown): number[] {
  if (typeof value === "number" && Number.isFinite(value)) return [value];
  if (Array.isArray(value)) {
    return value.filter((item): item is number => typeof item === "number" && Number.isFinite(item));
  }
  return [];
}

export function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableSerialize(item)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}
