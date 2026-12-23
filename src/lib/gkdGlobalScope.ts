/**
 * L2 领域层：全局规则作用域数据的解析与归一化。
 * 展示组件只负责收集文本，不直接解析 JSON5，也不复制官方字段校验规则。
 */
import JSON5 from "json5";
import type { GlobalRuleAppScope } from "../types/ruleDraft";

export interface GlobalScopeValues {
  matchAnyApp?: boolean;
  matchLauncher?: boolean;
  matchSystemApp?: boolean;
  apps?: GlobalRuleAppScope[];
}

export interface GlobalAppsParseResult {
  apps?: GlobalRuleAppScope[];
  error?: string;
}

export function parseGlobalAppsText(text: string): GlobalAppsParseResult {
  if (!text.trim()) return { apps: undefined };
  let parsed: unknown;
  try {
    parsed = JSON5.parse(text);
  } catch {
    return { error: "apps 必须是合法 JSON5 数组" };
  }
  if (!Array.isArray(parsed)) return { error: "apps 必须是数组" };
  for (const item of parsed) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { error: "apps 每一项必须是对象" };
    }
    const app = item as Record<string, unknown>;
    if (typeof app.id !== "string" || !app.id.trim()) {
      return { error: "apps 每一项必须有非空 id" };
    }
    if (app.enable !== undefined && typeof app.enable !== "boolean") {
      return { error: `${String(app.id)} 的 enable 必须是布尔值` };
    }
  }
  return { apps: parsed.length > 0 ? (parsed as GlobalRuleAppScope[]) : undefined };
}

export function normalizeGlobalApps(
  value: GlobalRuleAppScope[] | null | undefined,
): GlobalRuleAppScope[] | undefined {
  if (!value) return undefined;
  const apps = value
    .filter((app) => app && typeof app.id === "string" && app.id.trim())
    .map((app) => ({ ...app, id: app.id.trim() }));
  return apps.length > 0 ? apps : undefined;
}
